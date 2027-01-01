import type { Metadata } from 'next';
import { MembersView } from '@/components/views/MembersView';
import type { SearchParams } from '@congress/core/params';
import { parseMembersParams } from '@congress/core/routeParams';
import { MEMBERS_NAME, pageTitle } from '@congress/core/pageTitles';

export const metadata: Metadata = { title: pageTitle(MEMBERS_NAME) };

// /members?state=&chamber=house|senate&party=D|R|I&current=true|false|all&congress=&offset=
export default async function MembersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <MembersView {...parseMembersParams(await searchParams)} />;
}
