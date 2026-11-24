// Record types picked out of the generated response envelopes. Indexed access keeps
// these in step with store/congressApi.generated.ts after every `npm run codegen`.
import type * as G from '@/store/congressApi.generated';

type Item<T> = T extends readonly (infer U)[] ? U : never;
type Field<T, K extends keyof NonNullable<T>> = NonNullable<NonNullable<T>[K]>;

export type BillListItem = Item<Field<G.GetBillsByCongressApiResponse, 'bills'>>;
export type BillDetail = Field<G.GetBillApiResponse, 'bill'>;
export type BillAction = Item<Field<G.GetBillActionsApiResponse, 'actions'>>;
export type BillCosponsor = Item<Field<G.GetBillCosponsorsApiResponse, 'cosponsors'>>;
export type BillAmendment = Item<Field<G.GetBillAmendmentsApiResponse, 'amendments'>>;
export type BillSummary = Item<Field<G.GetBillSummariesApiResponse, 'summaries'>>;
export type LatestAction = NonNullable<BillListItem['latestAction']>;

export type MemberListItem = Item<Field<G.GetMembersByStateCodeApiResponse, 'members'>>;
export type MemberDetail = Field<G.GetMemberByBioguideIdApiResponse, 'member'>;
export type SponsoredItem = Item<Field<G.GetMemberSponsoredLegislationApiResponse, 'sponsoredLegislation'>>;

export type HouseVoteListItem = Item<Field<G.GetHouseVotesByCongressApiResponse, 'houseRollCallVotes'>>;
export type HouseVoteDetail = Field<G.GetHouseVoteByCongressSessionAndVoteNumberApiResponse, 'houseRollCallVote'>;
export type HouseVoteMemberVotes = Field<G.GetHouseVoteMemberVotesApiResponse, 'houseRollCallVoteMemberVotes'>;

export type Pagination = { count?: number; next?: string; prev?: string };
