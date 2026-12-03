import { VotesView } from '@/components/views/VotesView';
import { CURRENT_CONGRESS } from '@congress/core/format';
import { num, str, type SearchParams } from '@congress/core/params';

// /votes?chamber=house|senate&congress=&session=&result=&sort=&offset=
export default async function VotesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const chamber = str(sp, 'chamber');
  const congress = Math.min(num(sp, 'congress', CURRENT_CONGRESS), CURRENT_CONGRESS);
  const session = num(sp, 'session', 0);
  const result = str(sp, 'result');
  const props = {
    chamber: (chamber === 'house' || chamber === 'senate' ? chamber : '') as '' | 'house' | 'senate',
    congress,
    session: session === 1 || session === 2 ? session : 0,
    result: result === 'passed' || result === 'failed' ? result : '',
    sort: str(sp, 'sort') === 'margin' ? 'margin' : '',
  };
  // Paging keeps the view (and the tallies it has loaded); everything else remounts it.
  return <VotesView key={JSON.stringify(props)} {...props} offset={num(sp, 'offset')} />;
}
