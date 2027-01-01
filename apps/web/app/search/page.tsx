import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SearchView } from '@/components/views/SearchView';
import { currentCongress } from '@congress/core/format';
import type { SearchParams } from '@congress/core/params';
import { parseSearchParams } from '@congress/core/routeParams';
import { directHref, parseQuery } from '@congress/core/search';
import { searchName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ searchParams }: { searchParams: Promise<SearchParams> }): Promise<Metadata> {
  return titled(parseSearchParams(await searchParams), searchName);
}

// /search?q=&congress=: "go to a record", and bill titles (&show=titles&offset= lists them all).
export default async function SearchPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { q, congress, show, offset } = parseSearchParams(await searchParams);
  // One record with its Congress is redirected here: a replace made by the view while the
  // shell is still hydrating leaves it drawn for another address (React error 418).
  const direct = directHref(parseQuery(q, { congress, current: currentCongress(), year: new Date().getFullYear() }));
  if (direct) redirect(direct);
  return <SearchView key={q} q={q} congress={congress} show={show} offset={offset} />;
}
