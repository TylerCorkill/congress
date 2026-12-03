import { BillsView } from '@/components/views/BillsView';
import { CURRENT_CONGRESS, isBillChamber, PAGE_SIZE, typeInChamber } from '@congress/core/format';
import { num, str, type SearchParams } from '@congress/core/params';

const day = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)) ? v : '');
const LIMITS = [20, 50, 100];

export default async function BillsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const limit = num(sp, 'limit', PAGE_SIZE);
  // No chamber (or an unknown one) is Both. With a chamber, the type is always one of its
  // own: a hand-edited ?chamber=house&type=sjres reads as House joint resolutions.
  const c = str(sp, 'chamber').toLowerCase();
  const chamber = isBillChamber(c) ? c : ('' as const);
  const type = str(sp, 'type').toLowerCase();
  const props = {
    congress: num(sp, 'congress', CURRENT_CONGRESS),
    chamber,
    type: chamber ? typeInChamber(type, chamber) : type,
    sort: str(sp, 'sort'),
    offset: num(sp, 'offset'),
    from: day(str(sp, 'from')),
    to: day(str(sp, 'to')),
    limit: LIMITS.includes(limit) ? limit : PAGE_SIZE,
  };
  // No key: the phone filter dialog stays open while each change reloads the list behind it.
  return <BillsView {...props} />;
}
