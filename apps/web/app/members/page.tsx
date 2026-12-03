import { MembersView } from '@/components/views/MembersView';
import type { SearchParams } from '@congress/core/params';
import { parseMembersParams } from '@congress/core/routeParams';

// /members?state=&chamber=house|senate&party=D|R|I&current=true|false|all&congress=&offset=
export default async function MembersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <MembersView {...parseMembersParams(await searchParams)} />;
}
