import { BillsView } from '@/components/views/BillsView';
import { CURRENT_CONGRESS } from '@/lib/format';
import { num, str, type SearchParams } from '@/lib/params';

export default async function BillsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  return <BillsView congress={num(sp, 'congress', CURRENT_CONGRESS)} type={str(sp, 'type')} sort={str(sp, 'sort')} offset={num(sp, 'offset')} />;
}
