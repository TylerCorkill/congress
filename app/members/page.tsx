import { MembersView } from '@/components/views/MembersView';
import { STATES } from '@/lib/format';
import { str, type SearchParams } from '@/lib/params';

export default async function MembersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const state = str(await searchParams, 'state').toUpperCase();
  return <MembersView state={STATES[state] ? state : ''} />;
}
