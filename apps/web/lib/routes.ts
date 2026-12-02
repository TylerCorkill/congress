import { AMDT_LABEL, TYPE_LABEL, lc } from './format';

// In-app URLs. Detail routes mirror the congress.gov API path, so any
// api.congress.gov URL in a response maps to a page here (apiHref).

export const billHref = (congress: unknown, type: unknown, number: unknown) => `/bill/${congress}/${lc(type)}/${number}`;
export const memberHref = (id: unknown) => `/member/${id}`;
export const amendmentHref = (congress: unknown, type: unknown, number: unknown) => `/amendment/${congress}/${lc(type)}/${number}`;
export const houseVoteHref = (congress: unknown, session: unknown, roll: unknown) => `/house-vote/${congress}/${session}/${roll}`;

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
