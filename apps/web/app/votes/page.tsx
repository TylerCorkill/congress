import { VotesView } from '@/components/views/VotesView';
import { CURRENT_CONGRESS } from '@/lib/format';
import { num, str, type SearchParams } from '@/lib/params';

// /votes?chamber=house|senate&congress=&session=&result=&sort=
export default async function VotesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const chamber = str(sp, 'chamber');
  const congress = Math.min(num(sp, 'congress', CURRENT_CONGRESS), CURRENT_CONGRESS);
  const session = num(sp, 'session', 0);
  const props: { chamber: '' | 'house' | 'senate'; congress: number; session: number; result: string; sort: string } = {
    chamber: chamber === 'house' || chamber === 'senate' ? chamber : '',
    congress,
    session: session === 1 || session === 2 ? session : 0,
    result: str(sp, 'result'),
    sort: str(sp, 'sort'),
  };
  return <VotesView key={JSON.stringify(props)} {...props} />;
}
