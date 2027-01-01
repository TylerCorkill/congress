import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AmendmentView } from '@/components/browse/details';
import { parseAmendmentRoute } from '@congress/core/routeParams';
import { amendmentName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ congress: string; type: string; number: string }> }): Promise<Metadata> {
  return titled(parseAmendmentRoute(await params), amendmentName);
}

export default async function AmendmentPage({ params }: { params: Promise<{ congress: string; type: string; number: string }> }) {
  const r = parseAmendmentRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <AmendmentView key={key} {...props} />;
}
