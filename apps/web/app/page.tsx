import { BillsView } from '@/components/views/BillsView';
import type { SearchParams } from '@congress/core/params';
import { parseBillsParams } from '@congress/core/routeParams';

export default async function BillsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  // No key: the phone filter dialog stays open while each change reloads the list behind it.
  return <BillsView {...parseBillsParams(await searchParams)} />;
}
