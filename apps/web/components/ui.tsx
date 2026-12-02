'use client';

import Link from 'next/link';
import { useMemo, type ReactNode } from 'react';
import { sanitize } from '@/lib/sanitize';
import { day, safeUrl, uniqBy, join } from '@/lib/format';
import { stageClass } from '@/lib/status';
import { toError } from '@/lib/fetching';
import { Empty, ErrorBox as ErrorMessage, Facts, LinkButton, Loading, Pill, Section, type PillTone } from '@congress/ui';

// Small building blocks shared by every page. The app-independent ones come from
// @congress/ui (components, Storybook) and are re-exported here.
export { Avatar, Empty, Fact, Facts, Loading, Pagination, Party, Pill, Section, Spacer, Stack } from '@congress/ui';

// A failed request (RTK Query error, thrown Error, ...), in place of the content.
export const ErrorBox = ({ error }: { error: unknown }) => <ErrorMessage>{toError(error).message}</ErrorMessage>;

export const StagePill = ({ stage }: { stage: string }) => <Pill tone={(stageClass(stage) || 'neutral') as PillTone}>{stage}</Pill>;

export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-[18px] flex flex-wrap items-end gap-4">
      <div>
        <h1>{title}</h1>
        {sub && <p className="mt-1 mb-0 text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function Crumbs({ items }: { items: [ReactNode, string | null][] }) {
  return (
    <div className="mb-2.5 text-small">
      {items.map(([text, href], i) => (
        <span key={i}>
          {i > 0 && ' › '}
          {href ? <Link href={href}>{text}</Link> : text}
        </span>
      ))}
    </div>
  );
}


// A section whose body loads separately: spinner, error, or the body (null hides it).
export function AsyncSection<T>({
  title,
  state,
  children,
  aside,
}: {
  title: string;
  state: { data: T | undefined; error?: unknown; loading: boolean };
  children: (data: T) => ReactNode;
  aside?: ReactNode;
}) {
  if (state.loading) return <Section title={title} aside={aside}><Loading /></Section>;
  if (state.error) return <Section title={title} aside={aside}><ErrorBox error={state.error} /></Section>;
  if (state.data === undefined) return null;
  return <Section title={title} aside={aside}>{children(state.data)}</Section>;
}

export const ExtLink = ({ url, text = 'congress.gov' }: { url?: string | null; text?: string }) =>
  safeUrl(url) ? (
    <span>
      <a href={safeUrl(url)!} target="_blank" rel="noopener">
        {text} ↗
      </a>
    </span>
  ) : null;

// The header card on every detail page.
export function DetailHead({ kicker, title, facts, links, side }: { kicker?: ReactNode; title: ReactNode; facts?: ReactNode; links?: ReactNode; side?: ReactNode }) {
  return (
    <section className="card px-[18px] py-4">
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-[260px] flex-1">
          {kicker && <div className="mb-1 text-small font-semibold text-accent">{kicker}</div>}
          <h1>{title}</h1>
          {facts && <Facts>{facts}</Facts>}
          {links && <Facts>{links}</Facts>}
        </div>
        {side}
      </div>
    </section>
  );
}

export function Latest({ date, text, bare = false }: { date?: string; text?: string; bare?: boolean }) {
  return (
    <div className={`flex items-baseline gap-3 text-body ${bare ? '' : 'mt-[18px] border-t border-line pt-3.5'}`}>
      <span className="font-semibold whitespace-nowrap">{day(date)}</span>
      <span>{text}</span>
    </div>
  );
}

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

type ActionItem = {
  actionDate?: string | null;
  actionTime?: string | null;
  text?: string | null;
  type?: string | null;
  committee?: { name?: string | null } | null;
  sourceSystem?: { name?: string | null } | null;
};
export function ActionsList({ actions }: { actions: ActionItem[] }) {
  const list = uniqBy(actions, (a) => `${a.actionDate}|${a.text}`);
  if (!list.length) return <Empty>No actions recorded.</Empty>;
  return (
    <ol className="timeline">
      {list.map((a, i) => (
        <li key={i}>
          <div className="text-small font-semibold text-muted">
            {day(a.actionDate)}
            {a.actionTime ? ' · ' + a.actionTime.slice(0, 5) : ''}
          </div>
          <div>{a.text}</div>
          <div className="text-small text-muted">{join(a.type, a.committee?.name, a.sourceSystem?.name)}</div>
        </li>
      ))}
    </ol>
  );
}

// CRS summary / treaty HTML, cut down to basic formatting tags. This data is only
// ever fetched in the browser, so sanitizing (which needs DOMParser) in render is safe.
export function SafeHtml({ html }: { html: string }) {
  const clean = useMemo(() => sanitize(html), [html]);
  return <div className="summary" dangerouslySetInnerHTML={{ __html: clean }} />;
}

// Stage tracker: a row of dots, done up to the current stage, optionally halted.
export function Tracker({ steps }: { steps: { name: string; short?: string; done: boolean; current: boolean; law?: boolean; halted?: boolean }[] }) {
  return (
    <ol className="tracker">
      {steps.map((s, i) => (
        <li key={i} className={[s.done && 'done', s.current && 'current', s.law && 'law', s.halted && 'halted'].filter(Boolean).join(' ')}>
          <span className="full">{s.name}</span>
          <span className="short">{s.short ?? s.name}</span>
        </li>
      ))}
    </ol>
  );
}
