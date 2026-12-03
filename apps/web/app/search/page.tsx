import { SearchView } from '@/components/views/SearchView';
import type { SearchParams } from '@congress/core/params';
import { parseSearchParams } from '@congress/core/routeParams';

// /search?q=: "go to a record" (the API has no full-text search).
export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { q } = parseSearchParams(await searchParams);
  return <SearchView key={q} q={q} />;
}
