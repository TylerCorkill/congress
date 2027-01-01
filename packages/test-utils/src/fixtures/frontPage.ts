import type { HouseVoteDetail } from '@congress/api/types';
import type { StubRoutes } from '../fetchStub';
import { billDetail, billEnvelope, billsEnvelope, decemberWeekLaws, decemberWeekVotedBills } from './bills';
import { decemberWeekHouseVotes, houseVoteEnvelope, houseVotesEnvelope } from './houseVotes';
import { decemberWeekSenateVotes } from './senate';

/** The list record of a detail: congress.gov's House list has no question or counts. */
const listed = (vote: HouseVoteDetail) => ({ ...vote, voteQuestion: undefined, votePartyTotal: undefined });

/**
 * What the Bills front page asks for in the week of December 11, 2026, as stub routes
 * (`stubFetch(decemberWeekRoutes())`, with the date held on December 12).
 */
export function decemberWeekRoutes(): StubRoutes {
  const routes: StubRoutes = {
    '/api/cg/law/119': { body: billsEnvelope(decemberWeekLaws) },
    '/api/cg/house-vote/119/2': { body: houseVotesEnvelope(decemberWeekHouseVotes.map(listed)) },
    '/api/votes/senate/119/2': { body: { chamber: 'Senate', congress: 119, session: 2, source: '', votes: decemberWeekSenateVotes } },
  };
  for (const v of decemberWeekHouseVotes) routes[`/api/cg/house-vote/119/2/${v.rollCallNumber}`] = { body: houseVoteEnvelope(v) };
  for (const { type, number, title } of [...decemberWeekVotedBills, ...decemberWeekLaws])
    routes[`/api/cg/bill/119/${type!.toLowerCase()}/${number}`] = { body: billEnvelope(billDetail({ type, number, title })) };
  return routes;
}
