import { notFound } from 'next/navigation';
import { AmendmentView } from '@/components/browse/details';
import { parseAmendmentRoute } from '@congress/core/routeParams';

export default async function AmendmentPage({ params }: { params: Promise<{ congress: string; type: string; number: string }> }) {
  const r = parseAmendmentRoute(await params);
  if (!r) notFound();
  const { key, ...props } = r;
  return <AmendmentView key={key} {...props} />;
}
