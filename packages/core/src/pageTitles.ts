// What the browser tab and a screen reader call each page (WCAG 2.4.2), from the parsed
// route params alone: naming a page never asks the server for anything. Where a page later
// has a better name (a bill's title, a member's name), its view sets it.
import type { FPScope } from './fingerprint';
import { fingerprintTitle } from './fingerprintWords';
import { amdtLabel, currentCongress, label, lc, ordinal } from './format';
import type * as R from './routeParams';

export const SITE_NAME = 'Congress';
export const pageTitle = (name: string) => `${name} | ${SITE_NAME}`;

const inCongress = (what: string, congress: number) => `${what}, ${ordinal(congress)} Congress`;
const chamberWord = (c: string) => (c === 'house' ? 'House' : c === 'senate' ? 'Senate' : c === 'joint' ? 'Joint' : '');
/** "House hearing 123", "Committee hearing 123" when no chamber is named. */
const ofChamber = (c: string, what: string) => `${chamberWord(c) || 'Committee'} ${what}`;

// The lists' names don't follow their filters: the page's count line says what a filter did.
export const BILLS_NAME = 'Bills';
export const MEMBERS_NAME = 'Members';
export const VOTES_NAME = 'Votes';
export const HUB_NAME = 'All collections';
export const PRIVACY_NAME = 'Privacy';
export const NOT_FOUND_NAME = 'Page not found';

// The Browse lists' own titles (browse/collections, which is client code); a test keeps
// them the same.
export const COLLECTION_NAMES: Record<string, string> = {
  amendments: 'Amendments',
  summaries: 'Bill summaries',
  'house-votes': 'House roll-call votes',
  nominations: 'Nominations',
  treaties: 'Treaties',
  committees: 'Committees',
  reports: 'Committee reports',
  prints: 'Committee prints',
  meetings: 'Committee meetings',
  hearings: 'Published hearings',
  'house-communications': 'House communications',
  'senate-communications': 'Senate communications',
  requirements: 'Reporting requirements',
  'daily-record': 'Daily Record',
  'bound-record': 'Bound Record',
  crs: 'CRS reports',
  congresses: 'Congresses',
};

export const SEARCH_NAME = 'Search';
const SEARCH_FOR = 'Search: ';
const MATCHING = 'Bills matching “';
export const searchName = ({ q, show }: { q: string; show?: 'titles' }) => (!q ? SEARCH_NAME : show ? `${MATCHING}${q}”` : `${SEARCH_FOR}${q}`);
/** A page's title without what was typed: what usage counts may be told (apps/web/lib/analytics.ts). */
export const untypedTitle = (title: string) => (title.startsWith(SEARCH_FOR) || title.startsWith(MATCHING) ? pageTitle(SEARCH_NAME) : title);

/** "H.R. 1, 119th Congress", then the bill's title once it is known. */
export function billName({ congress, type, number }: Pick<R.BillParams, 'congress' | 'type' | 'number'>, title?: string) {
  const name = inCongress(label(type, number), congress);
  return title ? `${name}: ${title}` : name;
}

/** The Bioguide ID until the member's name is known. */
export const memberName = (id: string, name?: string) => name || `Member ${id}`;

/** The page's heading, with the Congress (and the chamber, which the heading leaves out). */
export function fingerprintName({ congress, scope }: { congress: number; scope: FPScope }) {
  const title = fingerprintTitle(congress, scope, currentCongress());
  const where = [chamberWord(scope.chamber), title.includes(`${ordinal(congress)} Congress`) ? '' : `${ordinal(congress)} Congress`];
  return [title, ...where.filter(Boolean)].join(', ');
}

type Roll = { congress: number; session: number; roll: number };
export const rollCallName = (chamber: 'House' | 'Senate', { congress, session, roll }: Roll) =>
  `${inCongress(`${chamber} vote ${roll}`, congress)}, ${ordinal(session)} session`;

export const amendmentName = ({ congress, type, number }: { congress: number; type: string; number: string }) =>
  inCongress(amdtLabel(type, number), congress);
export const nominationName = ({ congress, id }: { congress: number; id: string }) => inCongress(`Nomination PN${id}`, congress);
export const treatyName = ({ congress, number, suffix }: { congress: number; number: number; suffix?: string }) =>
  `Treaty Doc. ${congress}-${number}${suffix ?? ''}`;
export const committeeName = ({ chamber, code }: { chamber: string; code: string }) => ofChamber(chamber, `committee ${lc(code)}`);
const REPORT_TYPES = { hrpt: 'H. Rept.', srpt: 'S. Rept.', erpt: 'Ex. Rept.' };
export const reportName = ({ congress, type, number }: { congress: number; type: keyof typeof REPORT_TYPES; number: number }) =>
  `${REPORT_TYPES[type]} ${congress}-${number}`;
export const printName = ({ congress, chamber, jacket }: { congress: number; chamber: string; jacket: number }) =>
  inCongress(ofChamber(chamber, `print ${jacket}`), congress);
export const meetingName = ({ congress, chamber, id }: { congress: number; chamber: string; id: string }) =>
  inCongress(ofChamber(chamber, `meeting ${id}`), congress);
export const hearingName = ({ congress, chamber, jacket }: { congress: number; chamber: string; jacket: number }) =>
  inCongress(ofChamber(chamber, `hearing ${jacket}`), congress);
export const communicationName = ({ prefix, congress, type, number }: { prefix: R.CommunicationPrefix; congress: number; type: string; number: number }) =>
  inCongress(`${prefix === 'house-communication' ? 'House' : 'Senate'} communication ${type.toUpperCase()} ${number}`, congress);
export const requirementName = ({ number }: { number: number }) => `House reporting requirement ${number}`;
export const crsName = ({ id }: { id: string }) => `CRS report ${id.toUpperCase()}`;
export const dailyRecordName = ({ volume, issue }: { volume: number; issue: number }) => `Daily Congressional Record, volume ${volume}, issue ${issue}`;
export const boundRecordName = ({ year, month, day }: { year: number; month: number; day: number }) =>
  `Bound Congressional Record, ${new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })}`;
