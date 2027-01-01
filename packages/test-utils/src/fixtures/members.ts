import type {
  GetMemberByBioguideIdApiResponse,
  GetMemberSponsoredLegislationApiResponse,
  GetMembersByCongressNumberApiResponse,
} from '@congress/api/generated';
import type { MemberDetail, MemberListItem, SponsoredItem } from '@congress/api/types';

// Member fixtures: list items, detail and sponsored legislation, full and sparse.

export const memberListItem = (over: Partial<MemberListItem> = {}): MemberListItem => ({
  bioguideId: 'W000779',
  name: 'Wyden, Ron',
  partyName: 'Democratic',
  state: 'Oregon',
  terms: { item: [{ chamber: 'Senate', startYear: 1996 }] },
  depiction: { attribution: 'Congressional Pictorial Directory', imageUrl: 'https://www.congress.gov/img/member/w000779.jpg' },
  updateDate: '2025-01-05T00:00:00Z',
  url: 'https://api.congress.gov/v3/member/W000779?format=json',
  ...over,
});

/** A House member (district, no depiction, ended term). */
export const memberListItemHouse = (over: Partial<MemberListItem> = {}): MemberListItem =>
  memberListItem({
    bioguideId: 'A000375',
    name: 'Arrington, Jodey C.',
    partyName: 'Republican',
    state: 'Texas',
    district: 19,
    terms: { item: [{ chamber: 'House of Representatives', startYear: 2017, endYear: 2025 }] },
    depiction: undefined,
    url: 'https://api.congress.gov/v3/member/A000375?format=json',
    ...over,
  });

export const memberListItemSparse = (over: Partial<MemberListItem> = {}): MemberListItem => ({
  bioguideId: 'X000001',
  name: 'Doe, Jane',
  state: 'Ohio',
  url: 'https://api.congress.gov/v3/member/X000001?format=json',
  ...over,
});

export const membersEnvelope = (
  members: MemberListItem[] = [memberListItem(), memberListItemHouse(), memberListItemSparse()],
  over: Partial<GetMembersByCongressNumberApiResponse> = {},
): GetMembersByCongressNumberApiResponse => ({
  members,
  pagination: { count: members.length },
  request: { contentType: 'application/json', format: 'json' },
  ...over,
});

export const memberDetail = (over: Partial<MemberDetail> = {}): MemberDetail => ({
  bioguideId: 'W000779',
  firstName: 'Ron',
  lastName: 'Wyden',
  directOrderName: 'Ron Wyden',
  invertedOrderName: 'Wyden, Ron',
  honorificName: 'Senator',
  birthYear: '1949',
  currentMember: true,
  state: 'Oregon',
  depiction: { attribution: 'Congressional Pictorial Directory', imageUrl: 'https://www.congress.gov/img/member/w000779.jpg' },
  officialWebsiteUrl: 'https://www.wyden.senate.gov',
  addressInformation: { city: 'Washington', district: 'DC', officeAddress: '221 Dirksen Senate Office Building', phoneNumber: '(202) 224-5244', zipCode: 20510 },
  partyHistory: [{ partyAbbreviation: 'D', partyName: 'Democratic', startYear: 1981 }],
  leadership: [{ congress: 118, type: 'Chair', current: true }],
  previousNames: [{ directOrderName: 'Ronald Lee Wyden', endDate: '1996', firstName: 'Ronald', invertedOrderName: 'Wyden, Ronald Lee', lastName: 'Wyden', startDate: '1981' }],
  sponsoredLegislation: { count: 1200, url: 'https://api.congress.gov/v3/member/W000779/sponsored-legislation?format=json' },
  cosponsoredLegislation: { count: 3400, url: 'https://api.congress.gov/v3/member/W000779/cosponsored-legislation?format=json' },
  terms: [
    { chamber: 'House of Representatives', congress: 97, startYear: 1981, endYear: 1996, memberType: 'Representative', stateCode: 'OR', stateName: 'Oregon', district: 3 },
    { chamber: 'Senate', congress: 119, startYear: 2025, memberType: 'Senator', stateCode: 'OR', stateName: 'Oregon' },
  ],
  updateDate: '2025-01-05T00:00:00Z',
  ...over,
});

/** A member with no optional fields: no depiction, terms, party history or sponsored count. */
export const memberDetailSparse = (over: Partial<MemberDetail> = {}): MemberDetail => ({
  bioguideId: 'X000001',
  firstName: 'Jane',
  lastName: 'Doe',
  directOrderName: 'Jane Doe',
  invertedOrderName: 'Doe, Jane',
  currentMember: false,
  state: 'Ohio',
  updateDate: '2020-01-05T00:00:00Z',
  ...over,
});

export const memberEnvelope = (member: MemberDetail = memberDetail()): GetMemberByBioguideIdApiResponse => ({
  member,
  request: { bioguideId: member.bioguideId ?? 'W000779', contentType: 'application/json', format: 'json' },
});

export const sponsoredItem = (over: Partial<SponsoredItem> = {}): SponsoredItem => ({
  congress: 119,
  type: 'S',
  number: '100',
  title: 'A bill sponsored by the member',
  introducedDate: '2025-01-15',
  policyArea: { name: 'Taxation' },
  latestAction: { actionDate: '2025-02-01', text: 'Read twice and referred to the Committee on Finance.' },
  url: 'https://api.congress.gov/v3/bill/119/s/100?format=json',
  ...over,
});

export const sponsoredItemSparse = (over: Partial<SponsoredItem> = {}): SponsoredItem => ({
  congress: 119,
  type: 'SRES',
  number: '5',
  title: 'A resolution',
  url: 'https://api.congress.gov/v3/bill/119/sres/5?format=json',
  ...over,
});

export const sponsoredEnvelope = (
  items: SponsoredItem[] = [sponsoredItem(), sponsoredItemSparse()],
  over: Partial<GetMemberSponsoredLegislationApiResponse> = {},
): GetMemberSponsoredLegislationApiResponse => ({
  sponsoredLegislation: items,
  pagination: { count: items.length },
  request: { bioguideId: 'W000779', contentType: 'application/json', format: 'json' },
  ...over,
});

type Term = NonNullable<MemberDetail['terms']>[number];

/** One two-year term from `start`; a House one unless said otherwise. */
export const memberTerm = (start: number, over: Partial<Term> & { district?: number } = {}): Term => ({
  chamber: 'House of Representatives',
  congress: (start - 1787) / 2,
  startYear: start,
  endYear: start + 2,
  ...over,
});

/** A current Texas Republican in the House since 2017, redistricted in 2023. */
export const memberDetailRedistricted = (over: Partial<MemberDetail> = {}): MemberDetail =>
  memberDetail({
    bioguideId: 'A000375',
    state: 'Texas',
    birthYear: '1972',
    partyHistory: [{ partyName: 'Republican', partyAbbreviation: 'R', startYear: 2017 }],
    leadership: undefined,
    terms: [
      memberTerm(2017, { district: 19 }),
      memberTerm(2019, { district: 19 }),
      memberTerm(2021, { district: 19 }),
      memberTerm(2023, { district: 13 }),
      memberTerm(2025, { district: 13, endYear: undefined }),
    ],
    ...over,
  });

/** Bills spread over policy areas (null: none assigned yet), newest number first. */
export const sponsoredCareer = (spread: [area: string | null, count: number][], congress = 119, from = 0): SponsoredItem[] =>
  spread
    .flatMap(([area, count]) => Array.from({ length: count }, () => area))
    .map((area, i) =>
      sponsoredItem({
        congress,
        number: String(from + i + 1),
        title: `${area ?? 'Unassigned'} bill ${from + i + 1}`,
        policyArea: area ? { name: area } : undefined,
        url: `https://api.congress.gov/v3/bill/${congress}/s/${from + i + 1}?format=json`,
      }),
    );

/** Fourteen subjects (two past the twelve a page shows first) and three bills with none. */
export const FOURTEEN_SUBJECTS: [string | null, number][] = [...Array.from({ length: 14 }, (_, i): [string, number] => [`Subject ${String.fromCharCode(65 + i)}`, 15 - i]), [null, 3]];
