import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FingerprintView } from '@/components/fingerprint/FingerprintView';
import type { SearchParams } from '@congress/core/params';
import { parseFingerprintRoute } from '@congress/core/routeParams';
import { fingerprintName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params, searchParams }: { params: Promise<{ congress: string }>; searchParams: Promise<SearchParams> }): Promise<Metadata> {
  return titled(parseFingerprintRoute(await params, await searchParams), fingerprintName);
}

// /fingerprint/{congress}?party=D|R|I&state=OR&chamber=house|senate&area=&offset=
// The legislative fingerprint of a whole Congress, a party, a state's delegation or a
// party within a state. area (a policy area) and offset list that area's bills.
export default async function FingerprintPage({ params, searchParams }: { params: Promise<{ congress: string }>; searchParams: Promise<SearchParams> }) {
  const r = parseFingerprintRoute(await params, await searchParams);
  if (!r) notFound();
  // Not keyed by the scope: the filters stay, so focus does and the status line is heard.
  const { key: _, ...props } = r;
  return <FingerprintView {...props} />;
}
