'use client';

import { congressApi } from '@congress/api/generated';
import type { BillListItem } from '@congress/api/types';
import { allPages, useAsync, useNow, useRefresh } from '../fetching';
import { congressFirstYear, currentCongress, DAY_MS, label } from '../format';
import type { BillsParams } from '../routeParams';
import { billHref } from '../routes';
import { senateApi, useAppDispatch, useDemoKey } from '../store';
import { NB, sentenceDate, splitSentence, TIE_BROKEN } from '../voteSentences';
import { billRef, citedBill, houseParties, houseVoteRow, partyTotalsOf, senateVoteRow, voteOutcome, type BillRef, type PartyTotals, type VoteRow } from '../votes';

// The Bills front page: what Congress did in the last week that the page can lead with.
// The moments are chosen by fixed rules from new laws and roll calls (anything the rules don't
// name is left out), headlined by fixed patterns, and loaded by useFrontPage.

export type MomentBill = BillRef & { congress: number };

/** A bill that became law, or a roll call that moved one: passed it, agreed to the other
 *  chamber's changes, or voted to override a veto. */
export type Moment =
  | { kind: 'law'; bill: MomentBill; date: string; law: string }
  | {
      kind: 'passage' | 'agreement' | 'override';
      bill: MomentBill;
      date: string;
      chamber: 'House' | 'Senate';
      session: number;
      roll: number;
      yes: number;
      no: number;
    };

const OVERRIDE = 'Passage, Objections of the President To The Contrary Notwithstanding';

// House questions, as the Clerk writes them. "with an Amendment" is no match: the bill goes back.
const HOUSE_PASSAGE = ['On Passage', 'On Motion to Suspend the Rules and Pass', 'On Motion to Suspend the Rules and Pass, as Amended'];
// These count for a concurrent resolution only; a simple one speaks for one chamber.
const HOUSE_ADOPTION = [
  'On Agreeing to the Resolution',
  'On Agreeing to the Resolution, as Amended',
  'On Motion to Suspend the Rules and Agree',
  'On Motion to Suspend the Rules and Agree, as Amended',
];
const HOUSE_CONCUR = [
  'On Motion to Concur in the Senate Amendment',
  'On Motion to Concur in the Senate Amendments',
  'On Motion to Suspend the Rules and Concur in the Senate Amendment',
  'On Motion to Suspend the Rules and Concur in the Senate Amendments',
  'On Motion to Suspend the Rules and Concur in Senate Adt to House Adt to Senate Adt',
];
const SENATE_PASSAGE = ['On Passage of the Bill', 'On the Joint Resolution', 'On the Concurrent Resolution'];

const CONCURRENT = ['hconres', 'sconres'];
const SIMPLE = ['hres', 'sres'];

function voteKind(v: VoteRow, type: string): 'passage' | 'agreement' | 'override' | null {
  if (v.chamber === 'House') {
    if (v.question === OVERRIDE) return 'override';
    if (HOUSE_PASSAGE.includes(v.question)) return 'passage';
    if (HOUSE_ADOPTION.includes(v.question)) return CONCURRENT.includes(type) ? 'passage' : null;
    return HOUSE_CONCUR.includes(v.question) ? 'agreement' : null;
  }
  if (SENATE_PASSAGE.includes(v.question)) return 'passage';
  // The Senate calls every motion "On the Motion"; the title says which, before the bill's own.
  const motion = v.title.split(';')[0];
  const concurs = v.question === 'On the Motion' && motion.startsWith('Motion to Concur in the House Amendment');
  return concurs && !/\bwith\b.*\bamendment/i.test(motion) ? 'agreement' : null;
}

function voteMoment(v: VoteRow): Moment | null {
  const bill = v.leg ? billRef(v.leg[0], v.leg[1]) : citedBill(v.issue);
  if (!bill || SIMPLE.includes(bill.type) || voteOutcome(v.result) !== 'passed' || v.yes == null || v.no == null) return null;
  const kind = voteKind(v, bill.type);
  if (!kind) return null;
  const { date, chamber, session, roll, yes, no, congress } = v;
  return { kind, bill: { ...bill, congress }, date, chamber, session, roll, yes, no };
}

function lawMoment(b: BillListItem): Moment | null {
  const law = b.latestAction?.text?.match(/^Became (?:Public|Private) Law No: (\d+-\d+)/)?.[1];
  const bill = billRef(b.type, b.number);
  const date = b.latestAction?.actionDate;
  return law && bill && date && b.congress ? { kind: 'law', bill: { ...bill, congress: b.congress }, date, law } : null;
}

const RANK = { law: 0, passage: 1, override: 1, agreement: 2 } as const;
const collator = new Intl.Collator('en', { numeric: true });

// Newest day first; on one day new laws, then passage and overrides, then agreement to changes;
// then the House before the Senate, the higher roll number, the higher law number.
function order(a: Moment, b: Moment): number {
  const first = b.date.localeCompare(a.date) || RANK[a.kind] - RANK[b.kind];
  if (first) return first;
  // Equal ranks: two laws, or two votes.
  if (a.kind === 'law') return collator.compare((b as typeof a).law, a.law);
  const other = b as typeof a;
  return a.chamber.localeCompare(other.chamber) || other.roll - a.roll;
}

/** At most this many moments lead the front page. */
export const MOMENTS = 4;

/** The Eastern-time day of `now`, and the day six before it, as YYYY-MM-DD. */
function weekOf(now: number): [string, string] {
  const today = new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  return [new Date(Date.parse(`${today}T12:00:00Z`) - 6 * DAY_MS).toISOString().slice(0, 10), today];
}

/**
 * Up to four big moments of the last seven days (Eastern), newest first, one per bill.
 * `laws` are bill list records; the votes are rows of either chamber, House ones filled in
 * from their detail (the list alone has no question or counts). Empty for a quiet week.
 */
export function frontPageMoments(laws: BillListItem[], houseVotes: VoteRow[], senateVotes: VoteRow[], now: number): Moment[] {
  const [first, last] = weekOf(now);
  const found = [...laws.map(lawMoment), ...[...houseVotes, ...senateVotes].map(voteMoment)]
    .filter((m): m is Moment => !!m && m.date >= first && m.date <= last)
    .sort(order);
  const bills = new Set<string>();
  return found
    .filter(({ bill }) => {
      const key = `${bill.congress}/${bill.type}/${bill.number}`;
      return !bills.has(key) && !!bills.add(key);
    })
    .slice(0, MOMENTS);
}

// ---------- headlines ----------

// A title is used as a bill's name when it reads as one: a short "… Act", with or without a
// number and year after it. Anything else (an official title) is shown below the headline.
const SHORT_TITLE = /\bAct(?: [IVXL]+)?(?: of \d{4}|, \d{4}| for Fiscal Year \d{4})?$/;
const OFFICIAL = /^(?:To |(?:A bill|A joint resolution|A concurrent resolution|An act|Making|Providing for|Directing|Expressing|Disapproving)\b)/i;
const LONGEST_NAME = 60;
const LONGEST_HEADLINE = 110;

function shortName(title: string): string | null {
  const name = title.trim().replace(/\.$/, '');
  return name.length <= LONGEST_NAME && SHORT_TITLE.test(name) && !OFFICIAL.test(name) ? name : null;
}

// What happened to `x` ("the Farm Act", "H.R. 1520"), in words that claim no more than the record.
function sentence(m: Moment, x: string, start: string): string {
  if (m.kind === 'law') return `${start} becomes law`;
  // Equal counts that passed the Senate: only the Vice President can have decided it.
  const tie = m.chamber === 'Senate' && m.yes === m.no ? TIE_BROKEN : '';
  const count = `${m.yes}${NB}to${NB}${m.no}${tie}`;
  if (m.kind === 'override') return `${m.chamber} votes to override the veto of ${x}, ${count}`;
  if (m.kind === 'agreement') return `${m.chamber} agrees to ${m.chamber === 'House' ? 'Senate' : 'House'} changes to ${x}, ${count}`;
  return `${m.chamber} ${CONCURRENT.includes(m.bill.type) ? 'agrees to' : 'passes'} ${x}, ${count}`;
}

export type Headline = {
  headline: string;
  /** The bill's title in full, when the headline names it by number. */
  detail?: string;
  /** "H.R. 11270, December 11". */
  meta: string;
};

/**
 * A moment's headline from its bill's title and its vote, by fixed patterns: the same words
 * whichever side wins. `title` is the bill's (undefined while unknown or not to be had); `now`
 * decides, in Eastern time, whether the date needs its year.
 */
export function frontPageHeadline(moment: Moment, title: string | undefined, now: number): Headline {
  const number = label(moment.bill.type, moment.bill.number).replace(' ', NB);
  const meta = `${number}, ${sentenceDate(moment.date, new Date(now)).replace(' ', NB)}`;
  const name = title ? shortName(title) : null;
  if (name) {
    const theName = /^(?:The|A|An) /.test(name) ? name : `the ${name}`;
    const headline = sentence(moment, theName, name);
    if (headline.length <= LONGEST_HEADLINE) return { headline, meta };
  }
  return { headline: sentence(moment, number, number), ...(title ? { detail: title } : {}), meta };
}

// ---------- the front page's data ----------

export type FrontStory = Headline & { href: string };
/** The first story; one that was a vote also has its counts by party and a sentence on them. */
export type FrontLead = FrontStory & { totals?: PartyTotals[]; split?: string };
/** No `lead` means there is nothing to show: loading, a quiet week, a failure, or not this page. */
export type FrontPage = { loading: boolean; lead?: FrontLead; more: FrontStory[]; refetch: () => void };

type Loaded = {
  /** The refetch it answers. */
  refresh: number;
  lead?: FrontLead;
  more: FrontStory[];
  /** Bill titles by bill address and the lead's counts by vote, for a refetch that can't read them again. */
  titles: Record<string, string>;
  totals: Record<string, PartyTotals[]>;
};

/**
 * The front page above the unfiltered first page of the current Congress's bills; on any other
 * page, and with the demo key, it sends nothing. It is an extra: a failure shows no message and
 * no front page, except that a failed refetch keeps the one already loaded. Stories arrive all
 * at once. Coming back from a filtered page loads nothing again.
 */
export function useFrontPage({ congress, chamber, type, sort, offset, from, to }: BillsParams): FrontPage {
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const mounted = useNow();
  const [refresh, refetch] = useRefresh();
  const enabled = !demoKey && congress === currentCongress() && !chamber && !type && !from && !to && !offset && (!sort || sort === 'updated');
  // As the Votes page picks it: the second session once its year has begun.
  const session: 1 | 2 = mounted >= Date.UTC(congressFirstYear(congress) + 1, 0, 3) ? 2 : 1;

  const { data, loading } = useAsync<Loaded>(
    async (signal, kept) => {
      if (kept && kept.refresh === refresh) return kept;
      const options = { subscribe: false, forceRefetch: refresh > 0 } as const;
      const now = Date.now();
      const [first] = weekOf(now);
      const [laws, house, senate] = await Promise.all([
        dispatch(congressApi.endpoints.getLawsByCongress.initiate({ congress, sort: 'updateDate desc', limit: 250 }, options)).unwrap(),
        // The list isn't in date order: the newest votes can be on any page.
        allPages(
          (o, l) => dispatch(congressApi.endpoints.getHouseVotesByCongressAndSession.initiate({ congress, session, offset: o, limit: l }, options)).unwrap(),
          (r) => r.houseRollCallVotes,
          { signal },
        ),
        dispatch(senateApi.endpoints.getSenateVoteList.initiate({ congress, session }, options)).unwrap(),
      ]);

      // The list has no question or counts: read each vote that could be a moment.
      const passed = house.filter((v) => {
        const bill = billRef(v.legislationType, v.legislationNumber);
        return bill && !SIMPLE.includes(bill.type) && voteOutcome(v.result) === 'passed' && String(v.startDate).slice(0, 10) >= first;
      });
      const details = await Promise.all(
        passed.map(async (v) => {
          const arg = { congress, session, voteNumber: Number(v.rollCallNumber) };
          const { houseRollCallVote } = await dispatch(congressApi.endpoints.getHouseVoteByCongressSessionAndVoteNumber.initiate(arg, options)).unwrap();
          return { row: houseVoteRow(v, houseRollCallVote), parties: houseParties(houseRollCallVote?.votePartyTotal) };
        }),
      );
      const moments = frontPageMoments(
        laws.bills || [],
        details.map((d) => d.row),
        senate.votes.map((v) => senateVoteRow(congress, session, v)),
        now,
      );

      const titles: Record<string, string> = {};
      const stories: FrontStory[] = await Promise.all(
        moments.map(async (m) => {
          const href = billHref(congress, m.bill.type, m.bill.number);
          const arg = { congress, billType: m.bill.type, billNumber: m.bill.number };
          const title = await dispatch(congressApi.endpoints.getBill.initiate(arg, options))
            .unwrap()
            .then((r) => r.bill?.title)
            .catch(() => kept?.titles[href]);
          if (title) titles[href] = title;
          return { ...frontPageHeadline(m, title, now), href };
        }),
      );

      const [lead, ...more] = stories;
      const totals: Record<string, PartyTotals[]> = {};
      const m = moments[0];
      if (!m || m.kind === 'law') return { refresh, lead, more, titles, totals };
      // One bill can be voted on again: counts belong to the vote, not the bill.
      const vote = `${m.chamber}/${m.session}/${m.roll}`;
      const parties =
        m.chamber === 'House'
          ? details.find((d) => d.row.roll === m.roll)!.parties
          : await dispatch(senateApi.endpoints.getSenateVote.initiate({ congress, session, roll: m.roll }, options))
              .unwrap()
              .then((r) => partyTotalsOf(r.members))
              .catch(() => kept?.totals[vote] || []);
      if (!parties.length) return { refresh, lead, more, titles, totals };
      totals[vote] = parties;
      return { refresh, lead: { ...lead, totals: parties, split: splitSentence(parties) }, more, titles, totals };
    },
    [congress, session],
    enabled,
    refresh,
  );

  return { loading: enabled && loading, lead: data?.lead, more: data?.more ?? [], refetch };
}
