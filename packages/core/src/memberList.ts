// The "How each member voted" list of a roll call: what it searches, filters, groups and says.
// The web and the native app draw it; both take everything but the drawing from here.

import { PARTY_NAME, partyKey, STATES } from './format';
import { byLastName, crossedSet, type VoteCast, type VoteMember } from './votes';
import { fold as foldText } from './text';

export type VoteChoice = 'all' | VoteCast | 'crossed';
export type MemberGrouping = 'none' | 'state' | 'party' | 'vote';

export const GROUPINGS: { id: MemberGrouping; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'state', label: 'State' },
  { id: 'party', label: 'Party' },
  { id: 'vote', label: 'Vote' },
];

/** How many rows show before "Show all", by layout. */
export const FIRST_ROWS = { desktop: 60, tablet: 40, phone: 20 } as const;

/** The columns the names read down, by layout. */
export const COLUMNS = { desktop: 3, tablet: 2, phone: 1 } as const;

/** The items cut into `count` columns that read down, earlier ones longer (20 in three: 7, 7, 6). */
export function splitColumns<T>(items: T[], count: number): T[][] {
  const size = Math.floor(items.length / count);
  const longer = items.length % count;
  return Array.from({ length: count }, (_, i) => {
    const start = i * size + Math.min(i, longer);
    return items.slice(start, start + size + (i < longer ? 1 : 0));
  });
}

const CASTS: VoteCast[] = ['Yes', 'No', 'Present', 'Not Voting'];
const WORD: Record<VoteCast, string> = { Yes: 'Yes', No: 'No', Present: 'Present', 'Not Voting': 'Not voting' };

/** A member's vote in words; in a vote for candidates, the name they gave. */
export const voteWord = (m: VoteMember) => m.cast || WORD[m.vote];

/** "(D-NC)", or "(D)" with no state. */
export const partyState = (m: Pick<VoteMember, 'party' | 'state'>) => `(${[partyKey(m.party), m.state].filter(Boolean).join('-')})`;

/** A vote for candidates (Speaker): names instead of yes and no, so there is no vote choice. */
export const isCandidateVote = (members: VoteMember[]) => members.some((m) => m.cast) && !members.some((m) => m.vote === 'Yes' || m.vote === 'No');

/** The vote choices with their totals over everyone: "All 431", "Yes, 376", ... */
export function voteChoices(members: VoteMember[]): [VoteChoice, string][] {
  const count = (v: VoteCast) => members.filter((m) => m.vote === v).length;
  const present = count('Present');
  return [
    ['all', `All ${members.length}`],
    ['Yes', `Yes, ${count('Yes')}`],
    ['No', `No, ${count('No')}`],
    ['Not Voting', `Not voting, ${count('Not Voting')}`],
    ...(present ? [['Present', `Present, ${present}`] as [VoteChoice, string]] : []),
    ['crossed', `Crossed party, ${crossedSet(members).size}`],
  ];
}

/**
 * The Clerk tells two of a surname apart by state, "Bean (FL)". Each row says the state beside
 * the name, so the name goes without it.
 */
const shortName = (m: VoteMember) => (m.state && m.name.endsWith(` (${m.state})`) ? m.name.slice(0, -(m.state.length + 3)) : m.name);

/** No accents or case, and a straight apostrophe: what name searches compare. */
export const fold = (s: string) => foldText(s).replace(/\u2019/g, "'").trim();

/**
 * "Name or state". Up to two letters match a state code exactly ("TX") or the start of a name;
 * anything longer matches inside a name or a state's name. Accents are ignored.
 */
export function matchesQuery(m: VoteMember, query: string): boolean {
  const q = fold(query);
  if (!q) return true;
  const name = fold(m.name);
  if (q.length > 2) return name.includes(q) || fold(STATES[m.state] || '').includes(q);
  return m.state.toLowerCase() === q || name.startsWith(q) || name.split(/[\s-]+/).some((word) => word.startsWith(q));
}

export type MemberGroup = {
  /** Unique among the groups; '' when ungrouped. */
  key: string;
  /** '' when ungrouped. */
  heading: string;
  /** Everyone who matches in this group, showing or not. */
  total: number;
  members: VoteMember[];
};

export type MemberListQuery = { query: string; vote: VoteChoice; group: MemberGrouping };

export type MemberList = {
  groups: MemberGroup[];
  matched: number;
  total: number;
  /** A search or a vote choice is applied. */
  narrowed: boolean;
};

const headingOf = (m: VoteMember, group: MemberGrouping) =>
  group === 'state' ? STATES[m.state] || m.state : group === 'party' ? PARTY_NAME[partyKey(m.party)] : group === 'vote' ? voteWord(m) : '';

// States alphabetical; parties larger first; Yes, No, (candidates, larger first), Present, Not voting.
function groupOrder(group: MemberGrouping): (a: MemberGroup, b: MemberGroup) => number {
  const byName = (a: MemberGroup, b: MemberGroup) => a.heading.localeCompare(b.heading);
  const bySize = (a: MemberGroup, b: MemberGroup) => b.total - a.total || byName(a, b);
  if (group === 'party') return bySize;
  if (group !== 'vote') return byName;
  // A candidate's place is between No and Present.
  const rank = ({ members: [m] }: MemberGroup) => (m.cast ? 1.5 : CASTS.indexOf(m.vote));
  return (a, b) => rank(a) - rank(b) || bySize(a, b);
}

/** The members who match, by last name, in their groups. */
export function memberList(members: VoteMember[], { query, vote, group }: MemberListQuery): MemberList {
  const crossed = vote === 'crossed' ? crossedSet(members) : null;
  const matched = members
    .filter((m) => (crossed ? crossed.has(m) : vote === 'all' || m.vote === vote) && matchesQuery(m, query))
    .sort(byLastName)
    .map((m) => ({ ...m, name: shortName(m) }));
  const groups = new Map<string, MemberGroup>();
  for (const m of matched) {
    const heading = headingOf(m, group);
    const g = groups.get(heading) || { key: heading, heading, total: 0, members: [] };
    g.total++;
    g.members.push(m);
    groups.set(heading, g);
  }
  return {
    groups: [...groups.values()].sort(groupOrder(group)),
    matched: matched.length,
    total: members.length,
    narrowed: vote !== 'all' || !!fold(query),
  };
}

/** The groups cut to the first `limit` rows across them; groups with none left are dropped. */
export function firstRows(groups: MemberGroup[], limit: number): MemberGroup[] {
  const out: MemberGroup[] = [];
  let left = limit;
  for (const g of groups) {
    if (left <= 0) break;
    out.push({ ...g, members: g.members.slice(0, left) });
    left -= g.members.length;
  }
  return out;
}

export const NO_MATCH = 'No members match. Try a last name or a state.';

/** The line under the controls. */
export function countLine(shown: number, { matched, total, narrowed }: Pick<MemberList, 'matched' | 'total' | 'narrowed'>): string {
  const members = (n: number) => (n === 1 ? 'member' : 'members');
  if (!matched) return NO_MATCH;
  if (!narrowed) return `Showing ${shown} of ${total} ${members(total)}`;
  if (shown < matched) return `Showing ${shown} of ${matched} ${members(matched)} who match`;
  return `${matched} ${members(matched)} ${matched === 1 ? 'matches' : 'match'}`;
}
