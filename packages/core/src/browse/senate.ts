'use client';

import { useMemo } from 'react';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { allPages, pool, useAsync, useNow, useRefresh } from '../fetching';
import { day, join, ordinal, STATES, stripTags } from '../format';
import { apiHref, collectionHref } from '../routes';
import { senateVoteRefs } from '../senateRefs';
import { nominationAction, nominationStatusSentence, treatyAction, treatyStatusSentence } from '../sentences';
import { useAppDispatch } from '../store';
import { treatyHref } from './collections';
import { firstDate, opts, refetchAll, run, useAll, type RecordGroup, type RecordLink } from './details';
import { factDate, pageFacts, pageHistory, stepDate, type PageStep } from './recordPage';
import type { Pagination } from '@congress/api/types';

// The Senate section's detail pages: /nomination/{congress}/{id} and
// /treaty/{congress}/{number}[/{suffix}] (#4 NominationDetail, Treaty). Web views:
// apps/web/components/browse/details/senate.tsx.

// "NAME, of STATE, to be POSITION[, vice NAME, retired]." and nothing else: several people, a
// new seat, or any other ending keeps the official words.
const POSITION = /^(?:(?!, of ).)+?, of (?:the )?[A-Z][A-Za-z ]+, to be (.+?)(?:, vice (.+?), (retired|resigned|deceased|term expired))?\.$/;
const LEFT: Record<string, string> = { retired: 'who retired', resigned: 'who resigned', deceased: 'who died', 'term expired': 'whose term expired' };

/** "The position" in our words, from the description; the description itself when it isn't certain. */
export function positionText(description: string): string {
  const m = POSITION.exec(description.trim());
  // A "vice" left in the position is a predecessor the rule didn't read.
  if (!m || /, vice /.test(m[1]!)) return description.trim();
  const [, position, vice, why] = m;
  const said = position!.charAt(0).toUpperCase() + position!.slice(1);
  return vice ? `${said}, replacing ${vice}, ${LEFT[why!]}.` : `${said}.`;
}

// The one value every item has, or nothing.
const shared = (values: (string | undefined)[]) => (values.length && values.every((v) => v && v === values[0]) ? values[0] : undefined);
// A confirmation or approval stands unless a later action took it up again.
const RECONSIDERED = /\b(?:to reconsider(?!.*\bcloture\b)|to recommit)\b.*\bagreed to\b/i;
function standing<A extends { text?: string }>(newestFirst: readonly A[], is: (action: A) => boolean): A | undefined {
  for (const a of newestFirst) {
    const text = a.text ?? '';
    if (RECONSIDERED.test(text) && !/\btabl/i.test(text)) return undefined;
    if (is(a)) return a;
  }
  return undefined;
}
const byNewest = <A extends { actionDate?: string }>(list: readonly A[]) => [...list].sort((a, b) => (b.actionDate ?? '').localeCompare(a.actionDate ?? ''));

// A position's names come 250 to a page: a stop far past any list, not a limit on one.
const NOMINEE_PAGES = 40;

/** A linked list that did not load: what it lists, why, and another try at it alone. */
export type ListFailure = { title: string; error: unknown; retry: () => void; /** What was read before is still on the page. */ kept: boolean };

// A list the API has none of (404) is no list: only a request that failed is one to tell of,
// whether it was being read for the first time or again.
const listFailure = (title: string, q: { isError: boolean; data?: unknown; error?: unknown; refetch: () => unknown }): ListFailure[] =>
  q.isError && (q.error as { status?: unknown }).status !== 404 ? [{ title, error: q.error, retry: () => void q.refetch(), kept: q.data !== undefined }] : [];

type LoadedPosition = NonNullable<NonNullable<G.GetNominationByCongressAndNumberApiResponse['nomination']>['nominees']>[number] & {
  list: NonNullable<G.GetNomineesForNominationPositionApiResponse['nominees']>;
  failed: boolean;
  more: boolean;
};

export function useNomination({ congress, id }: { congress: number; id: string }) {
  const arg = { congress, nominationNumber: id };
  const [n, bump] = useRefresh();
  const q = G.useGetNominationByCongressAndNumberQuery(arg);
  const nom = q.data?.nomination;
  const actions = useAll(
    (d, offset, limit) => run<G.GetNominationActionsApiResponse>(d, api.endpoints.getNominationActions.initiate({ ...arg, offset, limit }, opts(n))),
    (r) => r.actions,
    [congress, id],
    !!nom?.actions?.count,
    undefined,
    n,
  );
  const committees = G.useGetNominationCommitteesQuery(arg, { skip: !nom?.committees?.count });
  const hearings = G.useGetNominationHearingsQuery(arg, { skip: !nom });
  const dispatch = useAppDispatch();
  // Every name, a position's pages one after another and six positions at a time.
  const positions = useAsync(
    async (signal, kept: LoadedPosition[] | undefined) => {
      // positions only loads when the nomination has nominees (the `enabled` flag below), so the fallback never applies.
      /* v8 ignore next */
      const list = nom?.nominees || [];
      const load = async (p: (typeof list)[number]): Promise<LoadedPosition> => {
        // whether the last page read says there is another
        let more = false;
        try {
          const names = await allPages(
            (offset, limit) =>
              run<G.GetNomineesForNominationPositionApiResponse>(dispatch, api.endpoints.getNomineesForNominationPosition.initiate({ ...arg, ordinal: Number(p.ordinal), offset, limit }, opts(n))),
            (r) => {
              more = !!(r.pagination as Pagination | undefined)?.next;
              return r.nominees;
            },
            { maxPages: NOMINEE_PAGES, signal },
          );
          // a nominee with nothing to say would be an empty row
          const said = names.filter((x) => [x.firstName, x.middleName, x.lastName, x.suffix, x.state, x.effectiveDate, x.predecessorName].some(Boolean));
          return { ...p, list: said, failed: false, more };
        } catch {
          // names read before stay when reading them again fails
          const last = kept?.find((x) => x.ordinal === p.ordinal);
          return { ...p, list: last?.list ?? [], failed: true, more: last?.more ?? false };
        }
      };
      const loaded = new Array<Awaited<ReturnType<typeof load>>>(list.length);
      await pool([...list.keys()], 6, async (i) => void (loaded[i] = await load(list[i]!)), signal);
      return loaded;
    },
    [congress, id, nom?.nominees?.length],
    !!nom?.nominees?.length,
    n,
  );
  // Newest first, as the history lists them: the vote that decided it leads.
  const refs = useMemo(() => senateVoteRefs(actions.data || [], congress).reverse(), [actions.data, congress]);
  const now = useNow();

  /** What the record page draws; `history` waits for `actions`. */
  const page = useMemo(() => {
    if (!nom) return undefined;
    const at = new Date(now);
    const status = nominationStatusSentence(actions.data, nom.latestAction, at);
    const list = byNewest(actions.data?.length ? actions.data : nom.latestAction ? [nom.latestAction] : []);
    const positionsList = nom.nominees || [];
    const people = (positions.data || []).flatMap((p) => p.list);
    const only = positionsList.length === 1 && Number(positionsList[0]!.nomineeCount ?? 1) === 1 && people.length === 1 ? people[0] : undefined;
    const name = only && [only.firstName, only.middleName, only.lastName, only.suffix].filter(Boolean).join(' ');
    const title =
      name || shared(positionsList.map((p) => p.positionTitle)) || shared(positionsList.map((p) => p.organization)) || nom.citation || `PN${id}`;

    const firstOf = (...kinds: string[]) => firstDate(list, (text) => kinds.includes(nominationAction({ text })?.kind ?? ''));
    const along: PageStep[] = (
      [['Hearing', ['hearing']], ['Reported', ['ordered', 'reported']], ['Debate limited', ['cloture']]] as const
    ).flatMap(([label, kinds]) => {
      const date = firstOf(...kinds);
      return date ? [{ label, date: stepDate(date, at), done: true }] : [];
    });
    const confirmed = standing(list, (a) => ['confirmed', 'voice'].includes(nominationAction(a)?.kind ?? ''));
    const stopped = status?.result === 'Withdrawn' || status?.result === 'Returned' ? status : undefined;
    const last: PageStep = stopped
      ? { label: stopped.result!, date: stepDate(stopped.action?.actionDate, at), done: true, halted: true }
      : { label: 'Confirmed', date: stepDate(confirmed?.actionDate, at), done: !!confirmed };

    const organizations = [...new Set(positionsList.map((p) => p.organization).filter(Boolean))].join(', ');
    const military = nom.nominationType?.isMilitary;
    return {
      number: `Nomination ${nom.citation || `PN${id}`}`,
      title,
      status: status?.text,
      steps: [{ label: 'Received', date: stepDate(nom.receivedDate, at), done: true }, ...along, last] as PageStep[],
      /** "The position"; undefined with no description. */
      position: nom.description ? positionText(nom.description) : undefined,
      /** Several people, or something to say about them beyond a name. */
      showNominees: people.length > 1 || people.some((p) => p.state || p.effectiveDate || p.predecessorName),
      history: pageHistory(actions.data, nominationAction),
      facts: pageFacts([
        ['Organization', organizations],
        ['Received', factDate(nom.receivedDate)],
        ['Result', status?.result],
        ['Type', military ? 'Military' : (military === false || nom.nominationType?.isCivilian) && 'Civilian'],
        ['Congress', ordinal(congress)],
        ['Referred to', (committees.data?.committees || []).flatMap((c) => (c.name ? [{ text: c.name, href: apiHref(c.url) }] : []))],
        ['Privileged', nom.isPrivileged && 'Yes'],
        ['Latest action', factDate(nom.latestAction?.actionDate)],
        ['Authority date', factDate(nom.authorityDate)],
      ]),
      more: { label: 'All nominations', href: collectionHref('nominations') },
    };
  }, [nom, actions.data, positions.data, committees.data, congress, id, now]);

  const m = useMemo(() => {
    if (!nom) return undefined;
    const cmtes = committees.data?.committees || [];
    const hearingList = hearings.data?.hearings || [];
    const linked: RecordGroup[] = [
      { section: 'Committees', items: cmtes.flatMap((c) => (c.name ? [{ label: c.name, href: apiHref(c.url) }] : [])) },
      {
        section: 'Hearings',
        items: hearingList.map((h) => {
          const url = (h as { url?: string }).url;
          return {
            label: join(h.citation || `Hearing ${h.number || h.jacketNumber || ''}`, day(h.date), h.partNumber && `part ${h.partNumber}`),
            href: url ? apiHref(url) : h.jacketNumber ? `/hearing/${congress}/senate/${h.jacketNumber}` : null,
          };
        }),
      },
    ];
    return {
      n: nom,
      site: `https://www.congress.gov/nomination/${ordinal(congress)}-congress/${nom.number}`,
      linked,
      apiPath: `nomination/${congress}/${id}`,
    };
  }, [nom, committees.data, hearings.data, congress, id]);

  /** The nominees under each position ("Named in the description above" when none are listed). */
  const nominees = (positions.data || []).map((p) => ({
    title: p.positionTitle || 'Position',
    /** Its names didn't load, or didn't load again (`people` are then the ones read before). */
    failed: p.failed,
    /** It has more names than were read. */
    cut: p.more,
    sub: join(p.organization, Number(p.nomineeCount) > 1 && `${Number(p.nomineeCount).toLocaleString('en-US')} nominees`),
    people: p.list.map((x) => ({
      name: [x.prefix, x.firstName, x.middleName, x.lastName, x.suffix].filter(Boolean).join(' '),
      where: join(x.state && (STATES[x.state] || x.state), x.effectiveDate && `effective ${day(x.effectiveDate)}`),
      vice: x.predecessorName ? `Vice ${x.predecessorName}` : '',
    })),
  }));

  return {
    q,
    m,
    page,
    actions,
    positions,
    nominees,
    refs,
    failures: [...listFailure('Committees', committees), ...listFailure('Hearings', hearings)],
    refreshing: q.isFetching && !q.isLoading,
    refresh: () => {
      bump();
      refetchAll(q, committees, hearings);
    },
  };
}

// ---------- treaty ----------

type TreatyParts = { count?: number; urls?: string[] };
type RelatedDoc = { citation?: string; name?: string; title?: string; url?: string };

export function useTreaty({ congress, number, suffix }: { congress: number; number: number; suffix?: string }) {
  const [n, bump] = useRefresh();
  // The whole document always loads: it lists the parts for the switcher.
  const main = G.useGetTreatyByCongressAndNumberQuery({ congress, treatyNumber: number });
  const part = G.useGetTreatyPartitionQuery({ congress, treatyNumber: number, treatySuffix: suffix || '' }, { skip: !suffix });
  const q = suffix ? part : main;
  const t = q.data?.treaty?.[0];
  const actions = useAll(
    (d, offset, limit) =>
      suffix
        ? run<G.GetTreatyPartitionActionsApiResponse>(d, api.endpoints.getTreatyPartitionActions.initiate({ congress, treatyNumber: number, treatySuffix: suffix, offset, limit }, opts(n)))
        : run<G.GetTreatyActionsApiResponse>(d, api.endpoints.getTreatyActions.initiate({ congress, treatyNumber: number, offset, limit }, opts(n))),
    (r) => r.actions,
    [congress, number, suffix],
    !!t?.actions?.count,
    undefined,
    n,
  );
  const committees = G.useGetTreatyCommitteesQuery({ congress, treatyNumber: number }, { skip: !t });
  const refs = useMemo(() => senateVoteRefs(actions.data || [], t?.congressConsidered || congress).reverse(), [actions.data, t?.congressConsidered, congress]);
  const name = `Treaty Doc. ${congress}-${number}${suffix || ''}`;
  const parts = useMemo(
    () =>
      ((main.data?.treaty?.[0]?.parts as TreatyParts | undefined)?.urls || [])
        .map((u) => String(u).match(/treaty\/\d+\/\d+\/([A-Za-z]+)/)?.[1])
        .filter((s): s is string => !!s),
    [main.data],
  );

  const now = useNow();

  const page = useMemo(() => {
    if (!t) return undefined;
    const at = new Date(now);
    const list = byNewest(actions.data || []);
    // Nothing until the actions are in: an approved treaty would first read as only sent.
    const waiting = !!t.actions?.count && !actions.data && !actions.error;
    const status = waiting ? null : treatyStatusSentence(t, actions.data, at);
    const short = t.titles?.find((x) => /short/i.test(String(x.titleType)))?.title;
    const formal = t.titles?.find((x) => /formal/i.test(String(x.titleType)))?.title;

    const reported = firstDate(list, (text) => treatyAction({ text })?.kind === 'reported');
    const approved = standing(list, (a) => treatyAction(a)?.kind === 'approved');
    const inForce = t.inForceDate || undefined;
    const steps: PageStep[] = [
      { label: 'Transmitted', date: stepDate(t.transmittedDate, at), done: true },
      // An approval with no report on record says nothing about one.
      ...(reported || !(approved || inForce) ? [{ label: 'Reported', date: stepDate(reported, at), done: !!reported }] : []),
      { label: 'Approved', date: stepDate(approved?.actionDate, at), done: !!(approved || inForce) },
      ...(inForce ? [{ label: 'In force', date: stepDate(inForce, at), done: true }] : []),
    ];
    const ended = /^(?:(?:Treaty )?(Returned) to the President|(?:Treaty )?(Withdrawn)\b|Received message of (withdrawal))/i.exec(status?.action?.text?.trim() ?? '');
    const halted = ended ? (ended[1] ? 'Returned' : 'Withdrawn') : undefined;
    const stop = steps.findIndex((s) => !s.done);
    if (halted && stop >= 0) steps[stop] = { label: halted, date: stepDate(status!.action!.actionDate, at), done: true, halted: true };

    return {
      number: `Treaty Document ${congress}-${number}${suffix || ''}`,
      title: short || formal || t.topic || name,
      status: status?.text,
      steps,
      history: pageHistory(actions.data, treatyAction),
      facts: pageFacts([
        ['Party', (t.countriesParties || []).map((x) => x.name).filter(Boolean).join(', ')],
        ['Topic', t.topic],
        ['Congress', ordinal(t.congressReceived || congress)],
        ['Result', halted || status?.result],
        ['Transmitted', factDate(t.transmittedDate)],
        ['Considered in', t.congressConsidered && `${ordinal(t.congressConsidered)} Congress`],
        ['In force', factDate(t.inForceDate)],
        ['Former number', t.oldNumberDisplayName],
      ]),
      more: { label: 'All treaties', href: collectionHref('treaties') },
    };
  }, [t, actions.data, actions.error, congress, number, suffix, name, now]);

  const m = useMemo(() => {
    if (!t) return undefined;
    const short = t.titles?.find((x) => /short/i.test(String(x.titleType)))?.title;
    const formal = t.titles?.find((x) => /formal/i.test(String(x.titleType)))?.title;
    const docs = (t.relatedDocs || []) as RelatedDoc[];
    const isReport = (d: RelatedDoc) => /committee-report/.test(String(d.url));
    const docItem = (d: RelatedDoc): RecordLink => ({ label: join(d.citation || d.name || 'Document', d.title), href: apiHref(d.url) });
    const linked: RecordGroup[] = [
      { section: 'Committees', items: (committees.data?.treatyCommittees || []).flatMap((c) => (c.name ? [{ label: c.name, href: apiHref(c.url) }] : [])) },
      { section: 'Reports', items: docs.filter(isReport).map(docItem) },
      { section: 'Related documents', items: docs.filter((d) => !isReport(d)).map(docItem) },
    ];
    return {
      site: `https://www.congress.gov/treaty-document/${ordinal(congress)}-congress/${number}`,
      /** The parts switcher: the whole document, then each part. */
      parts: parts.length ? [['', 'Whole document'], ...parts.map((p) => [p, `Part ${p}`])].map(([p, label]) => ({ key: p, label, href: treatyHref(congress, number, p), current: (suffix || '') === p })) : [],
      linked,
      indexTerms: (t.indexTerms || []).map((x) => x.name || ''),
      /** Shown when it differs from the title. */
      formal: formal && formal !== short ? formal : null,
      resolution: t.resolutionText || null,
      /** Long resolutions fold to a few lines. */
      resolutionLong: stripTags(t.resolutionText).length > 600,
      actionsCongress: t.congressConsidered || congress,
      apiPath: `treaty/${congress}/${number}${suffix ? '/' + suffix : ''}`,
    };
  }, [t, committees.data, congress, number, suffix, parts]);

  return {
    q,
    name,
    m,
    page,
    actions,
    refs,
    failures: listFailure('Committees', committees),
    refreshing: q.isFetching && !q.isLoading,
    refresh: () => {
      bump();
      refetchAll(q, committees, ...(suffix ? [main] : []));
    },
  };
}
