import Link from 'next/link';
import type { ReactNode } from 'react';
import { citationSegments } from '@congress/core/citations';

// Split text into strings and <Link>s for each citation found (the parsing is
// @congress/core/citations, shared with the native app).
export function linkCitations(text: string | null | undefined, congress: number, date?: string | null): ReactNode[] {
  return citationSegments(text, congress, date).map((seg, i) =>
    seg.href ? (
      <Link key={i} href={seg.href} className="font-medium">
        {seg.text}
      </Link>
    ) : (
      seg.text
    ),
  );
}
