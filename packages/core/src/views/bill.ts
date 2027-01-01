'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  congressApi,
  useGetBillCommitteesQuery,
  useGetBillQuery,
  useGetBillRelatedBillsQuery,
  useGetBillSummariesQuery,
  useGetBillTextsQuery,
  useGetBillTitlesQuery,
  type GetBillRelatedBillsApiResponse,
  type GetBillSummariesApiArg,
  type GetBillTextsApiArg,
  type GetBillTextsApiResponse,
} from '@congress/api/generated';
import type { BillAction, BillAmendment, BillCosponsor, BillDetail } from '@congress/api/types';
import { billAmendmentOutcome, rowName, sponsorName, sponsorTag, stageText, type AmendmentOutcome, type SponsorLike } from '../bills';
import { useTrack } from '../analytics';
import { chartRow, type VoteChartRow } from '../charts/bill';
import { allPages, toError, useAsync, useKeyedPool, useNow, useRefresh } from '../fetching';
import { amdtLabel, clip, currentCongress, day, label, legLabel, ordinal, partyKey, safeUrl, STATES, type BillType } from '../format';
import { htmlBlocks, sanitizedTree } from '../html';
import type { BillParams, BillTab } from '../routeParams';
import { amendmentHref, apiHref, billHref, memberHref, hasHouseVotes, voteHref, withParams } from '../routes';
import { useNavigator } from '../nav';
import { actionSentence, billStatus, lawsBorneOut } from '../sentences';
import { milestonesFromActions, progressFromActions, stagesFor, type Stage } from '../status';
import { showsAmendment, undoes } from '../wordings';
import { senateApi, useAppDispatch, useDemoKey } from '../store';
import type { LinkedGroup } from '../ui';
import { splitSentence } from '../voteSentences';
import { houseParties, partyTotalsOf, voteQuestionText, type PartyTotals, type VoteRef } from '../votes';

// A bill's page (/bill/{congress}/{type}/{number}, params from parseBillRoute): useBill
// loads the bill and its whole action history; useBillPage derives the stage, progress,
// roll calls, tabs and linked records, and loads what the tabs and charts need. The web
// view is apps/web/components/views/BillView.tsx (tabs and charts in ./bill/).
//
// Two sections load on their own, each with its own status: useWhatItWouldDo (the CRS
// summary, else the official title) and useBillVoteSection (one vote in full, the rest as a
// list). Neither makes a request with the DEMO_KEY. useBill and useBillPage don't call them.

export type { BillParams, BillTab } from '../routeParams';
export type BillArg = { congress: number; billType: BillType; billNumber: number };

// ---------- a bill's roll-call votes ----------

/** A roll call a bill's actions record. */
export type BillVote = VoteRef & {
  /** The action's time ("14:31:38"); '' when none has one. */
  time: string;
  /** Whether it decided the whole measure (isDecidingVote on any action that records it). */
  deciding: boolean;
};

// Passage, passage under suspension, agreeing to a resolution or to the other chamber's
// amendment, a conference report and a veto override, as the actions word them.
const DECIDING = [
  /\bon passage\b/i,
  /\bfailed of passage\b/i,
  /\bpassed (the )?(senate|house)\b/i,
  /\bpassed (with(out)? (an )?amendment|over veto)\b/i,
  /\bthe bill is passed\b/i,
  /\bsuspend the rules and (pass|agree|concur)\b/i,
  /\bon agreeing to the (resolution|conference report|(senate|house) amendments?)\b/i,
  /\b(resolution|conference report) (not )?agreed to in (the )?(senate|house)\b/i,
  /\b(senate|house) agreed to (the )?conference report\b/i,
  /\b(considered|read the third time),? and (passed|agreed to)\b/i,
  /\bmotion that the (house|senate) (agree to|concur in|recede .*?and concur in) the (senate|house) amendments?\b/i,
  /\b(senate|house) (agreed to|concurred in) (the )?(house|senate) amendments?\b/i,
  /\b(senate|house) agreed to (the )?motion to concur\b/i,
  /^motion to concur\b.*\b(agreed to|rejected)\b/i,
];
// Votes about the measure that don't decide it, whatever else their text says.
const NOT_DECIDING = /cloture|reconsider|^(s\.?\s?amdt|h\.?\s?amdt|amendment)\b|\bmotion to (table|recommit|commit|proceed|waive|discharge)\b/i;

/** Whether an action's text is a vote on the whole measure. */
export const isDecidingVote = (text = '') => !NOT_DECIDING.test(text) && DECIDING.some((r) => r.test(text));

/**
 * Every roll call the actions record, once each, in the order met. Read all actions, repeats
 * included: a vote can be on only one of two that otherwise match. The label is the first
 * action's text.
 */
export function billVotes(actions: BillAction[], congress: number): BillVote[] {
  const out = new Map<string, BillVote>();
  for (const a of actions) {
    for (const v of a.recordedVotes || []) {
      if (!v.rollNumber || !v.sessionNumber) continue;
      const k = `${v.chamber}-${v.congress ?? congress}-${v.sessionNumber}-${v.rollNumber}`;
      let vote = out.get(k);
      if (!vote) {
        vote = {
          chamber: v.chamber === 'Senate' ? 'Senate' : 'House',
          congress: v.congress ?? congress,
          session: v.sessionNumber,
          roll: v.rollNumber,
          label: a.text,
          date: a.actionDate,
          url: v.url,
          time: '',
          deciding: false,
        };
        out.set(k, vote);
      }
      if (String(a.actionTime ?? '') > vote.time) vote.time = String(a.actionTime);
      vote.deciding ||= isDecidingVote(a.text);
    }
  }
  return [...out.values()];
}

/** The vote to show in full (the latest deciding one, else the latest) and the rest, newest first. */
export function chooseVote(votes: BillVote[]): { chosen: BillVote | undefined; others: BillVote[] } {
  const newest = [...votes].sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.time.localeCompare(a.time) || b.roll - a.roll);
  const chosen = newest.find((v) => v.deciding) ?? newest[0];
  return { chosen, others: newest.filter((v) => v !== chosen) };
}

// ---------- what a bill would do ----------

type TitleLike = { titleType?: string; title?: string; updateDate?: string };
// Undated entries go last.
const byUpdate = (a: { updateDate?: string }, b: { updateDate?: string }) => String(b.updateDate ?? '').localeCompare(String(a.updateDate ?? ''));

/** The official title at the furthest stage (enacted, amended, introduced), the newest of those. */
export function officialTitle(titles: TitleLike[] | undefined): string | undefined {
  const rank = (t: TitleLike) => (/enacted/i.test(t.titleType!) ? 2 : /as introduced/i.test(t.titleType!) ? 0 : 1);
  return (titles || [])
    .filter((t) => t.title && /^official title/i.test(t.titleType || ''))
    .sort((a, b) => rank(b) - rank(a) || byUpdate(a, b))[0]?.title;
}

const sameText = (a: string, b: string) => {
  const fold = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim().replace(/\.$/, '');
  return fold(a) === fold(b);
};

const SUMMARY_LENGTH = 600;
// A period after one of these (or a single letter, as in "U.S.") doesn't end a sentence.
const ABBREVIATION = /(^|[\s.(])([a-z]|mr|mrs|ms|dr|st|no|sec|jr|sr|rev|gen|inc|co|corp|pub|vs|res|con|rept|amdt)\.$/i;

// CRS opens a later version's summary with this note when it only repeats an earlier one.
const REPEATED_NOTE = /^(?:\(\s*This measure has not been amended\b[^()]*\)\s*)+/i;

function sentences(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (const m of text.matchAll(/[.!?]["'\u201d\u2019)]*\s+(?=["'\u201c\u2018(]?[A-Z0-9])/g)) {
    if (ABBREVIATION.test(text.slice(start, m.index + 1))) continue;
    out.push(text.slice(start, m.index + m[0].length).trim());
    start = m.index + m[0].length;
  }
  out.push(text.slice(start).trim());
  return out.filter(Boolean);
}

/**
 * The start of a CRS summary as plain text: whole sentences up to about 600 characters (at
 * least one), without a first paragraph that only repeats the title (CRS sets it in bold).
 * `more` says the summary goes on.
 */
export function summaryExcerpt(html: string, title = ''): { text: string; more: boolean } {
  const blocks = htmlBlocks(sanitizedTree(html)).map((b) => ({
    text: b.runs.map((r) => ('br' in r ? ' ' : r.text)).join('').trim(),
    bold: b.runs.every((r) => 'br' in r || r.bold),
  }));
  // The note says nothing about the bill: leave it to the Summaries tab, if real text follows.
  while (blocks.length > 1 && !blocks[0].text.replace(REPEATED_NOTE, '')) blocks.shift();
  const rest = blocks[0]?.text.replace(REPEATED_NOTE, '');
  if (rest) blocks[0] = { ...blocks[0], text: rest };
  if (blocks.length > 1 && (blocks[0].bold || sameText(blocks[0].text, title))) blocks.shift();
  const all = sentences(blocks.map((b) => b.text).join(' '));
  let n = 0;
  let length = 0;
  while (n < all.length && (!n || length + 1 + all[n].length <= SUMMARY_LENGTH)) length += all[n++].length + 1;
  return { text: all.slice(0, n).join(' '), more: n < all.length };
}

export type WhatItWouldDo = {
  /** 'none': there is nothing to show, so leave the section out. */
  status: 'loading' | 'error' | 'ready' | 'none';
  error?: Error;
  /** Where the text is from, for the page to say. */
  source?: 'crs' | 'official-title' | 'display-title';
  text?: string;
  /** The summary is cut short, or is one of several: link to the Summaries tab. */
  more: boolean;
  /** With the status 'ready', a refresh failed: the text is the last one read. */
  refreshError?: unknown;
  retry?: () => void;
};

// Refetch a query (past the proxy's cache) each time the page is refreshed.
function useRefetchOn(refreshKey: number, q: { isUninitialized: boolean; refetch: () => unknown }) {
  const seen = useRef(refreshKey);
  useEffect(() => {
    if (seen.current === refreshKey) return;
    seen.current = refreshKey;
    if (!q.isUninitialized) void q.refetch();
  });
}

/**
 * The newest CRS summary, else the official title (left out when the page's title already is
 * it; the page's title when the titles can't be loaded). The titles are asked for only when
 * there is no summary.
 */
export function useWhatItWouldDo(bill: BillDetail, arg: BillArg, refreshKey = 0): WhatItWouldDo {
  const demoKey = useDemoKey();
  const summaries = useGetBillSummariesQuery(arg, { skip: demoKey || !bill.summaries?.count });
  const list = summaries.currentData?.summaries;
  const newest = useMemo(
    () => [...(list || [])].filter((s) => s.text).sort(byUpdate)[0],
    [list],
  );
  const excerpt = useMemo(() => (newest ? summaryExcerpt(newest.text!, bill.title) : undefined), [newest, bill.title]);
  const noSummary = !bill.summaries?.count || (!!list && !excerpt?.text);
  const titles = useGetBillTitlesQuery({ ...arg, limit: 250 }, { skip: demoKey || !noSummary });
  useRefetchOn(refreshKey, summaries);
  useRefetchOn(refreshKey, titles);

  if (demoKey) return { status: 'none', more: false };
  const stale = (q: { isError: boolean; error?: unknown; refetch: () => unknown }) => (q.isError ? { refreshError: q.error, retry: () => void q.refetch() } : {});
  if (excerpt?.text) return { status: 'ready', source: 'crs', text: excerpt.text, more: excerpt.more || list!.length > 1, ...stale(summaries) };
  if (!noSummary) return summaries.isError && !summaries.isFetching ? { status: 'error', error: toError(summaries.error), more: false } : { status: 'loading', more: false };
  const loaded = titles.currentData;
  if (!loaded) {
    if (!titles.isError) return { status: 'loading', more: false };
    return bill.title ? { status: 'ready', source: 'display-title', text: bill.title, more: false } : { status: 'none', more: false };
  }
  const official = officialTitle(loaded.titles);
  return official && !sameText(official, bill.title ?? '') ? { status: 'ready', source: 'official-title', text: official, more: false, ...stale(titles) } : { status: 'none', more: false };
}

// ---------- the vote to show ----------

export const ROLL_CALL_FAILED = 'The roll call could not be loaded.';
export const HOUSE_VOTES_FROM = 'The congress.gov API has House roll calls from the 115th Congress (2017) on.';

export const BILL_SECTIONS = { would: 'What it would do', vote: 'The vote', story: 'How it got here' };
/** Where "What it would do" is from, for the page to say. */
export const WOULD_SOURCE = {
  crs: 'From the Congressional Research Service summary.',
  'official-title': 'From the bill\u2019s official title.',
  'display-title': 'From the bill\u2019s title.',
};
/** What the demo key leaves out of "The vote": the counts. */
export const VOTE_COUNT = 'The vote count';
export const VOTE_MEMBERS_LINK = 'See how each member voted';
export const otherVotesLabel = (n: number) => (n === 1 ? 'Show the other vote' : `Show the other ${n.toLocaleString('en-US')} votes`);
export const HIDE_OTHER_VOTES = 'Hide the other votes';

/** "The vote" for a bill with no roll call that a chamber passed anyway; else undefined. */
export function unrecordedPassage(actions: BillAction[], type: string): string | undefined {
  if (actions.some((a) => a.recordedVotes?.length)) return undefined;
  const { reached } = progressFromActions(actions, type);
  const chambers = (['House', 'Senate'] as const).filter((c) => reached.has(`Passed ${c}`)).map((c) => `the ${c}`);
  if (!chambers.length) return undefined;
  const who = chambers.join(' and ').replace('the', 'The');
  return `${who} ${/res$/i.test(type) ? 'agreed to' : 'passed'} it without a recorded vote, so there is no list of how members voted.`;
}

type RollSummary = { question: string; result: string; parties: PartyTotals[]; splitSentence: string };

export type BillVoteRow = {
  key: string;
  chamber: 'House' | 'Senate';
  roll: number;
  /** The roll call's page. */
  href: string;
  /** "House vote 190" */
  number: string;
  /** "Jul 3, 2025" */
  date: string;
  /** The same as the API has it, for sorting and charts. */
  isoDate: string;
  /** The action's text, for when the roll call itself isn't shown. */
  label: string;
  /** 'link': the DEMO_KEY, so only the link; 'error': show failedText and officialHref. */
  status: 'link' | 'loading' | 'ready' | 'error';
  /** Set when ready: what was voted on, the result, the totals and the party-split sentence. */
  question?: string;
  result?: string;
  yes?: number;
  no?: number;
  parties?: PartyTotals[];
  splitSentence?: string;
  failedText?: string;
  officialHref?: string;
  /** A House vote before the 115th Congress: no page here, `href` is the Clerk's. */
  noPage?: boolean;
};

const noHouseVote = (v: VoteRef) => v.chamber === 'House' && !hasHouseVotes(v.congress);

const voteId = (v: VoteRef) => `${v.chamber}-${v.congress}-${v.session}-${v.roll}`;

function billVoteRow(v: BillVote, demoKey: boolean, data: RollSummary | null | undefined): BillVoteRow {
  const sum = (k: 'yes' | 'no') => data!.parties.reduce((n, p) => n + p[k], 0);
  return {
    key: voteId(v),
    chamber: v.chamber,
    roll: v.roll,
    href: voteHref(v.chamber, v.congress, v.session, v.roll),
    number: `${v.chamber} vote ${v.roll}`,
    date: v.date ? day(v.date) : '',
    isoDate: v.date ?? '',
    label: v.label ?? '',
    ...(noHouseVote(v)
      ? { status: 'error', failedText: HOUSE_VOTES_FROM, officialHref: voteHref(v.chamber, v.congress, v.session, v.roll), noPage: true }
      : demoKey
      ? { status: 'link' }
      : data
        ? { status: 'ready', ...data, yes: sum('yes'), no: sum('no') }
        : data === null
          ? { status: 'error', failedText: ROLL_CALL_FAILED, ...(v.url ? { officialHref: v.url } : {}) }
          : { status: 'loading' }),
  };
}

// Load the roll calls of these votes: a House vote's detail (party totals), a Senate vote whole.
function useRollSummaries(votes: BillVote[], enabled: boolean, attempt: number) {
  const dispatch = useAppDispatch();
  return useKeyedPool<RollSummary>(
    votes.map(voteId),
    async (key) => {
      const v = votes.find((x) => voteId(x) === key)!;
      const options = { subscribe: false, forceRefetch: attempt > 0 };
      if (v.chamber === 'House') {
        const r = await dispatch(
          congressApi.endpoints.getHouseVoteByCongressSessionAndVoteNumber.initiate({ congress: v.congress, session: v.session as 1 | 2, voteNumber: v.roll }, options),
        ).unwrap();
        const d = r.houseRollCallVote;
        if (!d) throw new Error(ROLL_CALL_FAILED);
        const parties = houseParties(d.votePartyTotal);
        const amendment = d.amendmentType ? legLabel(d.amendmentType, d.amendmentNumber) : undefined;
        return { question: voteQuestionText(d.voteQuestion || '', amendment), result: d.result || '', parties, splitSentence: splitSentence(parties) };
      }
      const rc = await dispatch(senateApi.endpoints.getSenateVote.initiate({ congress: v.congress, session: v.session, roll: v.roll }, options)).unwrap();
      const parties = partyTotalsOf(rc.members);
      return {
        question: voteQuestionText(rc.questionShort || rc.question, rc.amendment),
        result: rc.resultShort || rc.result,
        parties,
        splitSentence: splitSentence(parties, { impeachment: /^(not )?guilty$/i.test(rc.resultShort || '') }),
      };
    },
    enabled,
    attempt,
  );
}

/**
 * "The vote": the chosen roll call in full and the others, newest first. The others load only
 * once `open`. A refresh tries the failed ones again. No requests with the DEMO_KEY.
 */
export function useBillVoteSection(
  votes: BillVote[],
  open: boolean,
  refreshKey = 0,
): {
  chosen: BillVoteRow | undefined;
  others: BillVoteRow[];
  /** Yes share by party: the loaded roll calls, oldest first, `keys` naming each row's vote. */
  chart: { rows: VoteChartRow[]; keys: string[]; loading: boolean };
} {
  const demoKey = useDemoKey();
  const { chosen, others } = useMemo(() => chooseVote(votes), [votes]);
  const first = useRollSummaries(chosen && !noHouseVote(chosen) ? [chosen] : [], !demoKey, refreshKey);
  const rest = useRollSummaries(others.filter((v) => !noHouseVote(v)), open && !demoKey, refreshKey);
  const chosenRow = chosen && billVoteRow(chosen, demoKey, first.get(voteId(chosen)));
  const otherRows = others.map((v) => billVoteRow(v, demoKey, rest.get(voteId(v))));
  // chooseVote's order is newest first apart from the chosen one, so sort them all again.
  const all = chosenRow ? [chosenRow, ...otherRows] : [];
  const loaded = all.filter((r) => r.status === 'ready').sort((a, b) => a.isoDate.localeCompare(b.isoDate) || a.roll - b.roll);
  return {
    chosen: chosenRow,
    others: otherRows,
    chart: {
      rows: loaded.map((r) =>
        chartRow({ chamber: r.chamber, roll: r.roll, date: r.isoDate }, r.question!, r.result!, Object.fromEntries(r.parties!.map((t) => [t.party, { yes: t.yes, no: t.no }]))),
      ),
      keys: loaded.map((r) => r.key),
      loading: all.some((r) => r.status === 'loading'),
    },
  };
}

export function useBill({ congress, type, number }: BillParams) {
  const dispatch = useAppDispatch();
  const arg = useMemo<BillArg>(() => ({ congress, billType: type, billNumber: number }), [congress, type, number]);
  const [refreshKey, refresh] = useRefresh();
  const billQ = useGetBillQuery(arg);
  // Refresh refetches past the proxy's disk cache (forceRefetch sends Cache-Control: no-cache).
  const actionsQ = useAsync(
    () =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getBillActions.initiate({ ...arg, offset, limit }, { subscribe: false, forceRefetch: refreshKey > 0 })).unwrap(),
        (r) => r.actions,
      ),
    [congress, type, number],
    true,
    refreshKey,
  );
  const actions = actionsQ.data;

  const bill = billQ.data?.bill;
  const status: 'loading' | 'error' | 'ready' =
    billQ.isLoading || (!actions && actionsQ.loading) ? 'loading' : billQ.error || actionsQ.error || !bill || !actions ? 'error' : 'ready';
  return {
    arg,
    name: label(type, number),
    status,
    /** The error to show when status is 'error'. */
    error: billQ.error || actionsQ.error || 'Bill not found.',
    bill,
    actions,
    /** The actions alone, for a page that shows the bill before they arrive. */
    actionsStatus: (actions ? 'ready' : actionsQ.error ? 'error' : 'loading') as 'loading' | 'error' | 'ready',
    /** With the status 'ready', a refresh of the actions failed. */
    actionsError: actionsQ.error,
    refreshKey,
    /** A refresh failed: the bill on screen is the last one read. */
    refreshError: bill ? billQ.error : undefined,
    retryActions: actionsQ.retry!,
    busy: billQ.isFetching || actionsQ.loading || !!actionsQ.refreshing,
    onRefresh: () => {
      refresh();
      void billQ.refetch();
    },
  };
}

/** A row of the bill page's "At a glance". `href` is an in-app path; `tab` marks a count that
 *  opens that tab of the page; `note` follows the value, "(R-PA)"; `name` is the link's
 *  accessible name where the value alone doesn't say what it is, "4 cosponsors". */
export type BillFact = { label: string; value: string; name?: string; href?: string; tab?: BillTab; note?: string };

// "(R-PA)": party and state, no district.
function partyState(s: SponsorLike): string | undefined {
  const tag = sponsorTag(s).split('-').slice(0, 2).join('-');
  return tag ? `(${tag})` : undefined;
}

// "December 9, 2026"
const fullDay = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric', year: 'numeric' });

export function useBillPage({
  bill,
  actions,
  arg,
  refreshKey,
  tab: asked,
  story = false,
}: {
  bill: BillDetail;
  actions: BillAction[];
  arg: BillArg;
  refreshKey: number;
  /** The address's ?tab= (parseBillRoute), when it names one. */
  tab?: BillTab;
  /** The page tells the actions and votes in its own sections, not in tabs, and opens on
   *  Cosponsors. */
  story?: boolean;
}) {
  const { congress, billType: type, billNumber: number } = arg;
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const nav = useNavigator();
  const track = useTrack();
  // With the story, ?tab=actions and ?tab=votes name a section of the page.
  const section = story && (asked === 'actions' || asked === 'votes') ? asked : undefined;
  // The tab an address without one opens; it adds nothing to the address.
  const defaultTab: BillTab = story ? 'cosponsors' : 'actions';
  const tab = section ? defaultTab : (asked ?? defaultTab);
  const tabHref = (t: BillTab) => withParams(billHref(congress, type, number), { tab: t === defaultTab ? '' : t });
  const name = label(type, number);

  // The other votes: ?tab=votes opens them, and they stay open until the reader closes
  // them, whatever tab is chosen. Another bill starts afresh.
  const id = `${congress}-${type}-${number}`;
  const [opened, setOpened] = useState<{ id: string; open: boolean }>();
  const chosenOpen = opened?.id === id ? opened.open : undefined;
  if (chosenOpen === undefined && section === 'votes') setOpened({ id, open: true });
  const votesOpen = chosenOpen ?? section === 'votes';
  const setVotesOpen = (open: boolean) => setOpened({ id, open });

  // Actions are reported by several source systems; collapse duplicates.
  const uniqActions = useMemo(() => {
    const seen = new Set<string>();
    return actions.filter((a) => {
      const k = `${a.actionDate}|${a.text}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [actions]);
  // The law numbers the history bears out: they alone don't make a bill law.
  const laws = useMemo(() => lawsBorneOut(bill.laws, actions, type), [bill.laws, actions, type]);
  const progress = useMemo(() => {
    const p = progressFromActions(actions, type);
    if (laws?.length) p.reached.add('Law');
    return p;
  }, [actions, type, laws]);
  // The header's sentence: the newest action that moved the bill, from the whole history.
  const now = useNow();
  const status = useMemo(
    () => billStatus({ type, congress, currentCongress: currentCongress(now), laws: bill.laws, introducedDate: bill.introducedDate }, actions, new Date(now)),
    [type, congress, bill.laws, bill.introducedDate, actions, now],
  );
  const stages = stagesFor(type, bill.originChamber);
  const current: Stage = laws?.length ? 'Law' : progress.stage;

  const votes = useMemo(() => billVotes(actions, congress), [actions, congress]);

  const sponsor = bill.sponsors?.[0];
  const cosponsorCount = bill.cosponsors?.count ?? 0;
  const amendmentCount = bill.amendments?.count ?? 0;

  // Cosponsors feed the Cosponsors tab and the support charts. On the DEMO_KEY the charts
  // are off, so they load only when the tab is opened.
  const cosponsorsQ = useAsync(
    () =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getBillCosponsors.initiate({ ...arg, offset, limit }, { subscribe: false, forceRefetch: refreshKey > 0 })).unwrap(),
        (r) => r.cosponsors,
      ),
    [congress, type, number],
    cosponsorCount > 0 && (!demoKey || tab === 'cosponsors'),
    refreshKey,
  );
  const amendmentsQ = useAsync(
    () =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getBillAmendments.initiate({ ...arg, offset, limit }, { subscribe: false, forceRefetch: refreshKey > 0 })).unwrap(),
        (r) => r.amendments,
      ),
    [congress, type, number],
    // On the DEMO_KEY the chart goes without its amendment marks: they load with the tab.
    amendmentCount > 0 && (!demoKey || tab === 'amendments'),
    refreshKey,
  );
  // Only "At a glance" and "Related records" use these, so the DEMO_KEY skips them.
  const committeesQ = useGetBillCommitteesQuery(arg, { skip: demoKey });
  const relatedCount = bill.relatedBills?.count ?? 0;
  const relatedQ = useGetBillRelatedBillsQuery({ ...arg, limit: 250 }, { skip: !relatedCount || (demoKey && tab !== 'related') });
  useRefetchOn(refreshKey, committeesQ);
  useRefetchOn(refreshKey, relatedQ);
  const committees = committeesQ.data?.committees ?? [];
  const related = relatedQ.data?.relatedBills ?? [];

  // Progress strip: done up to the furthest stage reached, halted after it on a veto or
  // failed vote, dated by the first action that reached each stage.
  const milestones = useMemo(() => milestonesFromActions(actions, type), [actions, type]);
  const lastStageIdx = Math.max(...stages.map((s, i) => (progress.reached.has(s) ? i : 0)));
  const steps = stages.map((s, i) => {
    const halted = !!progress.terminal && i === lastStageIdx + 1;
    const stage: Stage = halted ? (progress.terminal as Stage) : s;
    const date = milestones.get(stage)?.actionDate ?? (stage === 'Introduced' ? bill.introducedDate : undefined);
    return { label: stage === 'Committee' ? 'Committee' : stageText(stage), date: date ? day(date) : undefined, done: progress.reached.has(s) || i < lastStageIdx, final: s === 'Law', halted };
  });

  const committee = committees[0];
  const allTabs: [key: BillTab, label: string, count?: number][] = [
    ['actions', 'Actions', uniqActions.length],
    ['cosponsors', 'Cosponsors', cosponsorCount],
    ['votes', 'Votes', votes.length],
    ['amendments', 'Amendments', amendmentCount],
    ['summaries', 'Summaries', bill.summaries?.count ?? 0],
    ['text', 'Text', bill.textVersions?.count ?? 0],
    ['related', 'Related bills', relatedCount],
  ];
  const tabs = story ? allTabs.filter(([k]) => k !== 'actions' && k !== 'votes') : allTabs;

  // "At a glance": what the bill has, in the frame's order; a count of zero is left out.
  const textCount = bill.textVersions?.count ?? 0;
  // `name` is what a screen reader calls the link: the value, then what it counts.
  const counted = (t: BillTab, rowLabel: string, n: number, noun: string | undefined, more: string): BillFact[] => {
    const value = `${n.toLocaleString('en-US')}${noun ? ` ${noun}${n === 1 ? '' : 's'}` : ''}`;
    return n ? [{ label: rowLabel, value, name: `${value} ${more}`, href: tabHref(t), tab: t }] : [];
  };
  const lawsOfType = (t: string): BillFact[] => {
    const numbers = (laws ?? []).filter((l) => l.type === t).map((l) => l.number);
    if (!numbers.length) return [];
    const kind = t === 'Private Law' ? 'Private law' : 'Public law';
    const value = numbers.join(', ');
    return [{ label: kind, value, name: `${value}, ${kind.toLowerCase()}`, href: withParams('/', { congress, type: 'law' }) }];
  };
  const facts: BillFact[] = [
    ...(sponsor
      ? [{ label: 'Sponsor', value: rowName(sponsor), ...(sponsor.bioguideId ? { href: memberHref(sponsor.bioguideId) } : {}), note: partyState(sponsor) }]
      : []),
    ...(bill.introducedDate ? [{ label: 'Introduced', value: fullDay(bill.introducedDate) }] : []),
    ...(committee?.name ? [{ label: 'Committee', value: committee.name, href: apiHref(committee.url) ?? undefined }] : []),
    ...(bill.policyArea?.name ? [{ label: 'Subject', value: bill.policyArea.name }] : []),
    ...counted('cosponsors', 'Cosponsors', cosponsorCount, undefined, cosponsorCount === 1 ? 'cosponsor' : 'cosponsors'),
    ...counted('related', 'Related bills', relatedCount, 'bill', 'related to this one'),
    ...counted('text', 'Text', textCount, 'version', 'of the text'),
    ...lawsOfType('Public Law'),
    ...lawsOfType('Private Law'),
  ];

  // "Related records": what the facts and the page's votes don't already show.
  const linked: LinkedGroup[] = [
    { section: 'Committees', items: committees.filter((c) => c.name).map((c) => ({ label: [c.chamber, c.name].filter(Boolean).join(' · '), href: apiHref(c.url) })) },
    { section: 'Committee reports', items: (bill.committeeReports ?? []).map((r) => ({ label: String(r.citation ?? ''), href: apiHref(r.url) })) },
    {
      section: 'Related bills',
      items: related.slice(0, 6).map((r) => ({
        label: `${label(r.type, r.number)}${r.congress !== congress ? ` (${ordinal(Number(r.congress))})` : ''}${r.relationshipDetails?.[0]?.type ? ` · ${r.relationshipDetails[0].type}` : ''}`,
        href: billHref(r.congress, r.type, r.number),
      })),
    },
    { section: 'CBO cost estimates', items: (bill.cboCostEstimates ?? []).map((c) => ({ label: `${c.title || 'Cost estimate'}${c.pubDate ? ` · ${day(c.pubDate)}` : ''}`, href: c.url, external: true })) },
  ];
  const records = linked.map((g) => ({ ...g, items: g.items.filter((i) => i.label) })).filter((g) => g.items.length);

  return {
    congress,
    type,
    number,
    name,
    current,
    status,
    uniqActions,
    progress,
    stages,
    steps,
    votes,
    sponsor,
    cosponsorCount,
    amendmentCount,
    relatedCount,
    cosponsorsQ,
    amendmentsQ,
    relatedQ,
    tabs,
    section,
    tab,
    tabHref,
    setTab: (t: BillTab) => {
      if (t === tab) return;
      track('tab', { page: 'bill', tab: t });
      nav.push(tabHref(t), { scroll: false });
    },
    facts,
    records,
    votesOpen,
    setVotesOpen,
    /** congress.gov's page for the bill. */
    siteHref: bill.legislationUrl || `https://www.congress.gov/bill/${ordinal(congress)}-congress`,
    apiPath: `bill/${congress}/${type}/${number}`,
  };
}

// The Summaries tab: CRS summaries, newest first.
export function useBillSummaries(arg: GetBillSummariesApiArg) {
  const q = useGetBillSummariesQuery(arg);
  const list = useMemo(() => [...(q.data?.summaries || [])].sort((a, b) => String(b.updateDate).localeCompare(String(a.updateDate))), [q.data]);
  return { q, list };
}

// The Text tab: text versions, newest first.
export function useBillTexts(arg: GetBillTextsApiArg, refreshKey = 0) {
  const q = useGetBillTextsQuery(arg);
  useRefetchOn(refreshKey, q);
  const list = useMemo(() => [...(q.data?.textVersions || [])].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? ''))), [q.data]);
  return { q, list };
}

// Which chamber (or the President) an action belongs to, from its source system and type.
export function actionChamber(a: BillAction): string {
  if (a.type === 'President' || a.type === 'BecameLaw' || a.type === 'Veto') return 'President';
  const src = a.sourceSystem?.name || '';
  if (/house/i.test(src)) return 'House';
  if (/senate/i.test(src)) return 'Senate';
  return '';
}

// Newest first, as congress.gov lists them.
export const actionsNewestFirst = (actions: BillAction[]) =>
  [...actions].sort((a, b) => String(b.actionDate).localeCompare(String(a.actionDate)) || String(b.actionTime ?? '').localeCompare(String(a.actionTime ?? '')));

export { billAmendmentOutcome, type AmendmentOutcome };

// ---------- the vote's words ----------

export const MORE_SUMMARY_LINK = 'Read more under Summaries';
export const VOTE_NEEDS_KEY = 'Needs an API key';

/** "House vote 355, Dec 11, 2026. On Passage: Passed." */
export function voteLine({ number, date, question, result }: BillVoteRow): string {
  const said = [question, result].filter(Boolean).join(': ');
  return `${[number, date].filter(Boolean).join(', ')}.${said ? ` ${said.replace(/\.$/, '')}.` : ''}`;
}

/** Whether a party table has anything to show (a quorum call has no yes or no). */
export const hasPartyVotes = (parties: PartyTotals[]) => parties.some((p) => p.yes || p.no || p.present);

/** One of the other votes as a list row. Before the roll call is in, its action's text names it. */
export function voteListItem(r: BillVoteRow) {
  return {
    key: r.key,
    number: r.number,
    date: r.date,
    title: r.question || clip(r.label, 220),
    href: r.href,
    yes: r.yes,
    no: r.no,
    totalsPending: r.status === 'loading',
    noTotalsReason: r.status === 'link' ? VOTE_NEEDS_KEY : r.failedText,
    result: r.result,
    testID: `bill-vote-${r.key}`,
  };
}

// ---------- how it got here ----------

export const FIRST_ACTIONS = 25;
export const NO_ACTIONS = 'No actions recorded yet.';
export const allActionsLabel = (n: number) => `All actions (${n.toLocaleString('en-US')})`;
export const FEWER_ACTIONS = 'Fewer actions';

export type BillActionRow = {
  /** "Dec 11, 2026" */
  date: string;
  isoDate: string;
  /** A plain sentence, else the official text. */
  text: string;
  /** The official text, when `text` isn't it. */
  official?: string;
  chamber: string;
  committees: { name: string; href: string | null }[];
};

// A second source repeats an action with a heading of its own in front of the same words.
// After an override vote the heading may have no colon.
const SOURCE_PREFIX = /^(?:(?:Passed\/agreed to in (?:House|Senate)|Resolving differences -- (?:House|Senate) actions|Conference committee actions|Conference report agreed to in (?:House|Senate)|(?:Passed|Failed of passage in) (?:House|Senate)(?: over veto)?):\s*|(?:Passed|Failed of passage in) (?:House|Senate) over veto\s+(?=On passage|Two-thirds))/;
const bare = (text: string) => text.replace(SOURCE_PREFIX, '').trim();
// The second report also drops the space before "(" and often the Congressional Record pages.
const words = (text: string) => bare(text).replace(/\s*\(/g, ' (');
const RECORD_PAGES = / \((?:consideration|(?:\d\d\/\d\d\/\d{4} )?text)\b[^()]*\)$/;
const officialOf = (r: BillActionRow) => r.official ?? r.text;

// One event reported twice: the same day and the same words, or the same words with the Record
// pages left off one of them. The sentences have to agree too, unless one report has none.
function sameEvent(a: BillActionRow, b: BillActionRow): boolean {
  if (a.isoDate !== b.isoDate || (a.official && b.official && a.text !== b.text)) return false;
  const [x, y] = [words(officialOf(a)), words(officialOf(b))];
  return x === y || x.replace(RECORD_PAGES, '') === y || y.replace(RECORD_PAGES, '') === x;
}

// The report with the sentence, the fuller official text, and what either knows of who.
function mergeRows(a: BillActionRow, b: BillActionRow): BillActionRow {
  const main = !a.official && b.official ? b : a;
  const other = main === a ? b : a;
  const more = words(officialOf(b)).length - words(officialOf(a)).length;
  const full = bare(officialOf(more > 0 || (!more && SOURCE_PREFIX.test(officialOf(a))) ? b : a));
  const names = new Set(main.committees.map((c) => c.name));
  return {
    ...main,
    ...(main.official ? { official: full } : { text: full }),
    chamber: main.chamber || other.chamber,
    committees: [...main.committees, ...other.committees.filter((c) => !names.has(c.name))],
  };
}

/** A bill's actions as the list shows them, newest first, an event two sources report once. */
export function billActionRows(actions: BillAction[], bill: { type: string; congress: number }, now: number): BillActionRow[] {
  // A measure sent back or dropped is not on its way anywhere, so no row says "It now goes".
  const undone = actions.some((a) => undoes(a.text ?? ''));
  const about = { ...bill, currentCongress: undone ? 0 : currentCongress(now) };
  // The rows say what the header says of a passage the second chamber made with changes.
  const amended = actions.some((a) => showsAmendment(a.text ?? '', bill.type));
  const rows: BillActionRow[] = [];
  for (const a of actionsNewestFirst(actions)) {
    const said = actionSentence(a, about, { amended });
    const row: BillActionRow = {
      date: a.actionDate ? day(a.actionDate) : '',
      isoDate: a.actionDate ?? '',
      text: said?.text ?? '',
      ...(said?.plain ? { official: a.text } : {}),
      chamber: actionChamber(a),
      committees: (a.committees ?? []).flatMap((c) => (c.name ? [{ name: c.name, href: apiHref(c.url) }] : [])),
    };
    const at = rows.findIndex((r) => sameEvent(r, row));
    if (at < 0) rows.push(row);
    else rows[at] = mergeRows(rows[at], row);
  }
  return rows;
}

// ---------- the other tabs' words ----------

// The bill page's Cosponsors, Amendments, Text and Related bills tabs as plain data, for both apps.

export type CosponsorFilter = 'all' | 'D' | 'R' | 'I' | 'withdrawn';
export type CosponsorRow = {
  key: string;
  name: string;
  href: string;
  /** "Republican, Pennsylvania, district 15" */
  who: string;
  /** "original cosponsor, joined Feb 3, 2025", "joined Mar 1, 2025" or "withdrew Apr 2, 2025" */
  when: string;
};

const PARTY_WORD: Record<string, string> = { D: 'Democrat', R: 'Republican', I: 'Independent', ID: 'Independent' };

function cosponsorRow(c: BillCosponsor): CosponsorRow {
  const district = c.district == null ? '' : Number(c.district) ? `district ${c.district}` : 'at large';
  const joined = c.sponsorshipDate ? `joined ${day(c.sponsorshipDate)}` : '';
  return {
    key: `${c.bioguideId}-${c.sponsorshipDate}`,
    name: sponsorName(c),
    href: memberHref(c.bioguideId),
    who: [c.party && (PARTY_WORD[c.party] ?? c.party), c.state && (STATES[c.state] ?? c.state), district].filter(Boolean).join(', '),
    when: c.sponsorshipWithdrawnDate
      ? `withdrew ${day(c.sponsorshipWithdrawnDate)}`
      : [c.isOriginalCosponsor ? 'original cosponsor' : '', joined].filter(Boolean).join(', '),
  };
}

/** The Cosponsors tab with `filter` chosen: the count line, the choices and the names. A party
 *  choice is of the active cosponsors; Independents and Withdrawn are offered only when there are any. */
export function billCosponsorView(cosponsors: BillCosponsor[], filter: CosponsorFilter) {
  const active = cosponsors.filter((c) => !c.sponsorshipWithdrawnDate);
  const withdrawn = cosponsors.filter((c) => c.sponsorshipWithdrawnDate);
  const filters: [CosponsorFilter, string][] = [['all', 'All'], ['D', 'Democrats'], ['R', 'Republicans']];
  if (active.some((c) => partyKey(c.party) === 'I')) filters.push(['I', 'Independents']);
  if (withdrawn.length) filters.push(['withdrawn', `Withdrawn ${withdrawn.length.toLocaleString('en-US')}`]);
  const list = filter === 'withdrawn' ? withdrawn : filter === 'all' ? active : active.filter((c) => partyKey(c.party) === filter);
  return {
    countLine: `${active.length.toLocaleString('en-US')} active cosponsor${active.length === 1 ? '' : 's'}`,
    filters,
    rows: list.map(cosponsorRow),
    empty: filter === 'all' ? 'No active cosponsors.' : 'No cosponsors in this group.',
  };
}

export type AmendmentRow = {
  key: string;
  number: string;
  href: string;
  /** "Adopted" or "Rejected", as its latest action says; '' for anything else. */
  outcome: '' | 'Adopted' | 'Rejected';
  purpose: string;
  action: string;
  /** The latest action's day as the API gives it, and as words. */
  isoDate: string;
  date: string;
};

/** The amendments, the latest acted on first. */
export function billAmendmentRows(amendments: BillAmendment[], congress: number): AmendmentRow[] {
  return [...amendments]
    .sort((a, b) => String(b.latestAction?.actionDate ?? '').localeCompare(String(a.latestAction?.actionDate ?? '')))
    .map((a) => {
      const outcome = billAmendmentOutcome(a.latestAction?.text);
      return {
        key: `${a.type}-${a.number}`,
        number: amdtLabel(a.type, a.number),
        href: amendmentHref(a.congress ?? congress, a.type, a.number),
        outcome: outcome === 'Other' ? '' : outcome,
        purpose: clip(a.purpose || a.description, 300),
        action: a.latestAction?.text ?? '',
        isoDate: a.latestAction?.actionDate ?? '',
        date: day(a.latestAction?.actionDate),
      };
    });
}

/** "Showing the first 250 of 1,024.", or '' when all are there. */
export const shownOfLine = (shown: number, total: number) => (shown < total ? `Showing the first ${shown.toLocaleString('en-US')} of ${total.toLocaleString('en-US')}.` : '');

/** "Passed House, Jul 1, 2025" */
export const summaryHeading = (s: { actionDesc?: string; actionDate?: string }) => [s.actionDesc || 'Summary', day(s.actionDate)].filter(Boolean).join(', ');

export type TextRow = { type: string; date: string; formats: { label: string; url: string }[] };

/** The text versions' names, days and links; only web addresses are linked. */
export function billTextRows(versions: NonNullable<GetBillTextsApiResponse['textVersions']>): TextRow[] {
  return versions.map((t) => ({
    type: t.type || 'Text',
    date: day(t.date),
    formats: (t.formats ?? []).flatMap((f) => {
      const url = safeUrl(f.url);
      return url ? [{ label: f.type || 'Link', url }] : [];
    }),
  }));
}

export type RelatedRow = {
  key: string;
  number: string;
  href: string;
  /** "118th Congress" when it isn't this bill's. */
  congress: string;
  title: string;
  /** "Identical bill, Related bill" */
  relationship: string;
  /** "Identified by CRS, House" */
  identifiedBy: string;
  date: string;
  action: string;
};

export function billRelatedRows(related: NonNullable<GetBillRelatedBillsApiResponse['relatedBills']>, congress: number): RelatedRow[] {
  return related.map((r) => {
    // The API misspells the key on some records.
    const latest = r.latestAction ?? r.lastestAction;
    const details = r.relationshipDetails ?? [];
    const uniq = (words: (string | undefined)[]) => [...new Set(words.filter(Boolean))].join(', ');
    const by = uniq(details.map((d) => d.identifiedBy));
    return {
      key: `${r.congress}-${r.type}-${r.number}`,
      number: label(r.type, r.number),
      href: billHref(r.congress, r.type, r.number),
      congress: r.congress !== congress ? `${ordinal(Number(r.congress))} Congress` : '',
      title: r.title ?? '',
      relationship: uniq(details.map((d) => d.type)),
      identifiedBy: by ? `Identified by ${by}` : '',
      date: day(latest?.actionDate),
      action: latest?.text ?? '',
    };
  });
}
