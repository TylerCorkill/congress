import type { BillListItem } from '@congress/api/types';
import { DAY_MS } from '../format';
import { billRef, citedBill, voteOutcome, type BillRef, type VoteRow } from '../votes';

// The Bills front page's big moments: what Congress did in the last week that it can lead with.
// Chosen by fixed rules from new laws and roll calls; anything the rules don't name is left out.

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
function week(now: number): [string, string] {
  const today = new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  return [new Date(Date.parse(`${today}T12:00:00Z`) - 6 * DAY_MS).toISOString().slice(0, 10), today];
}

/**
 * Up to four big moments of the last seven days (Eastern), newest first, one per bill.
 * `laws` are bill list records; the votes are rows of either chamber, House ones filled in
 * from their detail (the list alone has no question or counts). Empty for a quiet week.
 */
export function frontPageMoments(laws: BillListItem[], houseVotes: VoteRow[], senateVotes: VoteRow[], now: number): Moment[] {
  const [first, last] = week(now);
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
