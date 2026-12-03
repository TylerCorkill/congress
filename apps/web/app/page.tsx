import { BillsView } from '@/components/views/BillsView';
import { CURRENT_CONGRESS, PAGE_SIZE } from '@/lib/format';
import { num, str, type SearchParams } from '@/lib/params';

const day = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) ? v : '');
const LIMITS = [20, 50, 100];

export default async function BillsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const limit = num(sp, 'limit', PAGE_SIZE);
  const props = {
    congress: num(sp, 'congress', CURRENT_CONGRESS),
    type: str(sp, 'type').toLowerCase(),
    sort: str(sp, 'sort'),
    offset: num(sp, 'offset'),
    from: day(str(sp, 'from')),
    to: day(str(sp, 'to')),
    limit: LIMITS.includes(limit) ? limit : PAGE_SIZE,
  };
  // No key: the phone filter dialog stays open while each change reloads the list behind it.
  return <BillsView {...props} />;
}
