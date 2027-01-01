import { AMDT_LABEL, currentCongress, TYPE_LABEL, lc } from './format';

// In-app URLs. Detail routes mirror the congress.gov API path, so any
// api.congress.gov URL in a response maps to a page here (apiHref).

export const billHref = (congress: unknown, type: unknown, number: unknown) => `/bill/${congress}/${lc(type)}/${number}`;
export const memberHref = (id: unknown) => `/member/${id}`;
export const amendmentHref = (congress: unknown, type: unknown, number: unknown) => `/amendment/${congress}/${lc(type)}/${number}`;
// The congress.gov API has House roll calls from the 115th Congress on. An older one has no page
// with its data here, so every link to it goes to the Clerk of the House instead.
export const hasHouseVotes = (congress: unknown) => Number(congress) >= 115;
/** The calendar year of a session, which the Clerk files by: the 114th Congress's 2nd is 2016. */
export const clerkYear = (congress: unknown, session: unknown) => 1786 + 2 * Number(congress) + Number(session);
export const clerkVoteHref = (congress: unknown, session: unknown, roll: unknown) => `https://clerk.house.gov/Votes/${clerkYear(congress, session)}${roll}`;
export const houseVoteHref = (congress: unknown, session: unknown, roll: unknown) =>
  hasHouseVotes(congress) ? `/house-vote/${congress}/${session}/${roll}` : clerkVoteHref(congress, session, roll);
export const treatyHref = (c: unknown, n: unknown, suffix?: string | null) => `/treaty/${c}/${n}${suffix ? '/' + suffix : ''}`;
// Senate roll calls come from senate.gov, not the API, so this route has no API twin.
export const senateVoteHref = (congress: unknown, session: unknown, roll: unknown) => `/vote/senate/${congress}/${session}/${roll}`;
export const voteHref = (chamber: string, congress: unknown, session: unknown, roll: unknown) =>
  /senate/i.test(chamber) ? senateVoteHref(congress, session, roll) : houseVoteHref(congress, session, roll);
export const votesHref = (o: { chamber?: 'house' | 'senate' | ''; congress?: number | string; session?: number | string } = {}) => withParams('/votes', o);
// congress: the Congress the query is read in, when not the current one.
// titles: every bill whose title matches, from `offset`, in place of the search page's sections.
export const searchHref = (q: string, congress?: number, titles?: { offset?: number }) =>
  withParams('/search', { q, congress: congress && congress !== currentCongress() ? congress : '', show: titles ? 'titles' : '', offset: titles?.offset || '' });
export const collectionHref = (key: string, params: Record<string, unknown> = {}) => withParams(`/browse/${key}`, params);

// A bill or amendment reference as a link target (null if it's neither).
export const legHref = (c: unknown, type: unknown, number: unknown) =>
  TYPE_LABEL[lc(type)] ? billHref(c, type, number) : AMDT_LABEL[lc(type)] ? amendmentHref(c, type, number) : null;

const ROUTED = new Set([
  'bill', 'member', 'amendment', 'nomination', 'treaty', 'committee', 'committee-report', 'committee-print',
  'committee-meeting', 'hearing', 'house-communication', 'senate-communication', 'house-requirement',
  'crsreport', 'daily-congressional-record', 'bound-congressional-record', 'house-vote',
]);

// Map an api.congress.gov URL to this app's route for it.
export function apiHref(url: unknown): string | null {
  const m = String(url || '').match(/api\.congress\.gov\/v3\/([^?#]+)/);
  if (!m) return null;
  const p = m[1].replace(/\/+$/, '');
  const head = p.split('/')[0];
  if (!ROUTED.has(head)) return null;
  return '/' + (head === 'bill' || head === 'amendment' ? p.toLowerCase() : p);
}

// Build a path with query params, dropping empty ones.
export function withParams(base: string, params: Record<string, unknown>) {
  const qs = new URLSearchParams(
    Object.entries(params)
      .filter(([, v]) => v !== '' && v != null && v !== false)
      .map(([k, v]) => [k, String(v)]),
  ).toString();
  return qs ? `${base}?${qs}` : base;
}
