'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import { sanitize } from '@/lib/sanitize';
import { day, partyKey, safeUrl, uniqBy, join } from '@/lib/format';
import { stageClass } from '@/lib/status';
import { toError } from '@/lib/fetching';

// Small building blocks shared by every page.

export function Loading({ msg = 'Loading…' }: { msg?: string }) {
  return (
    <div className="px-4 py-10 text-center text-muted">
      <div className="spinner" />
      {msg}
    </div>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  return <div className="px-4 py-10 text-center text-no">⚠ {toError(error).message}</div>;
}

export function Empty({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`px-4 py-10 text-center text-muted ${className}`}>{children}</div>;
}

export function Pill({ children, cls = '' }: { children?: ReactNode; cls?: string }) {
  if (!children) return null;
  return <span className={`pill ${cls}`}>{children}</span>;
}
export const StagePill = ({ stage }: { stage: string }) => <Pill cls={stageClass(stage)}>{stage}</Pill>;

export const Party = ({ party, children }: { party?: string; children?: ReactNode }) => (
  <span className={`party ${partyKey(party)}`}>{children ?? party}</span>
);

export const Spacer = () => <span className="flex-1" />;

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
    <div className="mb-2.5 text-[0.85rem]">
      {items.map(([text, href], i) => (
        <span key={i}>
          {i > 0 && ' › '}
          {href ? <Link href={href}>{text}</Link> : text}
        </span>
      ))}
    </div>
  );
}

export const Stack = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`flex flex-col gap-4 ${className}`}>{children}</div>
);

// A titled card section. Renders nothing when it has no body.
export function Section({ title, aside, children, id }: { title: ReactNode; aside?: ReactNode; children?: ReactNode; id?: string }) {
  if (children == null || children === false || children === '') return null;
  return (
    <section className="card px-[18px] py-4" id={id}>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2>{title}</h2>
        <Spacer />
        {aside}
      </div>
      {children}
    </section>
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

export const Fact = ({ name, children }: { name: string; children?: ReactNode }) =>
  children || children === 0 ? (
    <span>
      {name} <b className="font-semibold text-ink">{children}</b>
    </span>
  ) : null;

export const ExtLink = ({ url, text = 'congress.gov' }: { url?: string | null; text?: string }) =>
  safeUrl(url) ? (
    <span>
      <a href={safeUrl(url)!} target="_blank" rel="noopener">
        {text} ↗
      </a>
    </span>
  ) : null;

export function Facts({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`mt-3 flex flex-wrap gap-x-[22px] gap-y-1.5 text-[0.88rem] text-muted ${className}`}>{children}</div>;
}

// The header card on every detail page.
export function DetailHead({ kicker, title, facts, links, side }: { kicker?: ReactNode; title: ReactNode; facts?: ReactNode; links?: ReactNode; side?: ReactNode }) {
  return (
    <section className="card px-[18px] py-4">
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-[260px] flex-1">
          {kicker && <div className="mb-1 text-[0.85rem] font-semibold text-accent">{kicker}</div>}
          <h1 className="text-[1.4rem]">{title}</h1>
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
    <div className={`flex items-baseline gap-3 text-[0.92rem] ${bare ? '' : 'mt-[18px] border-t border-line pt-3.5'}`}>
      <span className="font-semibold whitespace-nowrap">{day(date)}</span>
      <span>{text}</span>
    </div>
  );
}

export function Seg<K extends string>({ options, value, onChange, className = '' }: { options: [K, ReactNode][]; value: K; onChange: (k: K) => void; className?: string }) {
  return (
    <div className={`seg ${className}`}>
      {options.map(([k, text]) => (
        <button type="button" key={k} className={k === value ? 'active' : ''} onClick={() => onChange(k)}>
          {text}
        </button>
      ))}
    </div>
  );
}

// ← Previous | 1–50 of 1,234 | Next →, as links so pages are shareable.
export function Pager({ offset, size, total, hrefFor, labels = ['← Previous', 'Next →'] }: { offset: number; size: number; total: number; hrefFor: (offset: number) => string; labels?: [string, string] }) {
  const prev = offset > 0;
  const next = offset + size < total;
  const btn = (enabled: boolean, href: string, text: string) =>
    enabled ? (
      <Link className="btn" href={href} scroll={false}>
        {text}
      </Link>
    ) : (
      <button type="button" disabled>
        {text}
      </button>
    );
  return (
    <div className="flex items-center justify-between border-t border-line px-4 py-3">
      {btn(prev, hrefFor(Math.max(0, offset - size)), labels[0])}
      <span className="text-[0.85rem] text-muted">
        {total ? `${(offset + 1).toLocaleString()}–${Math.min(offset + size, total).toLocaleString()} of ${total.toLocaleString()}` : ''}
      </span>
      {btn(next, hrefFor(offset + size), labels[1])}
    </div>
  );
}

// Member photo, falling back to initials when there's no photo or it fails to load.
export function Avatar({ url, name, large = false }: { url?: string; name?: string; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const cls = `avatar ${large ? 'lg' : ''}`;
  if (url && !failed) return <img className={cls} src={url} alt="" loading="lazy" onError={() => setFailed(true)} />;
  return <div className={`${cls} ph`}>{initials(name)}</div>;
}
function initials(name?: string) {
  const parts = String(name || '')
    .replace(/^(Rep|Sen|Del|Resident Commissioner)\.?\s+/i, '')
    .split(/[\s,]+/)
    .filter(Boolean);
  return parts
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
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
            <span className="text-[0.78rem] text-muted">{l}</span>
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
        <a key={f.url} className="btn" href={f.url} target="_blank" rel="noopener">
          {f.label || f.type || f.format || f.name || 'Link'} ↗
        </a>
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
          <div className="text-[0.8rem] font-semibold text-muted">
            {day(a.actionDate)}
            {a.actionTime ? ' · ' + a.actionTime.slice(0, 5) : ''}
          </div>
          <div>{a.text}</div>
          <div className="text-[0.75rem] text-muted">{join(a.type, a.committee?.name, a.sourceSystem?.name)}</div>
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
