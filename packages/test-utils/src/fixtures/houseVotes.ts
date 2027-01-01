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

// The real week of December 7, 2026 (House votes 340 to 355 of the 2nd session), from
// clerk.house.gov, in the shape of the API's vote records. As it stood on December 12.
const PARTY = { D: 'Democratic', R: 'Republican', I: 'Independent' } as const;
const houseParty = (type: keyof typeof PARTY, yea: number, nay: number, present: number, notVoting: number) => ({
  party: { name: PARTY[type], type },
  voteParty: type,
  yeaTotal: yea,
  nayTotal: nay,
  presentTotal: present,
  notVotingTotal: notVoting,
});
const weekVote = (roll: number, over: Partial<HouseVoteDetail>): HouseVoteDetail => ({
  congress: 119,
  sessionNumber: 2,
  rollCallNumber: roll,
  sourceDataURL: `https://clerk.house.gov/evs/2026/roll${roll}.xml`,
  ...over,
});
export const decemberWeekHouseVotes: HouseVoteDetail[] = [
  weekVote(340, {
    startDate: '2026-12-08T18:58:00-05:00',
    legislationType: 'S',
    legislationNumber: '3897',
    voteQuestion: 'On Motion to Suspend the Rules and Pass',
    result: 'Passed',
    voteType: '2/3 Yea-And-Nay',
    votePartyTotal: [
      houseParty('R', 192, 8, 0, 18),
      houseParty('D', 199, 0, 0, 14),
      houseParty('I', 1, 0, 0, 0),
    ],
  }),
  weekVote(341, {
    startDate: '2026-12-08T19:09:00-05:00',
    legislationType: 'S',
    legislationNumber: '4395',
    voteQuestion: 'On Motion to Suspend the Rules and Pass',
    result: 'Passed',
    voteType: '2/3 Yea-And-Nay',
    votePartyTotal: [
      houseParty('R', 178, 23, 0, 17),
      houseParty('D', 200, 0, 0, 13),
      houseParty('I', 1, 0, 0, 0),
    ],
  }),
  weekVote(342, {
    startDate: '2026-12-09T13:28:00-05:00',
    legislationType: 'S',
    legislationNumber: '675',
    voteQuestion: 'On Motion to Suspend the Rules and Pass',
    result: 'Passed',
    voteType: '2/3 Yea-And-Nay',
    votePartyTotal: [
      houseParty('R', 181, 31, 0, 6),
      houseParty('D', 208, 0, 0, 5),
      houseParty('I', 1, 0, 0, 0),
    ],
  }),
  weekVote(343, {
    startDate: '2026-12-09T13:37:00-05:00',
    legislationType: 'HRES',
    legislationNumber: '1689',
    voteQuestion: 'On Motion to Suspend the Rules and Agree',
    result: 'Passed',
    voteType: '2/3 Yea-And-Nay',
    votePartyTotal: [
      houseParty('R', 183, 24, 0, 11),
      houseParty('D', 160, 50, 0, 3),
      houseParty('I', 1, 0, 0, 0),
    ],
  }),
  weekVote(344, {
    startDate: '2026-12-09T17:35:00-05:00',
    legislationType: 'HRES',
    legislationNumber: '1690',
    voteQuestion: 'On Motion to Table',
    result: 'Passed',
    voteType: 'Yea-and-Nay',
    votePartyTotal: [
      houseParty('R', 213, 0, 1, 4),
      houseParty('D', 18, 149, 43, 3),
      houseParty('I', 1, 0, 0, 0),
    ],
  }),
  weekVote(345, {
    startDate: '2026-12-09T17:42:00-05:00',
    legislationType: 'HR',
    legislationNumber: '11236',
    voteQuestion: 'On Motion to Suspend the Rules and Pass',
    result: 'Failed',
    voteType: '2/3 Yea-And-Nay',
    votePartyTotal: [
      houseParty('R', 155, 54, 1, 7),
      houseParty('D', 86, 123, 0, 4),
      houseParty('I', 1, 0, 0, 0),
    ],
  }),
  weekVote(346, {
    startDate: '2026-12-09T17:49:00-05:00',
    legislationType: 'HR',
    legislationNumber: '11235',
    voteQuestion: 'On Motion to Suspend the Rules and Pass',
    result: 'Passed',
    voteType: '2/3 Yea-And-Nay',
    votePartyTotal: [
      houseParty('R', 212, 1, 0, 5),
      houseParty('D', 83, 125, 0, 5),
      houseParty('I', 1, 0, 0, 0),
    ],
  }),
  weekVote(347, {
    startDate: '2026-12-10T11:35:00-05:00',
    legislationType: undefined,
    legislationNumber: undefined,
    voteQuestion: 'On Motion to Adjourn',
    result: 'Failed',
    voteType: 'Yea-and-Nay',
    votePartyTotal: [
      houseParty('R', 12, 149, 0, 57),
      houseParty('D', 0, 193, 0, 20),
      houseParty('I', 0, 1, 0, 0),
    ],
  }),
  weekVote(348, {
    startDate: '2026-12-10T13:22:00-05:00',
    legislationType: 'HRES',
    legislationNumber: '1692',
    voteQuestion: 'On Ordering the Previous Question',
    result: 'Passed',
    voteType: 'Yea-and-Nay',
    votePartyTotal: [
      houseParty('R', 209, 3, 0, 6),
      houseParty('D', 2, 208, 0, 3),
      houseParty('I', 1, 0, 0, 0),
    ],
  }),
  weekVote(349, {
    startDate: '2026-12-10T15:00:00-05:00',
    legislationType: 'HRES',
    legislationNumber: '1692',
    voteQuestion: 'On Agreeing to the Resolution',
    result: 'Failed',
    voteType: 'Recorded Vote',
    votePartyTotal: [
      houseParty('R', 202, 12, 0, 4),
      houseParty('D', 2, 208, 0, 3),
      houseParty('I', 1, 0, 0, 0),
    ],
  }),
  weekVote(350, {
    startDate: '2026-12-10T15:24:00-05:00',
    legislationType: 'HRES',
    legislationNumber: '1691',
    voteQuestion: 'On Ordering the Previous Question',
    result: 'Passed',
    voteType: 'Yea-and-Nay',
    votePartyTotal: [
      houseParty('R', 211, 1, 0, 6),
      houseParty('D', 0, 209, 0, 4),
      houseParty('I', 1, 0, 0, 0),
    ],
  }),
  weekVote(351, {
    startDate: '2026-12-10T15:32:00-05:00',
    legislationType: 'HRES',
    legislationNumber: '1691',
    voteQuestion: 'On Agreeing to the Resolution',
    result: 'Failed',
    voteType: 'Recorded Vote',
    votePartyTotal: [
      houseParty('R', 196, 14, 0, 8),
      houseParty('D', 0, 210, 0, 3),
      houseParty('I', 1, 0, 0, 0),
    ],
  }),
  weekVote(352, {
    startDate: '2026-12-10T15:40:00-05:00',
    legislationType: 'HRES',
    legislationNumber: '1693',
    voteQuestion: 'On Ordering the Previous Question',
    result: 'Passed',
    voteType: 'Yea-and-Nay',
    votePartyTotal: [
      houseParty('R', 201, 8, 0, 9),
      houseParty('D', 207, 0, 0, 6),
      houseParty('I', 1, 0, 0, 0),
    ],
  }),
  weekVote(353, {
    startDate: '2026-12-10T15:55:00-05:00',
    legislationType: 'HRES',
    legislationNumber: '1693',
    voteQuestion: 'On Agreeing to the Resolution',
    result: 'Passed',
    voteType: 'Recorded Vote',
    votePartyTotal: [
      houseParty('R', 195, 17, 0, 6),
      houseParty('D', 208, 0, 0, 5),
      houseParty('I', 1, 0, 0, 0),
    ],
  }),
  weekVote(354, {
    startDate: '2026-12-10T17:38:00-05:00',
    legislationType: 'HCONRES',
    legislationNumber: '126',
    voteQuestion: 'On Agreeing to the Resolution',
    result: 'Passed',
    voteType: 'Yea-and-Nay',
    votePartyTotal: [
      houseParty('R', 4, 207, 0, 7),
      houseParty('D', 209, 0, 0, 4),
      houseParty('I', 0, 1, 0, 0),
    ],
  }),
  weekVote(355, {
    startDate: '2026-12-11T10:53:00-05:00',
    legislationType: 'HR',
    legislationNumber: '11270',
    voteQuestion: 'On Passage',
    result: 'Passed',
    voteType: 'Yea-and-Nay',
    votePartyTotal: [
      houseParty('R', 168, 43, 0, 6),
      houseParty('D', 207, 0, 0, 6),
      houseParty('I', 1, 0, 0, 0),
    ],
  }),
];
