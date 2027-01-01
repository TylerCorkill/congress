import { redirect } from 'next/navigation';
import { SearchView } from '@/components/views/SearchView';
import { currentCongress } from '@congress/core/format';
import type { SearchParams } from '@congress/core/params';
import { parseSearchParams } from '@congress/core/routeParams';
import { directHref, parseQuery } from '@congress/core/search';

// /search?q=&congress=: "go to a record", and bill titles (&show=titles&offset= lists them all).
export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { q, congress, show, offset } = parseSearchParams(await searchParams);
  // One record with its Congress is redirected here: a replace made by the view while the
  // shell is still hydrating leaves it drawn for another address (React error 418).
  const direct = directHref(parseQuery(q, { congress, current: currentCongress(), year: new Date().getFullYear() }));
  if (direct) redirect(direct);
  return <SearchView key={q} q={q} congress={congress} show={show} offset={offset} />;
}
