import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PrintView } from '@/components/browse/details';
import { parseCommitteePrintRoute } from '@congress/core/routeParams';
import { printName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ congress: string; chamber: string; jacket: string }> }): Promise<Metadata> {
  return titled(parseCommitteePrintRoute(await params), printName);
}

export default async function PrintPage({ params }: { params: Promise<{ congress: string; chamber: string; jacket: string }> }) {
  const r = parseCommitteePrintRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <PrintView key={key} {...props} />;
}
