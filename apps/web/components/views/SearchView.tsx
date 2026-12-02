'use client';

import { PageHeader } from '../page';

// Placeholder: Agent A builds this from the Search mock.
export function SearchView({ q }: { q: string }) {
  return <PageHeader eyebrow="Go to a record" title={q || 'Search'} />;
}
