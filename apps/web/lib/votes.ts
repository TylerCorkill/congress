import type { HouseVoteMembers } from '@congress/api/generated';

// One roll call in the shape the vote breakdown renders, from either chamber:
// House roll calls come from the generated congress.gov house-vote endpoints
// (see houseRollCall below); Senate ones from app/api/vote/senate (senate.gov XML).

export type VoteCast = 'Yes' | 'No' | 'Present' | 'Not Voting';

export type VoteMember = {
  name: string;
  party: string;
  state: string;
  vote: VoteCast;
  bioguideId?: string;
  lisId?: string;
};

export type RollCall = {
  chamber: 'House' | 'Senate';
  congress: number;
  session: number;
  roll: number;
  question: string;
  description: string;
  result: string;
  date: string;
  source: string;
  // Senate only (internal/server/senate.go): the measure ("H.R. 3684"), its title, and
  // the majority required ("1/2", "3/5").
  document?: string;
  documentTitle?: string;
  majority?: string;
  members: VoteMember[];
};

// Every Senate roll call in one session, from senate.gov's vote menu.
export type SenateVoteListItem = {
  roll: number;
  date: string;
  issue: string;
  question: string;
  result: string;
  title: string;
  yeas: number;
  nays: number;
};
export type SenateVoteList = {
  chamber: 'Senate';
  congress: number;
  session: number;
  source: string;
  votes: SenateVoteListItem[];
};

// A House roll call from the generated congress.gov endpoint
// (getHouseVoteMemberVotes), in the shared shape.
export function houseRollCall(v: HouseVoteMembers): RollCall {
  return {
    chamber: 'House',
    congress: v.congress ?? 0,
    session: v.sessionNumber ?? 0,
    roll: v.rollCallNumber ?? 0,
    question: v.voteQuestion || '',
    description: v.voteType || '',
    result: v.result || '',
    date: v.startDate || '',
    source: v.sourceDataURL || '',
    members: (v.results || []).map((r) => ({
      bioguideId: r.bioguideID,
      name: [r.firstName, r.lastName].filter(Boolean).join(' '),
      party: r.voteParty || '',
      state: r.voteState || '',
      vote: normalizeVote(r.voteCast),
    })),
  };
}

// Normalize vote strings across chambers: Yea/Aye -> Yes, Nay/No -> No.
export function normalizeVote(v: string | undefined): VoteCast {
  if (/^(yea|aye)$/i.test(v || '')) return 'Yes';
  if (/^(nay|no)$/i.test(v || '')) return 'No';
  if (/present/i.test(v || '')) return 'Present';
  return 'Not Voting';
}

// ---------- the Votes list (/votes) ----------

// One row of the combined roll-call list, from either chamber. House rows start from the
// house-vote list (no question or tally) and fill in from each vote's detail; Senate rows
// come whole from the senate.gov vote menu.
export type VoteRow = {
  chamber: 'House' | 'Senate';
  congress: number;
  session: number;
  roll: number;
  /** YYYY-MM-DD (House: the Eastern-time date of startDate). */
  date: string;
  question: string;
  /** The measure as cited: "H.R. 3684", "PN 123-4"; empty when none. */
  issue: string;
  /** House: [type, number] of the measure, for legHref. */
  leg?: [string, string];
  /** Senate: the measure's title from the vote menu. */
  title: string;
  /** House vote type ("Yea-and-Nay") when the question isn't known yet. */
  kind?: string;
  result: string;
  yes?: number;
  no?: number;
};

export const voteKey = (r: { chamber: string; session: number; roll: number }) => `${r.chamber[0]}${r.session}-${r.roll}`;

// Passed or failed, from the result text of either chamber ("Agreed to", "Cloture Motion
// Rejected", "Not Agreed to", "Nomination Confirmed"). Failure words are checked first.
export function voteOutcome(result: string | undefined): 'passed' | 'failed' | 'other' {
  const r = result || '';
  // "Veto Sustained" means the override failed.
  if (/fail|reject|not agreed|not sustained|veto sustained|defeated|not guilty|not well taken|not invoked/i.test(r)) return 'failed';
  if (/pass|agreed|confirm|adopt|sustain|guilty|well taken|invoked|ratif|overrid/i.test(r)) return 'passed';
  return 'other';
}

export function senateVoteRow(congress: number, session: number, v: SenateVoteListItem): VoteRow {
  return {
    chamber: 'Senate',
    congress,
    session,
    roll: v.roll,
    date: v.date,
    question: v.question,
    issue: v.issue,
    title: v.title,
    result: v.result,
    yes: v.yeas,
    no: v.nays,
  };
}

type HouseVoteLike = {
  congress?: number;
  sessionNumber?: number;
  rollCallNumber?: number;
  startDate?: string;
  result?: string;
  voteType?: string;
  legislationType?: string;
  legislationNumber?: string;
};
type HousePartyTotal = { yeaTotal?: number; nayTotal?: number; presentTotal?: number; notVotingTotal?: number; voteParty?: string; party?: { name?: string; type?: string } };

// A House roll call from the list, filled in with its detail record when loaded.
export function houseVoteRow(v: HouseVoteLike, detail?: (HouseVoteLike & { voteQuestion?: string; votePartyTotal?: HousePartyTotal[] }) | null): VoteRow {
  const d = detail || undefined;
  const totals = d?.votePartyTotal;
  const sum = (k: 'yeaTotal' | 'nayTotal') => (totals || []).reduce((n, p) => n + (p[k] || 0), 0);
  const type = v.legislationType || '';
  return {
    chamber: 'House',
    congress: v.congress ?? 0,
    session: v.sessionNumber ?? 0,
    roll: v.rollCallNumber ?? 0,
    date: String(v.startDate || '').slice(0, 10),
    question: d?.voteQuestion || '',
    issue: type ? `${type} ${v.legislationNumber ?? ''}`.trim() : '',
    leg: type ? [type, String(v.legislationNumber ?? '')] : undefined,
    title: '',
    kind: v.voteType,
    result: d?.result || v.result || '',
    yes: totals?.length ? sum('yeaTotal') : undefined,
    no: totals?.length ? sum('nayTotal') : undefined,
  };
}

// Yea share of each party's Yes/No votes, from House party totals (null: no D or R votes).
export function houseShares(totals: HousePartyTotal[] | undefined) {
  const find = (t: string) => (totals || []).find((p) => (p.party?.type || p.voteParty) === t);
  const share = (p?: HousePartyTotal) => {
    const n = (p?.yeaTotal || 0) + (p?.nayTotal || 0);
    return p && n ? (p.yeaTotal || 0) / n : null;
  };
  const D = find('D');
  const R = find('R');
  return { D, R, d: share(D), r: share(R) };
}
