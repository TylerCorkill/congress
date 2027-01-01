'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Button, Select, cx } from '@congress/ui';
import { useTrack, type FilterList } from '@congress/core/analytics';
import { FIRST_CONGRESS } from '@congress/core/fingerprint';
import { congressesSince, congressFirstYear, currentCongress, ordinal } from '@congress/core/format';
import { useNavigator } from '@congress/core/nav';
import { withParams } from '@congress/core/routes';
import { useDemoKey, useFetchedAt } from '@congress/core/store';
import { ago, useClock } from './shell/Chrome';
import { keepOnClick, type Keep } from './keepFocus';

// Page pieces the app's pages share that aren't in @congress/ui: the list page's frame and
// title, the record band's actions, SourceCard, the list filters and the chart pieces.
// Colors, type and radii are design-system tokens only; everything works in dark mode.

// ---------- headers ----------

// A list page (Bills, Members, Votes), around all it shows: 46 / 52 / 60px between
// sections at the three widths, and what the frame's own padding lacks of 36 / 48 / 58px above
// and 60 / 72 / 84px below.
export function ListPage({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-11.5 pt-3 pb-3 tablet:gap-13 tablet:pt-4 tablet:pb-6 desktop:gap-15 desktop:pt-6.5 desktop:pb-9">{children}</div>;
}

// Its title, in the largest type, with the line under it; anything more goes below that.
export function ListHeader({ title, blurb, children }: { title: string; blurb?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3.5 tablet:gap-4 desktop:gap-4.5">
      <h1 className="m-0 text-display text-balance wrap-break-word">{title}</h1>
      {blurb && <p className="m-0 max-w-[38em] font-serif text-lede text-pretty">{blurb}</p>}
      {children}
    </div>
  );
}

// ---------- header actions ----------

export function CopyLink() {
  const track = useTrack();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <>
      <Button
        onPress={() => {
          navigator.clipboard?.writeText(location.href).then(
            () => {
              track('copy-link');
              setCopied(true);
            },
            () => {},
          );
        }}
      >
        {copied ? 'Copied' : 'Copy link'}
      </Button>
      {/* Beside the button, and always there: a button's own words aren't announced as they change. */}
      <span role="status" className="sr-only">
        {copied ? 'Copied' : ''}
      </span>
    </>
  );
}

// Refetch past the proxy's disk cache: pass the query's refetch() (RTK Query sends
// Cache-Control: no-cache on a forced refetch) or bump a useRefresh() key.
export function RefreshButton({ onRefresh, busy }: { onRefresh: () => void; busy?: boolean }) {
  // Pending, not disabled: a disabled button drops the keyboard's focus. It looks the same.
  return (
    <Button onPress={onRefresh} isPending={busy} className="data-pending:cursor-default data-pending:border-dashed data-pending:bg-transparent data-pending:text-muted">
      {busy ? 'Refreshing…' : 'Refresh'}
    </Button>
  );
}

// ---------- source ----------

const ttlText = (s: number) => (s >= 86400 ? `${Math.round(s / 86400)} day${s >= 172800 ? 's' : ''}` : s >= 3600 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 60)} min`);

// "Source": the API path a page shows and when it was fetched upstream. apiPath is the
// congress.gov path (bill/117/hr/3684) or, for Senate votes, the app's own route
// (vote/senate/117/1/314) with senate set.
export function SourceCard({ apiPath, senate = false }: { apiPath: string; senate?: boolean }) {
  const f = useFetchedAt(apiPath);
  const now = useClock();
  return (
    <div className="flex flex-col gap-1.5 border border-line bg-surface px-5 py-5 text-small md:px-6">
      <span className="text-small font-bold text-muted">Source</span>
      <code className="text-small break-all text-muted">{senate ? `senate.gov roll-call XML · /api/${apiPath}` : `api.congress.gov/v3/${apiPath}`}</code>
      {f && now != null && (
        <span className="text-muted">
          Fetched {ago(f.at, now)}
          {f.ttl ? ` · cached ${ttlText(f.ttl)}` : ''}
        </span>
      )}
    </div>
  );
}

// ---------- filters ----------

const congressLabel = (c: number) => `${ordinal(c)} (${congressFirstYear(c)}–${congressFirstYear(c) + 2})`;

// The Congress choice of a list that takes ?congress=. A change keeps the other filters,
// drops the paging and leaves the scroll where it is; the current Congress is left out of
// the address. `congress` is the one the page shows: the address can name one before
// `first` or after today's, which then joins the options. `list` is what usage events call
// the list (@congress/core/analytics).
export function CongressPicker({ list, congress, first = FIRST_CONGRESS, className }: { list: FilterList; congress: number; first?: number; className?: string }) {
  const nav = useNavigator();
  const track = useTrack();
  const pathname = usePathname();
  const sp = useSearchParams();
  const options = congressesSince(first);
  if (!options.includes(congress)) options.push(congress);
  return (
    <Select
      label="Congress"
      className={className}
      options={options.sort((a, b) => b - a).map((c) => ({ id: String(c), label: congressLabel(c) }))}
      value={String(congress)}
      onChange={(c) => {
        if (Number(c) !== congress) track('filter', { list, name: 'congress' });
        const params = Object.fromEntries(sp);
        delete params.offset;
        delete params.page;
        nav.push(withParams(pathname, { ...params, congress: Number(c) === currentCongress() ? '' : c }), { scroll: false });
      }}
    />
  );
}

// A list's filters above it: the ones always showing, what is on (chips), then "More
// filters", which opens the rest in place. It starts closed; its button toggles it and Escape closes it;
// the panel stays mounted, so what is typed in it is kept. `count` is how many of the
// settings inside aren't their default.
export function MoreFilters({ shown, summary, count = 0, children }: { shown: ReactNode; summary?: ReactNode; count?: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div
      className="flex min-w-0 flex-col items-start gap-4"
      // Escape from the button or the panel closes it. A list that is open over the panel is
      // drawn elsewhere in the page, so its Escape closes only the list.
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open || e.defaultPrevented) return;
        const toggle = e.currentTarget.querySelector<HTMLElement>(`[aria-controls="${id}"]`)!;
        const panel = document.getElementById(id)!;
        if (e.target !== toggle && !panel.contains(e.target as Node)) return;
        setOpen(false);
        toggle.focus();
      }}
    >
      <div className="flex w-full min-w-0 flex-wrap items-end gap-x-12 gap-y-4">{shown}</div>
      {summary}
      <Button aria-expanded={open} aria-controls={id} onPress={() => setOpen(!open)}>
        {count ? `More filters, ${count} on` : 'More filters'}
      </Button>
      <div
        id={id}
        role="group"
        aria-label="More filters"
        hidden={!open}
        className="grid w-full min-w-0 grid-cols-1 items-start gap-x-6 gap-y-4 border border-line-strong bg-surface p-4 tablet:grid-cols-2 desktop:grid-cols-3"
      >
        {children}
      </div>
    </div>
  );
}

// "Filtered by [Texas ×] [Senate ×]": each chip is a link that drops it.
export function FilterChips({ chips, clear, className, keep }: { chips: { label: string; href: string }[]; clear?: ReactNode; className?: string; keep?: Keep }) {
  if (!chips.length && !clear) return null;
  return (
    <div className={cx('flex flex-wrap items-center gap-2 text-small', className)}>
      {chips.length > 0 && <span className="text-muted">Filtered by</span>}
      {chips.map((c) => (
        <Link
          key={c.label}
          href={c.href}
          aria-label={`Remove filter ${c.label}`}
          scroll={false}
          onClick={keepOnClick(keep)}
          className="inline-flex min-h-11 items-center gap-1.5 border border-line-strong bg-surface pr-2.5 pl-3.5 text-small text-ink hover:bg-bg hover:no-underline focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent"
        >
          {c.label}
          <svg viewBox="0 0 14 14" aria-hidden="true" className="size-3.5 fill-none stroke-muted stroke-[1.5] [stroke-linecap:round]">
            <path d="M4 4l6 6M10 4l-6 6" />
          </svg>
        </Link>
      ))}
      {clear}
    </div>
  );
}

// ---------- charts and figures ----------

// A chart on the page background: heading with "Hide chart", the sentence under it, then the
// legend and the chart, which the button hides.
export function ChartFigure({
  title,
  blurb,
  legend,
  as: Tag = 'h2',
  children,
}: {
  title: string;
  blurb: string;
  legend?: ReactNode;
  as?: 'h2' | 'h3';
  children: ReactNode;
}) {
  const [hidden, setHidden] = useState(false);
  return (
    <div className="on-page flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <Tag className="m-0 font-sans text-body-strong">{title}</Tag>
        <Button variant="quiet" onPress={() => setHidden((h) => !h)} aria-expanded={!hidden}>
          {hidden ? 'Show chart' : 'Hide chart'}
        </Button>
      </div>
      <p className="m-0 text-small text-muted">{blurb}</p>
      {!hidden && (
        <>
          {legend}
          {children}
        </>
      )}
    </div>
  );
}

// Legend swatches: dot, square or diamond, colored by a CSS variable (var(--dem)).
export function LegendItems({ items }: { items: { label: ReactNode; color: string; shape?: 'dot' | 'square' | 'diamond' | 'ring' }[] }) {
  return (
    <span className="flex flex-wrap gap-4 text-small text-muted">
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cx(
              'inline-block size-2.5 forced-color-adjust-none',
              it.shape === 'diamond' && 'size-2 rotate-45',
              it.shape === 'ring' && 'rounded-full border-2 bg-transparent',
              (!it.shape || it.shape === 'dot') && 'rounded-full',
            )}
            style={it.shape === 'ring' ? { borderColor: it.color } : { background: it.color }}
          />
          {it.label}
        </span>
      ))}
    </span>
  );
}

// In demo mode, in place of a chart or count that needs per-item lookups.
export function KeyRequired({ what = 'This chart' }: { what?: string }) {
  return (
    <div className="border border-dashed border-line-strong bg-bg px-4 py-6 text-center text-small text-muted">
      {what} needs a congress.gov API key: the demo key allows about 10 requests an hour.{' '}
      <a href="https://api.congress.gov/sign-up/" target="_blank" rel="noopener" className="underline underline-offset-4">
        Get a free key
      </a>
    </div>
  );
}
// Chart or KeyRequired, by demo mode.
export function NeedsKey({ what, children }: { what?: string; children: ReactNode }) {
  return useDemoKey() ? <KeyRequired what={what} /> : <>{children}</>;
}

