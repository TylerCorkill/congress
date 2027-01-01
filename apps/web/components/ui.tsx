'use client';

import Link from 'next/link';
import { useMemo, type ReactNode } from 'react';
import { sanitize } from '@/lib/sanitize';
import { safeUrl, uniqBy } from '@congress/core/format';
import { toError } from '@congress/core/fetching';
import { Empty, ErrorBox as ErrorMessage, LinkButton } from '@congress/ui';
import type { Keep } from './keepFocus';

// Small app-aware building blocks. The app-independent ones come from @congress/ui
// (components, Storybook) and are re-exported here; page layout pieces (headers, rails,
// tables, chart cards) are in ./page.tsx.
export { Avatar, Empty, Fact, Facts, Loading, Pagination, Party, Pill, Section, Spacer, Stack } from '@congress/ui';

// An empty list of the current Congress, which may only just have begun (core newCongress):
// the words, then the way to the one before.
// `keep` moves focus off the link, which goes with the empty list it is under.
export function PreviousLink({ to, keep }: { to: { label: string; href: string }; keep?: Keep }) {
  return (
    <LinkButton variant="quiet" href={to.href} routerOptions={{ scroll: false }} onPress={keep?.(() => {})}>
      {to.label}
    </LinkButton>
  );
}
export function NothingYet({ words, previous, keep }: { words: string; previous: { label: string; href: string }; keep?: Keep }) {
  return (
    // Both against the left edge, like the list they stand in for.
    <div className="flex flex-col items-start gap-2 py-8">
      <p className="m-0 text-muted">{words}</p>
      {/* The quiet button's own padding taken back, so its words line up. */}
      <div className="-ml-2">
        <PreviousLink to={previous} keep={keep} />
      </div>
    </div>
  );
}

// A failed request (RTK Query error, thrown Error, ...), in place of the content.
export const ErrorBox = ({ error }: { error: unknown }) => <ErrorMessage>{toError(error).message}</ErrorMessage>;

// Public-domain member photos from the @unitedstates project, keyed by Bioguide ID.
export const photoUrl = (bioguideId?: string) => (bioguideId ? `https://unitedstates.github.io/images/congress/225x275/${bioguideId}.jpg` : undefined);

// A compact link card (name + sub lines), in a responsive grid.
export function LinkCard({ href, name, sub, lead }: { href?: string | null; name: ReactNode; sub?: ReactNode | ReactNode[]; lead?: ReactNode }) {
  const lines = ([] as ReactNode[]).concat(sub ?? []).filter(Boolean);
  const inner = (
    <>
      {lead}
      <span className="min-w-0">
        <span className="font-medium">{name}</span>
        {lines.map((l, i) => (
          <span key={i}>
            <br />
            <span className="text-small text-muted">{l}</span>
          </span>
        ))}
      </span>
    </>
  );
  return href ? (
    <Link className="person" href={href}>
      {inner}
    </Link>
  ) : (
    <div className="person">{inner}</div>
  );
}
export function Grid({ children }: { children: ReactNode[] }) {
  return children.length ? <div className="people">{children}</div> : null;
}

// External document links: [{type|format|name|label, url}].
export function ExtLinks({ list = [] }: { list?: { url?: string; type?: string; format?: string; name?: string; label?: string }[] }) {
  const links = uniqBy(
    list.filter((f) => safeUrl(f.url)),
    (f) => f.url,
  );
  if (!links.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {links.map((f) => (
        <LinkButton key={f.url} href={f.url} target="_blank" rel="noopener">
          {f.label || f.type || f.format || f.name || 'Link'} ↗
        </LinkButton>
      ))}
    </div>
  );
}

// CRS summary / treaty HTML, cut down to basic formatting tags. This data is only
// ever fetched in the browser, so sanitizing (which needs DOMParser) in render is safe.
export function SafeHtml({ html }: { html: string }) {
  const clean = useMemo(() => sanitize(html), [html]);
  return <div className="summary" dangerouslySetInnerHTML={{ __html: clean }} />;
}
