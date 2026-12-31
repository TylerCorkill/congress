import type {
  GetHouseVoteByCongressSessionAndVoteNumberApiResponse,
  GetHouseVoteMemberVotesApiResponse,
  GetHouseVotesByCongressAndSessionApiResponse,
  HouseVoteMembers,
} from '@congress/api/generated';
import type { HouseVoteDetail, HouseVoteListItem } from '@congress/api/types';

// House roll call fixtures: the list, one vote's detail (party totals) and its member votes.

export const houseVoteListItem = (over: Partial<HouseVoteListItem> = {}): HouseVoteListItem => ({
  congress: 119,
  sessionNumber: 1,
  rollCallNumber: 190,
  identifier: 1191190,
  startDate: '2025-07-03T12:00:00-04:00',
  updateDate: '2025-07-03T13:00:00-04:00',
  result: 'Passed',
  voteType: 'Yea-and-Nay',
  legislationType: 'HR',
  legislationNumber: '1',
  legislationUrl: 'https://congress.gov/bill/119th-congress/house-bill/1',
  sourceDataURL: 'https://clerk.house.gov/evs/2025/roll190.xml',
  url: 'https://api.congress.gov/v3/house-vote/119/1/190',
  ...over,
});

/** A vote on an amendment, with no legislation link. */
export const houseVoteListItemAmendment = (over: Partial<HouseVoteListItem> = {}): HouseVoteListItem =>
  houseVoteListItem({
    rollCallNumber: 191,
    result: 'Failed',
    voteType: 'Recorded Vote',
    amendmentType: 'HAMDT',
    amendmentNumber: '12',
    amendmentAuthor: 'Rep. Smith',
    legislationType: undefined,
    legislationNumber: undefined,
    legislationUrl: undefined,
    ...over,
  });

export const houseVoteListItemSparse = (over: Partial<HouseVoteListItem> = {}): HouseVoteListItem => ({
  congress: 119,
  sessionNumber: 1,
  rollCallNumber: 1,
  ...over,
});

export const houseVotesEnvelope = (
  votes: HouseVoteListItem[] = [houseVoteListItem(), houseVoteListItemAmendment(), houseVoteListItemSparse()],
  over: Partial<GetHouseVotesByCongressAndSessionApiResponse> = {},
): GetHouseVotesByCongressAndSessionApiResponse => ({
  houseRollCallVotes: votes,
  pagination: { count: votes.length },
  request: { congress: '119', contentType: 'application/json', format: 'json', session: '1' },
  ...over,
});

export const houseVoteDetail = (over: Partial<HouseVoteDetail> = {}): HouseVoteDetail => ({
  ...houseVoteListItem(),
  voteQuestion: 'On Passage',
  votePartyTotal: [
    { party: { name: 'Republican', type: 'R' }, voteParty: 'R', yeaTotal: 216, nayTotal: 2, presentTotal: 0, notVotingTotal: 1 },
    { party: { name: 'Democratic', type: 'D' }, voteParty: 'D', yeaTotal: 2, nayTotal: 210, presentTotal: 0, notVotingTotal: 3 },
  ],
  ...over,
});

export const houseVoteDetailSparse = (over: Partial<HouseVoteDetail> = {}): HouseVoteDetail => ({
  ...houseVoteListItemSparse(),
  ...over,
});

export const houseVoteEnvelope = (vote: HouseVoteDetail = houseVoteDetail()): GetHouseVoteByCongressSessionAndVoteNumberApiResponse => ({
  houseRollCallVote: vote,
  request: { congress: '119', contentType: 'application/json', format: 'json', session: '1' },
});

/** Member votes in the shape `houseRollCall()` (@congress/core/votes) turns into a RollCall. */
export const houseVoteMembers = (over: Partial<HouseVoteMembers> = {}): HouseVoteMembers => ({
  ...houseVoteDetail(),
  results: [
    { bioguideID: 'A000375', firstName: 'Jodey', lastName: 'Arrington', voteCast: 'Aye', voteParty: 'R', voteState: 'TX' },
    { bioguideID: 'P000197', firstName: 'Nancy', lastName: 'Pelosi', voteCast: 'No', voteParty: 'D', voteState: 'CA' },
    { bioguideID: 'M000001', firstName: 'Pat', lastName: 'Present', voteCast: 'Present', voteParty: 'I', voteState: 'VT' },
    { bioguideID: 'N000001', firstName: 'Nora', lastName: 'Absent', voteCast: 'Not Voting', voteParty: 'D', voteState: 'NY' },
  ],
  ...over,
});

/** House vote 355 of 2026: the farm bill's passage (H.R. 11270), 376 to 43. */
export const houseVote355 = (over: Partial<HouseVoteDetail> = {}): HouseVoteDetail =>
  houseVoteDetail({
    sessionNumber: 2,
    rollCallNumber: 355,
    startDate: '2026-12-11T10:53:00-05:00',
    result: 'Passed',
    voteType: 'Yea-and-Nay',
    voteQuestion: 'On Passage',
    legislationType: 'HR',
    legislationNumber: '11270',
    votePartyTotal: [
      { party: { name: 'Republican', type: 'R' }, voteParty: 'R', yeaTotal: 168, nayTotal: 43, presentTotal: 0, notVotingTotal: 6 },
      { party: { name: 'Democratic', type: 'D' }, voteParty: 'D', yeaTotal: 207, nayTotal: 0, presentTotal: 0, notVotingTotal: 6 },
      { party: { name: 'Independent', type: 'I' }, voteParty: 'I', yeaTotal: 1, nayTotal: 0, presentTotal: 0, notVotingTotal: 0 },
    ],
    ...over,
  });

/** The election of the Speaker: members vote a candidate's name. */
export const houseVoteMembersSpeaker = (over: Partial<HouseVoteMembers> = {}): HouseVoteMembers =>
  houseVoteMembers({
    voteQuestion: 'Election of the Speaker',
    result: 'Johnson (LA)',
    results: [
      { bioguideID: 'A000375', firstName: 'Jodey', lastName: 'Arrington', voteCast: 'Johnson (LA)', voteParty: 'R', voteState: 'TX' },
      { bioguideID: 'P000197', firstName: 'Nancy', lastName: 'Pelosi', voteCast: 'Jeffries', voteParty: 'D', voteState: 'CA' },
      { bioguideID: 'M000001', firstName: 'Pat', lastName: 'Present', voteCast: 'Present', voteParty: 'I', voteState: 'VT' },
      { bioguideID: 'N000001', firstName: 'Nora', lastName: 'Absent', voteCast: 'Not Voting', voteParty: 'D', voteState: 'NY' },
    ],
    ...over,
  });

/** No result rows and none of the optional fields. */
export const houseVoteMembersSparse = (over: Partial<HouseVoteMembers> = {}): HouseVoteMembers => ({
  ...houseVoteDetailSparse(),
  ...over,
});

export const houseVoteMembersEnvelope = (members: HouseVoteMembers = houseVoteMembers()): GetHouseVoteMemberVotesApiResponse => ({
  houseRollCallVoteMemberVotes: members,
  request: { congress: '119', contentType: 'application/json', format: 'json', session: '1' },
});
