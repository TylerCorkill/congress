import { VotesView } from '@/components/views/VotesView';
import type { SearchParams } from '@congress/core/params';
import { parseVotesParams } from '@congress/core/routeParams';

// /votes?chamber=house|senate&congress=&session=&result=&sort=&offset=
export default async function VotesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // Not keyed by the filters: the view stays, so a change keeps scroll, focus and the
  // tallies already loaded.
  const { chamber, congress, session, result, sort, offset } = parseVotesParams(await searchParams);
  return <VotesView chamber={chamber} congress={congress} session={session} result={result} sort={sort} offset={offset} />;
}
