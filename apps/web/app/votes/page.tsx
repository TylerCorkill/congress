import { VotesView } from '@/components/views/VotesView';
import type { SearchParams } from '@congress/core/params';
import { parseVotesParams } from '@congress/core/routeParams';

// /votes?chamber=house|senate&congress=&session=&result=&sort=&offset=
export default async function VotesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // Paging keeps the view (and the tallies it has loaded); everything else remounts it.
  const { key, ...props } = parseVotesParams(await searchParams);
  return <VotesView key={key} {...props} />;
}
