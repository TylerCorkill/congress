import { currentCongress, label, listDate } from './format';
import { billHref } from './routes';
import { rowLaws, rowStatus, type BillStatus } from './sentences';
import { stageFromLatest } from './status';

// Bill helpers shared by the Bills list, the bill page, search and member pages.

// Stage names as the #4 designs show them.
const STAGE_TEXT: Record<string, string> = { Committee: 'In committee', Law: 'Became law' };
export const stageText = (stage: string) => STAGE_TEXT[stage] ?? stage;

// A sponsor as the API gives it: fullName "Rep. DeFazio, Peter A. [D-OR-4]".
export type SponsorLike = { bioguideId?: string; fullName?: string; firstName?: string; middleName?: string; lastName?: string; party?: string; state?: string; district?: number | string | null };
export const sponsorName = (s: SponsorLike) => (s.fullName ? s.fullName.replace(/\s*\[.*\]$/, '') : [s.firstName, s.lastName].filter(Boolean).join(' '));
// "D-OR-4", "R-TX", or what the bracket in fullName says.
export function sponsorTag(s: SponsorLike): string {
  if (s.party && s.state) return [s.party, s.state, s.district || null].filter(Boolean).join('-');
  return s.fullName?.match(/\[(.*)\]$/)?.[1] ?? s.party ?? '';
}

// Supporters = sponsor + active cosponsors, as a sentence (undefined while counting is not handled here).
export const supportersText = (n: number | null) =>
  n == null ? 'Supporter count unavailable' : `${n} supporter${n === 1 ? '' : 's'}: sponsor + ${Math.max(0, n - 1)} cosponsor${n === 2 ? '' : 's'}`;

const count = (n: number) => n.toLocaleString('en-US');

// "Rep. Johnson, Eddie Bernice [D-TX-30]" -> "Eddie Bernice Johnson"; a suffix stays last.
function readingName(s: SponsorLike): string {
  const [last, first, ...suffix] = sponsorName(s)
    .replace(/^(?:Rep|Sen|Del|Res\. ?Comm|Resident Commissioner)\.?\s+/, '')
    .split(/,\s*/);
  return [first ? `${first} ${last}` : last, ...suffix].join(', ');
}

// First, middle and last; fullName's where those are missing or all capitals ("EDDIE JOHNSON").
/** A sponsor's name in reading order, without the title: "Glenn Thompson". */
export function rowName(s: SponsorLike): string {
  const { firstName, middleName, lastName } = s;
  if (!firstName || !lastName) return sponsorName(s);
  if (s.fullName && !/\p{Ll}/u.test(`${firstName}${lastName}`)) return readingName(s);
  return [firstName, middleName, lastName].filter(Boolean).join(' ');
}

/** The line under a list row's title: "Glenn Thompson (R-PA), 12 supporters". */
export function billRowMeta({ sponsor, supporters }: { sponsor?: SponsorLike; supporters: number }): string {
  let who = '';
  if (sponsor) {
    const name = rowName(sponsor);
    // party and state, no district
    const tag = sponsorTag(sponsor).split('-').slice(0, 2).join('-');
    who = tag ? `${name} (${tag})` : name;
  }
  return [who, supporters ? `${count(supporters)} supporter${supporters === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ');
}

/**
 * The line over the bill list: "Showing 50 of 20,654 bills", "Showing 51 to 100 of …" on a
 * later page, or with the page filter typed "3 matches on this page". Nothing for no bills.
 */
export function billCountLine({ loaded, total, offset, law, matches }: { loaded: number; total: number; offset: number; law: boolean; matches?: number }): string {
  if (matches !== undefined) return `${count(matches)} ${matches === 1 ? 'match' : 'matches'} on this page`;
  // nothing to count: the list's empty message says so
  if (!loaded) return '';
  const range = offset ? `${count(offset + 1)} to ${count(offset + loaded)}` : count(loaded);
  const noun = law ? 'law' : 'bill';
  return `Showing ${range} of ${count(total)} ${total === 1 ? noun : `${noun}s`}`;
}

export const countingSupportersText = (done: number, of: number) => `Counting supporters… ${done} of ${of}`;

export type BillLike = {
  congress?: number;
  type?: string;
  number?: string;
  title?: string;
  latestAction?: { actionDate?: string; text?: string };
  laws?: unknown[];
  introducedDate?: string;
};

export type WithStatus<B> = B & { status: BillStatus | null };

/** A list row's bill with its status sentence, from what the row already has: no requests. */
export const withStatus = <B extends BillLike>(b: B): WithStatus<B> => ({
  ...b,
  status: rowStatus(
    { type: String(b.type ?? ''), congress: Number(b.congress), currentCongress: currentCongress(), laws: b.laws, introducedDate: b.introducedDate },
    b.latestAction,
  ),
});

/**
 * A list row's words for a bill, the same on every list and in both apps: citation, title,
 * where it goes, the status sentence and the date (with the year outside the current one).
 */
export function billListRow(b: WithStatus<BillLike>, now: number) {
  const type = String(b.type).toLowerCase();
  const number = label(b.type, b.number);
  return {
    key: `${b.congress}-${type}-${b.number}`,
    number,
    title: b.title || number,
    href: billHref(b.congress, type, b.number),
    status: b.status,
    date: listDate(b.latestAction?.actionDate, now) || undefined,
  };
}

export function billStage(b: BillLike) {
  const type = String(b.type ?? '');
  return rowLaws(b.laws, b.latestAction, type)?.length ? 'Law' : stageFromLatest(b.latestAction, type);
}

// An amendment's outcome, read from its latest action. Here so that neither the bill page's
// view-model nor its charts own it.
export type AmendmentOutcome = 'Adopted' | 'Rejected' | 'Other';
export const billAmendmentOutcome = (text = ''): AmendmentOutcome =>
  /not agreed|failed|rejected|tabled|fell|ruled out of order/i.test(text) ? 'Rejected' : /agreed to|adopted/i.test(text) ? 'Adopted' : 'Other';
