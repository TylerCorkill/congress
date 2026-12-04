import { notFound } from 'next/navigation';
import { FingerprintView } from '@/components/fingerprint/FingerprintView';
import type { SearchParams } from '@congress/core/params';
import { parseFingerprintRoute } from '@congress/core/routeParams';

// /fingerprint/{congress}?party=D|R|I&state=OR&chamber=house|senate&area=&offset=
// The legislative fingerprint of a whole Congress, a party, a state's delegation or a
// party within a state. area (a policy area) and offset list that area's bills.
export default async function FingerprintPage({ params, searchParams }: { params: Promise<{ congress: string }>; searchParams: Promise<SearchParams> }) {
  const r = parseFingerprintRoute(await params, await searchParams);
  if (!r) notFound();
  const { key, ...props } = r;
  return <FingerprintView key={key} {...props} />;
}
