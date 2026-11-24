import type { HouseVoteMembers } from '@/store/congressApi.generated';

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
