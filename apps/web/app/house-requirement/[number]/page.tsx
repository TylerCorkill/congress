import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { RequirementView } from '@/components/browse/details';
import type { SearchParams } from '@congress/core/params';
import { parseRequirementRoute } from '@congress/core/routeParams';
import { requirementName } from '@congress/core/pageTitles';
import { titled } from '@/lib/pageMetadata';

export async function generateMetadata({ params }: { params: Promise<{ number: string }> }): Promise<Metadata> {
  return titled(parseRequirementRoute(await params, {}), requirementName);
}

export default async function RequirementPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<SearchParams> }) {
  const r = parseRequirementRoute(await params, await searchParams);
  if (!r) notFound();
  const { key, ...props } = r;
  return <RequirementView key={key} {...props} />;
}
