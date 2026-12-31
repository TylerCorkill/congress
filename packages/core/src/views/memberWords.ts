import type { MemberListItem } from '@congress/api/types';
import { currentCongress, ordinal, partyKey, STATES, stateCode } from '../format';
import type { MemberStatus } from '../routeParams';

// The words of the Members page (web and native): each row's party and seat, the intro that
// says who is counted and the count line over the list. "No members match" is NO_MATCH and
// the columns are splitColumns(), both in ../memberList.

// Seats that are not a representative's: the delegates' and Puerto Rico's.
const DELEGATES = new Set(['DC', 'AS', 'GU', 'MP', 'VI']);

/** A member's role, from their state's code and chamber. */
export function memberRole(code: string, chamber: 'House' | 'Senate'): 'Senator' | 'Representative' | 'Delegate' | 'Resident Commissioner' {
  if (chamber === 'Senate') return 'Senator';
  if (code === 'PR') return 'Resident Commissioner';
  return DELEGATES.has(code) ? 'Delegate' : 'Representative';
}

/** "(D-NC)": the party and state after a name. */
export function memberTag(m: MemberListItem): string {
  return `(${[partyKey(m.partyName), stateCode(m.state)].filter(Boolean).join('-')})`;
}

/** The seat in words, "Representative, district 12"; a former member's says so. */
export function memberSeat(m: MemberListItem, chamber: 'House' | 'Senate', former: boolean): string {
  let seat: string = memberRole(stateCode(m.state), chamber);
  if (seat === 'Representative' && m.district) seat = `Representative, district ${m.district}`;
  return former ? `${seat}. Former member` : seat;
}

type Counted = { count: number; status: Exclude<MemberStatus, ''>; state: string; congress: number };

/** Who the list counts, "The 38 people serving from Texas in the 119th Congress."; '' for nobody. */
export function membersIntro({ count, status, state, congress }: Counted): string {
  if (!count) return '';
  const one = count === 1;
  const who = one ? 'The one person' : `The ${count.toLocaleString('en-US')} people`;
  const from = state ? ` from ${STATES[state]}` : '';
  const of = `the ${ordinal(congress)} Congress`;
  const past = congress !== currentCongress();
  if (status === 'former') return `${who} who served${from} in ${of} and ${one ? 'has' : 'have'} since left.`;
  if (status === 'all') {
    const served = past ? 'served' : `${one ? 'has' : 'have'} served`;
    return `${who} who ${served}${from} in ${of}, including those who left early.`;
  }
  if (past) return `${who}${state ? `${from} in` : ' from'} ${of} who ${one ? 'is' : 'are'} still serving.`;
  return `${who} serving${from} in ${of}.`;
}

/** "Showing 1 to 50 of 537 members"; '' when the page has no one. */
export function membersCount(offset: number, size: number, total: number): string {
  if (offset >= total) return '';
  const last = Math.min(offset + size, total);
  const range = offset + 1 === last ? `${last.toLocaleString('en-US')}` : `${(offset + 1).toLocaleString('en-US')} to ${last.toLocaleString('en-US')}`;
  return `Showing ${range} of ${total.toLocaleString('en-US')} ${total === 1 ? 'member' : 'members'}`;
}
