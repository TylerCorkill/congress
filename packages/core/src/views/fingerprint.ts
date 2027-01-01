'use client';

import { useMemo, useState } from 'react';
import { getApiOrigin } from '@congress/api/base';
import { useTrack } from '../analytics';
import { readJson, sleep, statusOf, useAsync, useNow } from '../fetching';
import { areaName, cut, FIRST_CONGRESS, memberListFilling, PASSED, reachOf, stateName, type Fingerprint, type FPItem, type FPPending, type FPScope } from '../fingerprint';
import { byPartyRows, delegationRows } from '../charts/fingerprint';
import { congressesSince, congressFirstYear, currentCongress, displayName, label, listDate, ordinal, PAGE_SIZE, PARTY_NAME, plural, STATES, type PartyKey } from '../format';
import { partyState } from '../memberList';
import {
  builtFrom,
  CHAMBER_OPTIONS,
  congressOption,
  fingerprintSections,
  fingerprintSentence,
  fingerprintSummary,
  fingerprintTiles,
  fingerprintTitle,
  independentsNote,
  NO_BILLS,
  outcomeCounts,
  PARTY_ADJ,
  PARTY_OPTIONS,
  partyLinkLabel,
  sectionWords,
  STAGE_PHRASE,
  stageBars,
  subjectBars,
} from '../fingerprintWords';
import { useNavigator } from '../nav';
import type { FingerprintParams } from '../routeParams';
import { billHref, memberHref, withParams } from '../routes';
import { loadFailed, useAppDispatch, useDemoKey } from '../store';
import type { Crumb } from '../ui';
import { notYet } from '../newCongress';

// /fingerprint/{congress}?party=&state=&chamber=&area=&offset= (params from
// parseFingerprintRoute): the legislative fingerprint of a whole Congress, a party, a
// state's delegation, or a party within a state. One aggregate per Congress is loaded
// (loadFingerprint) and cut by scope; ?area= lists one policy area's bills. The web view
// is apps/web/components/fingerprint/FingerprintView.tsx.

export type { FingerprintParams } from '../routeParams';

// One aggregate per Congress for the session: the views remount on every scope change
// (they're keyed on it), and the payload is a few MB.
const loaded = new Map<number, { data: Fingerprint; at: number }>();

// Load a Congress's aggregate from the web app's /api/fingerprint/{c}, polling while the
// server builds it (onProgress gets each 202). fresh asks the server to rebuild it from
// fresh upstream data.
export async function loadFingerprint(
  congress: number,
  { fresh = false, signal, onProgress }: { fresh?: boolean; signal?: AbortSignal; onProgress?: (p: FPPending) => void } = {},
): Promise<{ data: Fingerprint; at: number }> {
  const hit = loaded.get(congress);
  if (hit && !fresh) return hit;
  // No cache: 'no-store' here: browsers then send Cache-Control: no-cache. The route
  // answers no-store anyway, and rebuilds only on ?fresh=1.
  const ask = (query = '') => fetch(`${getApiOrigin()}/api/fingerprint/${congress}${query}`, { signal });
  let res = await ask(fresh ? '?fresh=1' : '');
  while (res.status === 202) {
    onProgress?.(await readJson<FPPending>(res));
    await sleep(2000, signal);
    res = await ask();
  }
  const out = { data: await readJson<Fingerprint>(res), at: Number(res.headers.get('X-Fetched-At')) || Date.now() };
  loaded.set(congress, out);
  return out;
}

export { PARTY_ADJ } from '../fingerprintWords';
const pct = (n: number, d: number) => `${d ? Math.round((n / d) * 1000) / 10 : 0}%`;

type ScopeHref = Partial<FPScope & { congress: number; area: string; offset: number }>;

export function useFingerprintView({ congress, scope, area, offset }: FingerprintParams) {
  const demo = useDemoKey();
  const nav = useNavigator();
  const track = useTrack();
  const dispatch = useAppDispatch();
  const now = useNow();
  const { party, state, chamber } = scope;
  const [run, setRun] = useState({ n: 0, fresh: false });
  const [heard, setHeard] = useState<{ of: number; progress: FPPending } | null>(null);
  // Progress is a Congress's own: the view stays when the Congress is changed.
  const progress = heard?.of === congress ? heard.progress : null;
  const q = useAsync(
    (signal) =>
      loadFingerprint(congress, { fresh: run.fresh, signal, onProgress: (p) => setHeard({ of: congress, progress: p }) }).catch((e: unknown) => {
        // This load bypasses the store: report it there. Leaving it midway isn't a failure.
        if (!signal.aborted) dispatch(loadFailed({ endpoint: 'fingerprint', status: statusOf(e) }));
        throw e;
      }),
    [congress, run.n],
    !demo,
  );

  const href = (o: ScopeHref = {}) => {
    const c = o.congress ?? congress;
    return withParams(`/fingerprint/${c}`, { party, state, chamber, ...o, congress: '', offset: o.offset || '' });
  };
  // The scope controls' change: the event names the control, never the value picked.
  const go = (o: Partial<FPScope & { congress: number }>) => {
    const shown = { congress, ...scope };
    const name = (['congress', 'state', 'party', 'chamber'] as const).find((k) => o[k] !== undefined && o[k] !== shown[k]);
    if (name) track('filter', { list: 'fingerprint', name });
    nav.push(href({ ...o, area: '', offset: 0 }), { scroll: false });
  };

  const fp = q.data?.data;
  const view = useMemo(() => {
    if (!fp) return null;
    const { members, bills } = cut(fp, scope);
    const congressBills = cut(fp, { party: '', state: '', chamber }).bills;
    const items: FPItem[] = bills.map((b) => ({ area: areaName(fp, b), stage: b.stage, introduced: b.introduced, party: fp.members[b.member].party }));
    return { members, bills, congressBills, items };
  }, [fp, scope]); // eslint-disable-line react-hooks/exhaustive-deps -- chamber is part of scope

  // ---------- header ----------
  const cName = `${ordinal(congress)} Congress`;
  const years = `${congressFirstYear(congress)}–${congressFirstYear(congress) + 2}`;
  const chamberName = chamber === 'house' ? 'House' : chamber === 'senate' ? 'Senate' : '';
  const sName = state ? stateName(state) : '';
  const crumbs: Crumb[] = [
    ['Members', '/members'],
    ['Fingerprints', party || state || congress !== currentCongress() ? `/fingerprint/${currentCongress()}` : null],
    [cName, party || state ? withParams(`/fingerprint/${congress}`, { chamber }) : null],
    ...(state ? ([[sName, party ? withParams(`/fingerprint/${congress}`, { state, chamber }) : null]] as Crumb[]) : []),
    ...(party ? ([[PARTY_NAME[party], null]] as Crumb[]) : []),
  ];
  const ADJ = PARTY_ADJ;
  const head: { eyebrow: string; title: string; blurb: string; action: [string, string] } = state
    ? party
      ? {
          eyebrow: [cName, sName, PARTY_NAME[party], chamberName].filter(Boolean).join(' · '),
          title: `${sName} ${PARTY_NAME[party]}`,
          blurb: `Bills and resolutions sponsored by ${sName}’s ${ADJ[party]} ${chamber === 'senate' ? 'senators' : chamber === 'house' ? 'representatives' : 'senators and representatives'} in the ${cName}.`,
          action: [`Open the ${sName} delegation`, withParams('/members', { state, party, chamber })],
        }
      : {
          eyebrow: [cName, `${sName} delegation`, chamberName].filter(Boolean).join(' · '),
          title: `${sName}’s legislative fingerprint`,
          blurb: `Bills and resolutions sponsored by ${sName}’s ${chamber === 'senate' ? 'senators' : chamber === 'house' ? 'representatives' : 'senators and representatives'} in the ${cName}.`,
          action: [`Open the ${sName} delegation`, withParams('/members', { state, chamber })],
        }
    : party
      ? {
          eyebrow: [cName, PARTY_NAME[party], chamberName].filter(Boolean).join(' · '),
          title: `${ADJ[party]} fingerprint`,
          blurb: `Bills and resolutions with a ${ADJ[party]} sponsor in the ${chamberName ? `${chamberName} of the ` : ''}${cName}.`,
          action: [`Open ${ADJ[party]} members`, withParams('/members', { party, chamber, congress: congress === currentCongress() ? '' : congress, current: congress === currentCongress() ? '' : 'all' })],
        }
      : {
          eyebrow: [`${cName} · ${years}`, chamberName].filter(Boolean).join(' · '),
          title: 'Legislative fingerprint',
          blurb: `Every bill and resolution introduced in the ${chamberName ? `${chamberName} in the ` : ''}${cName}, by policy area, sponsor party and state.`,
          action: ['Open the bills list', withParams('/', { congress: congress === currentCongress() ? '' : congress })],
        };

  // ---------- scope choices ----------
  const congresses = congressesSince(FIRST_CONGRESS);
  const congressOptions = congresses.map((c) => ({ id: String(c), label: `${ordinal(c)} Congress (${congressFirstYear(c)}–${congressFirstYear(c) + 2})` }));

  // ---------- totals and the picked area (once loaded) ----------
  const loadedView =
    fp && view
      ? (() => {
          const { members, bills, congressBills, items } = view;
          const total = bills.length;
          const sponsors = new Set(bills.map((b) => b.member)).size;
          const passed = items.filter((b) => PASSED.has(reachOf(b.stage))).length;
          const law = items.filter((b) => b.stage === 'Law').length;
          const whose = chamberName ? `the ${chamberName}’s` : 'the Congress’s';
          const who = party ? PARTY_NAME[party] : 'Members';
          const kpis: [n: string, label: string, sub: string][] = [
            [total.toLocaleString(), 'Bills and resolutions', party || state ? `${pct(total, congressBills.length)} of ${whose}` : congress === currentCongress() ? 'introduced so far' : 'introduced'],
            [
              sponsors.toLocaleString(),
              `${who} who sponsored`,
              state ? (sponsors === members.length ? 'the whole delegation' : `of ${members.length} in the delegation`) : `of ${members.length.toLocaleString()} who served`,
            ],
            [passed.toLocaleString(), 'Passed a chamber', `${pct(passed, total)} of them`],
            [law.toLocaleString(), 'Became law', `${pct(law, total)} of them`],
          ];
          const picked = area && items.some((b) => b.area === area) ? area : null;
          const areaBills = picked
            ? bills.filter((b) => areaName(fp, b) === picked).sort((a, b) => b.introduced.localeCompare(a.introduced) || Number(b.number) - Number(a.number))
            : [];

          // ---------- the page ----------
          const current = currentCongress();
          const filling = memberListFilling(fp);
          const sponsorList = bills.map((b) => fp.members[b.member]!);
          const totals = { total, congressTotal: congressBills.length, sponsors, served: new Set([...members, ...sponsorList]).size, ...outcomeCounts(items) };
          const areaHref = (a: string) => href({ area: a, offset: 0 });
          const partyHref = (p: PartyKey) => href({ party: p, area: '', offset: 0 });
          const independents = byPartyRows(fp, bills).independents;
          const counts: Record<PartyKey, number> = { D: 0, R: 0, I: 0 };
          for (const m of sponsorList) counts[m.party]++;
          const words = sectionWords(scope, filling);

          return {
            /** The count tiles, and the sentence under them (null with no bills). */
            tiles: fingerprintTiles(scope, totals),
            summary: fingerprintSummary(congress, scope, totals, { items, current, filling }),
            /** The notice for a choice with no bills. */
            empty: total ? null : NO_BILLS,
            subjects: subjectBars(items, areaHref, picked),
            /** "Where they stand". */
            stages: stageBars(items),
            /** The chosen subject's bills: its heading, and this page's rows (RecordList's). */
            list: picked
              ? {
                  title: picked,
                  count: plural(areaBills.length, 'bill'),
                  total: areaBills.length,
                  rows: areaBills.slice(offset, offset + PAGE_SIZE).map((b) => {
                    const m = fp.members[b.member]!;
                    return {
                      key: `${b.type}${b.number}`,
                      number: label(b.type, b.number),
                      title: b.title,
                      href: billHref(congress, b.type, b.number),
                      sponsor: { name: displayName(m.name), href: memberHref(m.bioguideId), letters: partyState(m) },
                      status: STAGE_PHRASE[b.stage],
                      date: listDate(b.introduced, now),
                    };
                  }),
                }
              : null,
            /** The sections below, in order, and their words. */
            sections: fingerprintSections(scope),
            words,
            /** Bills by their sponsor's party (PartySplit's counts). */
            partyCounts: counts,
            partyLinks: (['D', 'R'] as const).map((p) => ({ party: p, label: partyLinkLabel(p), href: partyHref(p) })),
            independents: { text: independentsNote(independents), link: independents ? { label: partyLinkLabel('I'), href: partyHref('I') } : null },
            /** A state's members, most bills first; null for the other choices. */
            delegation: state ? delegationRows(fp, members, bills) : null,
            fp,
            members,
            bills,
            congressBills,
            items,
            total,
            kpis,
            /** Mixed-party scopes split each tile by party. */
            split: !party,
            picked,
            areaBills,
            /** The party's bills across the Congress (or the chamber's), for the state comparison. */
            partyBase: party ? cut(fp, { party, state: '', chamber }).bills : congressBills,
          };
        })()
      : null;

  // Nothing introduced yet: no totals to give, so no zeroes and no empty charts.
  const nothingYet = fp && !fp.bills.length ? notYet('bills or resolutions', congress, (c) => href({ congress: c, area: '', offset: 0 })) : null;

  return {
    notYet: nothingYet,
    congress,
    scope,
    offset,
    demo,
    now,
    q,
    /** The 202 progress while the server builds the aggregate (null before the first). */
    progress,
    /** When the aggregate was built upstream (Unix ms). */
    at: q.data?.at,
    cName,
    chamberName,
    sName,
    crumbs,
    head,
    congressOptions,
    /** The page's title and the sentence under it (the link under them is head.action). */
    title: fingerprintTitle(congress, scope, currentCongress()),
    sentence: fingerprintSentence(congress, scope),
    /** Its four filters' choices; '' is every one. */
    filters: {
      congress: congresses.map(congressOption),
      party: PARTY_OPTIONS,
      state: [{ id: '', label: 'All states' }, ...Object.entries(STATES).map(([id, name]) => ({ id, label: name }))],
      chamber: CHAMBER_OPTIONS,
    },
    builtFrom,
    scopeLabel: [sName, party ? PARTY_NAME[party] : '', chamberName].filter(Boolean).join(' · ') || 'Whole Congress',
    view: loadedView,
    href,
    go,
    /** BarList's onSelect: show a subject's bills, or clear them with null. */
    selectArea: (id: string | null) => nav.push(href({ area: id ?? '', offset: 0 }), { scroll: false }),
    /** Toggle a policy area's bill list. */
    pickArea: (k: string) => nav.push(href({ area: loadedView?.picked === k ? '' : k, offset: 0 }), { scroll: false }),
    retry: () => setRun((r) => ({ n: r.n + 1, fresh: false })),
    rebuild: () => {
      setHeard(null);
      setRun((r) => ({ n: r.n + 1, fresh: true }));
    },
  };
}
