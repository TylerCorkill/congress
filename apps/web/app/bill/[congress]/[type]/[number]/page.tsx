import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BillView } from '@/components/views/BillView';
import { parseBillRoute } from '@congress/core/routeParams';
import { billName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ congress: string; type: string; number: string }> }): Promise<Metadata> {
  return titled(parseBillRoute(await params), billName);
}

export default async function BillPage({
  params,
  searchParams,
}: {
  params: Promise<{ congress: string; type: string; number: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const r = parseBillRoute(await params, await searchParams);
  if (!r) notFound();
  const { key, ...props } = r;
  return <BillView key={key} {...props} />;
}
