import { notFound } from 'next/navigation';
import { FingerprintView } from '@/components/fingerprint/FingerprintView';
import { FIRST_CONGRESS, type FPChamber, type FPParty } from '@congress/core/fingerprint';
import { CURRENT_CONGRESS, STATES } from '@congress/core/format';
import { num, str, type SearchParams } from '@congress/core/params';

// /fingerprint/{congress}?party=D|R|I&state=OR&chamber=house|senate&area=&offset=
// The legislative fingerprint of a whole Congress, a party, a state's delegation or a
// party within a state. area (a policy area) and offset list that area's bills.
export default async function FingerprintPage({ params, searchParams }: { params: Promise<{ congress: string }>; searchParams: Promise<SearchParams> }) {
  const { congress: c } = await params;
  const sp = await searchParams;
  const congress = Number(c);
  if (!/^\d+$/.test(c) || congress < FIRST_CONGRESS || congress > CURRENT_CONGRESS) notFound();
  const party = str(sp, 'party').toUpperCase();
  const state = str(sp, 'state').toUpperCase();
  const chamber = str(sp, 'chamber').toLowerCase();
  if ((party && !['D', 'R', 'I'].includes(party)) || (state && !STATES[state]) || (chamber && chamber !== 'house' && chamber !== 'senate')) notFound();
  const scope = { party: party as FPParty, state, chamber: chamber as FPChamber };
  return <FingerprintView key={`${congress}|${party}|${state}|${chamber}`} congress={congress} scope={scope} area={str(sp, 'area')} offset={num(sp, 'offset')} />;
}
