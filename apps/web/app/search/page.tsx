import { SearchView } from '@/components/views/SearchView';
import { str, type SearchParams } from '@congress/core/params';

// /search?q=: "go to a record" (the API has no full-text search).
export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const q = str(await searchParams, 'q').slice(0, 300);
  return <SearchView key={q} q={q} />;
}
