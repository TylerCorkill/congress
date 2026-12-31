'use client';

import { useMemo } from 'react';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { allPages, useAsync, useRefresh } from '../fetching';
import { day, join, ordinal, stripTags } from '../format';
import { apiHref } from '../routes';
import { senateVoteRefs } from '../senateRefs';
import { useAppDispatch } from '../store';
import type { Tone } from '../ui';
import { treatyHref } from './collections';
import { collectionCrumbs, firstDate, opts, refetchAll, run, useAll, voteItems, type Fact, type RecordGroup, type RecordLink, type Step } from './details';
import { nominationStatus } from './rows';

// The Senate section's detail pages: /nomination/{congress}/{id} and
// /treaty/{congress}/{number}[/{suffix}] (#4 NominationDetail, Treaty). Web views:
// apps/web/components/browse/details/senate.tsx.

const NOMINATION_STAGES: [string, (t: string) => boolean][] = [
  ['Received', () => true],
  ['In committee', (t) => /referred/i.test(t)],
  ['Hearing', (t) => /hearings? held/i.test(t)],
  ['Reported', (t) => /reported|placed on .*calendar|discharged/i.test(t)],
  ['Confirmed', (t) => /confirmed/i.test(t)],
];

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
  const positions = useAsync(
    () =>
      Promise.all(
        // positions only loads when the nomination has nominees (the `enabled` flag below), so the fallback never applies.
        /* v8 ignore next */
        (nom?.nominees || []).map((p) =>
          allPages(
            (offset, limit) =>
              run<G.GetNomineesForNominationPositionApiResponse>(dispatch, api.endpoints.getNomineesForNominationPosition.initiate({ ...arg, ordinal: Number(p.ordinal), offset, limit }, opts(n))),
            (r) => r.nominees,
            { maxPages: 4 },
          ).then(
            (list) => ({ ...p, list }),
            () => ({ ...p, list: [] }),
          ),
        ),
      ),
    [congress, id, nom?.nominees?.length],
    !!nom?.nominees?.length,
    n,
  );
  const refs = useMemo(() => senateVoteRefs(actions.data || [], congress), [actions.data, congress]);

  const m = useMemo(() => {
    if (!nom) return undefined;
    const [status, tone] = nominationStatus(nom);
    const list = actions.data || [];
    const texts = list.map((a) => a.text || '').concat(nom.latestAction?.text || []);
    const reached = NOMINATION_STAGES.map(([, test]) => texts.some(test));
    const last = reached.lastIndexOf(true);
    const halted = /withdraw|returned to the president|rejected|failed/i.test(nom.latestAction?.text || '') ? status : null;
    const cmtes = committees.data?.committees || [];
    const hearingList = hearings.data?.hearings || [];
    const facts: Fact[] = [
      { k: 'Received', v: day(nom.receivedDate) },
      { k: 'Organization', v: nom.nominees?.[0]?.organization },
      { k: 'Referred to', v: cmtes.map((c) => c.name).filter(Boolean).join(', ') },
      { k: 'Latest action', v: nom.latestAction && join(day(nom.latestAction.actionDate), status) },
      { k: 'Authority date', v: day(nom.authorityDate) },
    ];
    const steps: Step[] = NOMINATION_STAGES.map(([name, test], i) => {
      const stop = !!halted && i === last + 1;
      return {
        label: stop ? halted! : name,
        date: i === 0 ? day(nom.receivedDate) : i <= last ? day(firstDate(list, test)) : undefined,
        done: i <= last,
        final: name === 'Confirmed',
        halted: stop,
      };
    });
    const linked: RecordGroup[] = [
      { section: 'Votes', items: voteItems(refs, (v) => (/cloture/i.test(String(v.label)) ? 'cloture' : /confirm/i.test(String(v.label)) ? 'confirmation' : '')) },
      { section: 'Committees', items: cmtes.map((c) => ({ label: c.name || '', href: apiHref(c.url) })) },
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
      crumbs: collectionCrumbs('nominations', congress, nom.citation || `PN${id}`),
      eyebrow: join(nom.citation, `${ordinal(congress)} Congress`, nom.nominationType?.isMilitary ? 'Military' : 'Civilian'),
      status: { label: status, tone } as { label: string; tone: Tone },
      privileged: !!nom.isPrivileged,
      title: nom.description || nom.citation || '',
      site: `https://www.congress.gov/nomination/${ordinal(congress)}-congress/${nom.number}`,
      facts,
      steps,
      linked,
      apiPath: `nomination/${congress}/${id}`,
    };
  }, [nom, actions.data, committees.data, hearings.data, refs, congress, id]);

  /** The nominees under each position ("Named in the description above" when none are listed). */
  const nominees = (positions.data || []).map((p) => ({
    title: p.positionTitle || 'Position',
    sub: join(p.organization, Number(p.nomineeCount) > 1 && `${p.nomineeCount} nominees`),
    people: p.list.map((x) => ({
      name: [x.prefix, x.firstName, x.middleName, x.lastName, x.suffix].filter(Boolean).join(' '),
      where: join(x.state, x.effectiveDate && `effective ${day(x.effectiveDate)}`),
      vice: x.predecessorName ? `Vice ${x.predecessorName}` : '',
    })),
  }));

  return {
    q,
    m,
    actions,
    positions,
    nominees,
    refs,
    votesTitle: refs.length > 1 ? 'Confirmation votes' : 'Confirmation vote',
    votesNote: 'Found from "Record Vote Number" in the action text, then loaded from senate.gov.',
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

const TREATY_STAGES: [string, (t: string) => boolean][] = [
  ['In committee', (t) => /referred/i.test(t)],
  ['Reported', (t) => /reported/i.test(t)],
  ['Resolution agreed', (t) => /(ratification|resolution of advice and consent).*agreed to|agreed to.*resolution of (advice and consent|ratification)/i.test(t)],
];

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
  const refs = useMemo(() => senateVoteRefs(actions.data || [], t?.congressConsidered || congress), [actions.data, t?.congressConsidered, congress]);
  const name = `Treaty Doc. ${congress}-${number}${suffix || ''}`;
  const parts = useMemo(
    () =>
      ((main.data?.treaty?.[0]?.parts as TreatyParts | undefined)?.urls || [])
        .map((u) => String(u).match(/treaty\/\d+\/\d+\/([A-Za-z]+)/)?.[1])
        .filter((s): s is string => !!s),
    [main.data],
  );

  const m = useMemo(() => {
    if (!t) return undefined;
    const short = t.titles?.find((x) => /short/i.test(String(x.titleType)))?.title;
    const formal = t.titles?.find((x) => /formal/i.test(String(x.titleType)))?.title;
    const list = actions.data || [];
    const reached = TREATY_STAGES.map(([, test]) => list.some((a) => test(a.text || '')));
    const latest = [...list].sort((a, b) => String(b.actionDate).localeCompare(String(a.actionDate)))[0]?.text || '';
    const halted = /withdrawn|returned to the president/i.test(latest);
    const last = t.inForceDate ? TREATY_STAGES.length : reached.lastIndexOf(true);
    const status: [string, 'law' | 'passed' | 'bad' | 'neutral'] = t.inForceDate
      ? ['In force', 'law']
      : halted
        ? [/returned/i.test(latest) ? 'Returned' : 'Withdrawn', 'bad']
        : last >= 2
          ? ['Ratification agreed', 'passed']
          : last >= 1
            ? ['Reported', 'passed']
            : ['In committee', 'neutral'];
    const parties = (t.countriesParties || []).map((x) => x.name).filter(Boolean).join(', ');
    const docs = (t.relatedDocs || []) as RelatedDoc[];
    const isReport = (d: RelatedDoc) => /committee-report/.test(String(d.url));
    const docItem = (d: RelatedDoc): RecordLink => ({ label: join(d.citation || d.name || 'Document', d.title), href: apiHref(d.url) });
    const facts: Fact[] = [
      { k: 'Transmitted', v: day(t.transmittedDate) },
      { k: 'Considered in', v: t.congressConsidered && `${ordinal(t.congressConsidered)} Congress` },
      { k: 'In force', v: day(t.inForceDate) },
      { k: 'Former number', v: t.oldNumberDisplayName },
    ];
    const steps: Step[] = [
      { label: 'Transmitted', date: day(t.transmittedDate), done: true },
      ...TREATY_STAGES.map(([label, test], i) => ({
        label,
        date: i <= last ? day(firstDate(list, test)) : undefined,
        done: i <= last,
        halted: halted && i === last + 1,
      })),
      { label: 'In force', date: day(t.inForceDate), done: !!t.inForceDate, final: true },
    ];
    const linked: RecordGroup[] = [
      { section: 'Votes', items: voteItems(refs) },
      { section: 'Committees', items: (committees.data?.treatyCommittees || []).map((c) => ({ label: c.name || '', href: apiHref(c.url) })) },
      { section: 'Reports', items: docs.filter(isReport).map(docItem) },
      { section: 'Related documents', items: docs.filter((d) => !isReport(d)).map(docItem) },
    ];
    return {
      t,
      crumbs: collectionCrumbs('treaties', congress, name),
      eyebrow: join(name, t.transmittedDate && `Transmitted ${day(t.transmittedDate)}`),
      status: { label: status[0], tone: status[1] } as { label: string; tone: Tone },
      title: short || formal || t.topic || name,
      sub: join(parties && `Parties: ${parties}`, t.topic && `Topic: ${t.topic}`),
      site: `https://www.congress.gov/treaty-document/${ordinal(congress)}-congress/${number}`,
      /** The parts switcher: the whole document, then each part. */
      parts: parts.length ? [['', 'Whole document'], ...parts.map((p) => [p, `Part ${p}`])].map(([p, label]) => ({ key: p, label, href: treatyHref(congress, number, p), current: (suffix || '') === p })) : [],
      facts,
      steps,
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
  }, [t, actions.data, committees.data, refs, congress, number, suffix, name, parts]);

  return {
    q,
    name,
    m,
    actions,
    refs,
    votesTitle: refs.length > 1 ? 'Votes' : 'Vote',
    refreshing: q.isFetching && !q.isLoading,
    refresh: () => {
      bump();
      refetchAll(q, committees, ...(suffix ? [main] : []));
    },
  };
}
