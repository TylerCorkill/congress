import type { Metadata } from 'next';
import { BillsView } from '@/components/views/BillsView';
import type { SearchParams } from '@congress/core/params';
import { parseBillsParams } from '@congress/core/routeParams';
import { BILLS_NAME, pageTitle } from '@congress/core/pageTitles';

export const metadata: Metadata = { title: pageTitle(BILLS_NAME) };

export default async function BillsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // No key: the phone filter dialog stays open while each change reloads the list behind it.
  return <BillsView {...parseBillsParams(await searchParams)} />;
}
