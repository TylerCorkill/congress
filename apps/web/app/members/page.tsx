import { MembersView, type MemberChamber, type MemberParty, type MemberStatus } from '@/components/views/MembersView';
import { CURRENT_CONGRESS, STATES } from '@congress/core/format';
import { num, str, type SearchParams } from '@congress/core/params';

// /members?state=&chamber=house|senate&party=D|R|I&current=true|false|all&congress=&offset=
export default async function MembersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const sp = await searchParams;
  const state = str(sp, 'state').toUpperCase();
  const chamber = str(sp, 'chamber');
  const party = str(sp, 'party').toUpperCase();
  const current = str(sp, 'current');
  const status = current === 'true' ? 'current' : current === 'false' ? 'former' : current === 'all' ? 'all' : '';
  return (
    <MembersView
      state={STATES[state] ? state : ''}
      chamber={(chamber === 'house' || chamber === 'senate' ? chamber : '') as MemberChamber}
      party={(['D', 'R', 'I'].includes(party) ? party : '') as MemberParty}
      status={status as MemberStatus}
      congress={Math.min(num(sp, 'congress', CURRENT_CONGRESS), CURRENT_CONGRESS)}
      offset={num(sp, 'offset')}
    />
  );
}
