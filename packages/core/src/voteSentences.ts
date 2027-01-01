// The two sentences a vote page explains itself with, built only from the vote's own numbers and
// result text by fixed rules: a status line ("The House passed it 376 to 43 on December 11.") and
// a party-split line ("Every Democrat who voted said yes."). Shared by the web and native apps.
// en-US whatever the reader's locale. The spaces that must not wrap are no-break spaces.

import { PARTY_NAME } from './format';
import { voteOutcome, type PartyTotals } from './votes';

export const NB = '\u00a0';

export type StatusVote = {
  chamber: 'House' | 'Senate';
  /** Matched exactly. Senate callers pass questionShort, House callers voteQuestion. */
  question: string;
  /** The official result: Senate resultShort, House result. */
  result: string;
  totals: PartyTotals[];
  /** YYYY-MM-DD; '' when unknown. */
  date: string;
};

const PASSAGE = [
  'On Passage', 'On Passage of the Bill', 'On the Joint Resolution',
  'On Motion to Suspend the Rules and Pass', 'On Motion to Suspend the Rules and Pass, as Amended',
];
const RESOLUTION = [
  'On Agreeing to the Resolution', 'On the Resolution', 'On the Concurrent Resolution',
  'On Motion to Suspend the Rules and Agree', 'On Motion to Suspend the Rules and Agree, as Amended',
];
const SPEAKER = 'Election of the Speaker';
/** What follows the counts of a tie that passed the Senate, here and in the front page's headlines. */
export const TIE_BROKEN = ', with the Vice President breaking the tie';

/** "December 11" in now's year, else "February 5, 2020". The year now is read in Eastern time. */
export function sentenceDate(date: string, now: Date): string {
  if (!date) return '';
  const day = new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric' }).replace(' ', NB);
  const year = date.slice(0, 4);
  return year === now.toLocaleDateString('en-US', { timeZone: 'America/New_York', year: 'numeric' }) ? day : `${day}, ${year}`;
}

// The verbs for a vote that passed and one that failed, when the question is one we know.
function verbs(chamber: StatusVote['chamber'], question: string): [string, string] | null {
  if (PASSAGE.includes(question)) return ['passed it', 'rejected it'];
  if (RESOLUTION.includes(question)) return ['agreed to it', 'rejected it'];
  if (chamber === 'Senate' && question === 'On the Nomination') return ['confirmed the nominee', 'rejected the nominee'];
  return null;
}

export function statusSentence({ chamber, question, result, totals, date }: StatusVote, now: Date): string {
  const sum = (k: 'yes' | 'no' | 'present') => totals.reduce((n, p) => n + p[k], 0);
  const [yes, no, present] = [sum('yes'), sum('no'), sum('present')];
  const d = sentenceDate(date, now);
  const on = d ? ` on ${d}` : '';
  // The official result and the date, for the forms that open with it.
  const official = (counts = '') => (result ? `${result}${counts}${on ? `,${on}` : ''}` : '');
  const end = (s: string) => (s ? `${s}.` : '');

  if (question === SPEAKER) return end(official());
  if (!yes && !no) return end(present ? `${present} ${present === 1 ? 'member' : 'members'} answered present${on}` : official());

  const outcome = voteOutcome(result);
  const v = verbs(chamber, question);
  const count = `${yes}${NB}to${NB}${no}`;
  // A tie the Senate passes needs the Vice President's vote, except a ruling of the chair, which
  // a tie leaves standing ("Decision of Chair Sustained").
  const tie = chamber === 'Senate' && outcome === 'passed' && yes === no && !/sustain/i.test(result) ? TIE_BROKEN : '';
  if (v && outcome === 'failed' && yes > no) return `It failed ${count}${on}, short of the votes it needed.`;
  if (v && outcome !== 'other') return `The ${chamber} ${v[outcome === 'passed' ? 0 : 1]} ${count}${on}${tie}.`;
  return result ? `${official(`, ${count}`)}${tie}.` : '';
}

const SINGULAR = { D: 'Democrat', R: 'Republican' };
const NUMBER_WORD = ['three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

// The N from 3 to 10 whose 1 in N is within one point of minority/voted, the nearest; else 0.
function oneIn(minority: number, voted: number): number {
  let best = 0;
  let off = Infinity;
  for (let n = 3; n <= 10; n++) {
    const d = Math.abs(minority / voted - 1 / n);
    // |m/v - 1/n| <= 1/100, in whole numbers so the edge is exact.
    if (100 * Math.abs(minority * n - voted) <= n * voted && d < off) [best, off] = [n, d];
  }
  return best;
}

function partySentence({ party, yes, no }: PartyTotals & { party: 'D' | 'R' }): string {
  const voted = yes + no;
  if (!yes || !no) return `Every ${SINGULAR[party]} who voted said ${yes ? 'yes' : 'no'}.`;
  if (yes === no) return `${PARTY_NAME[party]} split evenly, ${yes}${NB}to${NB}${no}.`;
  const minority = Math.min(yes, no);
  const said = yes < no ? 'yes' : 'no';
  const n = oneIn(minority, voted);
  if (n) return `One in ${NUMBER_WORD[n - 3]} ${PARTY_NAME[party]} who voted said ${said}.`;
  return `${minority} of the${NB}${voted}${NB}${PARTY_NAME[party]} who voted said ${said}.`;
}

/** How Democrats and Republicans voted; '' when neither cast a yes or no. */
export function splitSentence(totals: PartyTotals[], { impeachment = false }: { impeachment?: boolean } = {}): string {
  const members = (p: PartyTotals) => p.yes + p.no + p.present + p.nv;
  const oneWay = (p: PartyTotals) => Number(!p.yes || !p.no);
  const parties = totals
    .filter((p): p is PartyTotals & { party: 'D' | 'R' } => p.party !== 'I' && p.yes + p.no > 0)
    // All one way first; then the larger party, Republicans on a tie.
    .sort((a, b) => oneWay(b) - oneWay(a) || members(b) - members(a) || (a.party === 'R' ? -1 : 1));
  if (!parties.length) return '';
  return [...parties.map(partySentence), ...(impeachment ? ['A yes is a vote of guilty.'] : [])].join(' ');
}
