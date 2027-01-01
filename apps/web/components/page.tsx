'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Button, LinkButton, Select, cx } from '@congress/ui';
import { FIRST_CONGRESS } from '@congress/core/fingerprint';
import { congressesSince, congressFirstYear, currentCongress, ordinal, safeUrl } from '@congress/core/format';
import { useNavigator } from '@congress/core/nav';
import { withParams } from '@congress/core/routes';
import { useDemoKey, useFetchedAt } from '@congress/core/store';
import { ago, useClock } from './shell/Chrome';
import { keepOnClick, type Keep } from './keepFocus';

// Page building blocks from the #4 designs (Congress App — Navigation & UI). Every page is
// a header (list: PageHeader; detail: Breadcrumbs + DetailHeader), then cards. Detail pages
// put their main column and a rail (LinkedRecords, SourceCard, AsideCard) in DetailLayout.
// Colors, type and radii are design-system tokens only; everything works in dark mode.

// ---------- headers ----------

// The gold caps line over a title: "119th Congress", "H.R. 3684 · 117th Congress".
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('text-label tracking-caps text-gold uppercase', className)}>{children}</div>;
}

// A redesigned list page (Bills, Members, Votes), around all it shows: 46 / 52 / 60px between
// sections at the three widths, and what the frame's own padding lacks of 36 / 48 / 58px above
// and 60 / 72 / 84px below.
export function ListPage({ children }: { children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-11.5 pt-3 pb-3 tablet:gap-13 tablet:pt-4 tablet:pb-6 desktop:gap-15 desktop:pt-6.5 desktop:pb-9">{children}</div>;
}

// Its title, in the largest type, with the line under it; anything more goes below that.
export function ListHeader({ title, blurb, children }: { title: string; blurb?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3.5 tablet:gap-4 desktop:gap-4.5">
      <h1 className="m-0 text-display">{title}</h1>
      {blurb && <p className="m-0 max-w-[38em] font-serif text-lede text-pretty">{blurb}</p>}
      {children}
    </div>
  );
}

// A list page's header: eyebrow, serif h1, optional blurb, actions on the right.
export function PageHeader({ eyebrow, title, blurb, actions }: { eyebrow?: ReactNode; title: ReactNode; blurb?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
      <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-1.5">
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h1>{title}</h1>
        {blurb && <p className="m-0 max-w-[72ch] text-body text-muted">{blurb}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-end gap-3">{actions}</div>}
    </div>
  );
}

// "Bills / 117th Congress / H.R. 3684": the last item is the current page.
export type Crumb = [ReactNode, string | null];
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-control text-muted">
      <ol className="m-0 flex list-none flex-wrap gap-2 p-0">
        {items.map(([text, href], i) => {
          const last = i === items.length - 1;
          return (
            <li key={i} className="flex gap-2">
              {i > 0 && <span aria-hidden="true">/</span>}
              {href && !last ? (
                <Link href={href}>{text}</Link>
              ) : (
                <span aria-current={last ? 'page' : undefined} className={last ? 'text-ink' : undefined}>
                  {text}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// A detail page's header: eyebrow (+ status pill), serif h1, a sub line, actions right.
// size "md" is for long titles (nominations, roll-call questions).
export function DetailHeader({
  eyebrow,
  status,
  title,
  sub,
  actions,
  lead,
  size = 'lg',
}: {
  eyebrow?: ReactNode;
  status?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  actions?: ReactNode;
  /** Shown before the text: a member portrait. */
  lead?: ReactNode;
  size?: 'lg' | 'md';
}) {
  return (
    <section className="flex flex-wrap items-start gap-x-8 gap-y-5">
      {lead}
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-2.5">
        {(eyebrow || status) && (
          <div className="flex flex-wrap items-center gap-2.5">
            {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
            {status}
          </div>
        )}
        <h1 className={size === 'md' ? 'text-title md:text-display-sm' : undefined}>{title}</h1>
        {/* A link in this line is underlined: its colour is too close to the words around it. */}
        {sub && <div className="text-body text-muted [&_a]:underline">{sub}</div>}
      </div>
      {actions && <div className="flex flex-[1_1_240px] flex-wrap justify-end gap-2 max-md:justify-start">{actions}</div>}
    </section>
  );
}

// ---------- header actions ----------

// The record's one outbound link (primary).
export function OpenOn({ url, label = 'Open on congress.gov' }: { url?: string | null; label?: string }) {
  const href = safeUrl(url);
  if (!href) return null;
  return (
    <LinkButton variant="primary" href={href} target="_blank" rel="noopener">
      {label}
    </LinkButton>
  );
}

export function CopyLink() {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <Button
      onPress={() => {
        navigator.clipboard?.writeText(location.href).then(() => setCopied(true), () => {});
      }}
    >
      <span aria-live="polite">{copied ? 'Copied' : 'Copy link'}</span>
    </Button>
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

export { useRefresh } from '@congress/core/fetching';

// ---------- layout ----------

// Main column and right rail on desktop; stacked on phones (rail after main).
export function DetailLayout({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start gap-6">
      <div className="flex min-w-0 flex-[999_1_600px] flex-col gap-6">{children}</div>
      {aside && <aside className="flex max-w-full flex-[1_1_300px] flex-col gap-4 md:max-w-[380px]">{aside}</aside>}
    </div>
  );
}

// A white card. padded: the standard 20/24 inset.
export function Panel({ children, className, padded = true, as: Tag = 'section', id, label }: { children: ReactNode; className?: string; padded?: boolean; as?: 'section' | 'div' | 'aside'; id?: string; label?: string }) {
  return (
    <Tag id={id} aria-label={label} className={cx('rounded-card border border-line bg-surface shadow-card', padded && 'px-5 py-5 md:px-6', className)}>
      {children}
    </Tag>
  );
}

// A card's title row: h2 (sans, heading size), a muted blurb, and right-aligned extras.
export function PanelHead({ title, blurb, aside, as: Tag = 'h2' }: { title: ReactNode; blurb?: ReactNode; aside?: ReactNode; as?: 'h2' | 'h3' }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-2">
      <Tag className="font-sans text-heading">{title}</Tag>
      {blurb && <span className="text-small text-muted">{blurb}</span>}
      {aside && <span className="ml-auto flex flex-wrap items-center gap-4">{aside}</span>}
    </div>
  );
}

// The caps label strip at the top of a rail card or table ("LINKED RECORDS").
export function CapsHead({ children, as: Tag = 'h2', className }: { children: ReactNode; as?: 'h2' | 'h3' | 'div'; className?: string }) {
  return <Tag className={cx('bg-surface-2 px-5 py-3.5 font-sans text-label tracking-caps text-muted uppercase', className)}>{children}</Tag>;
}

// A rail card with a caps title (Terms, Subcommittees, About, Index terms).
export function AsideCard({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <Panel padded={false} className="overflow-hidden">
      <CapsHead>{title}</CapsHead>
      <div className="flex flex-col gap-1.5 px-5 py-4 text-control">{children}</div>
    </Panel>
  );
}

// ---------- linked records and source ----------

export type LinkedItem = { label: ReactNode; href?: string | null; external?: boolean };
export type LinkedGroup = { section: string; items: LinkedItem[] };

// "Linked records": other records this one cites, grouped by section (#4 cross-linking).
// Empty groups are dropped; nothing renders when no group has items.
export function LinkedRecords({ groups, title = 'Linked records' }: { groups: LinkedGroup[]; title?: string }) {
  const shown = groups.map((g) => ({ ...g, items: g.items.filter((i) => i.label) })).filter((g) => g.items.length);
  if (!shown.length) return null;
  return (
    <Panel padded={false} as="div" className="overflow-hidden">
      <CapsHead>{title}</CapsHead>
      {shown.map((g) => (
        <div key={g.section} className="flex flex-col gap-1.5 border-t border-line px-5 py-3">
          <span className="text-label text-gold">{g.section}</span>
          {g.items.map((it, i) =>
            it.href ? (
              it.external ? (
                <a key={i} href={it.href} target="_blank" rel="noopener" className="text-control">
                  {it.label} ↗
                </a>
              ) : (
                <Link key={i} href={it.href} className="text-control">
                  {it.label}
                </Link>
              )
            ) : (
              <span key={i} className="text-control text-muted">
                {it.label}
              </span>
            ),
        )}
        </div>
      ))}
    </Panel>
  );
}

const ttlText = (s: number) => (s >= 86400 ? `${Math.round(s / 86400)} day${s >= 172800 ? 's' : ''}` : s >= 3600 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 60)} min`);

// "Source": the API path a page shows and when it was fetched upstream. apiPath is the
// congress.gov path (bill/117/hr/3684) or, for Senate votes, the app's own route
// (vote/senate/117/1/314) with senate set.
export function SourceCard({ apiPath, senate = false }: { apiPath: string; senate?: boolean }) {
  const f = useFetchedAt(apiPath);
  const now = useClock();
  return (
    <Panel as="div" className="flex flex-col gap-1.5 text-control">
      <span className="text-label tracking-caps text-muted uppercase">Source</span>
      <code className="text-small break-all text-muted">{senate ? `senate.gov roll-call XML · /api/${apiPath}` : `api.congress.gov/v3/${apiPath}`}</code>
      {f && now != null && (
        <span className="text-muted">
          Fetched {ago(f.at, now)}
          {f.ttl ? ` · cached ${ttlText(f.ttl)}` : ''}
        </span>
      )}
    </Panel>
  );
}

// ---------- lists ----------

// A list's results card: a caps header row and grid rows sharing one column template
// (e.g. "grid-cols-[104px_minmax(0,1fr)_140px]"). On phones rows stack into cards.
export function ResultsTable({ head, cols, children, className }: { head: ReactNode[]; cols: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx('overflow-hidden rounded-card border border-line bg-surface shadow-card', className)}>
      <div aria-hidden="true" className={cx('grid gap-4 bg-surface-2 px-5 py-2.5 text-label tracking-caps text-muted uppercase max-md:hidden', cols)}>
        {head.map((h, i) => (
          <span key={i} className={i === head.length - 1 && head.length > 2 ? 'text-right' : undefined}>
            {h}
          </span>
        ))}
      </div>
      <div className="flex flex-col">{children}</div>
    </div>
  );
}

// One results row; a link when href is given. On phones the grid collapses to one column.
export function ResultRow({ href, cols, children, className }: { href?: string | null; cols: string; children: ReactNode; className?: string }) {
  const cls = cx(
    'grid items-start gap-x-4 gap-y-1 border-t border-line px-4 py-4 text-ink first:border-t-0 md:px-5 max-md:grid-cols-1',
    href && 'hover:bg-surface-2 hover:no-underline',
    cols,
    className,
  );
  return href ? (
    <Link href={href} className={cls}>
      {children}
    </Link>
  ) : (
    <div className={cls}>{children}</div>
  );
}

// The number/citation column of a row: bold, accent, tabular.
export const RowNum = ({ children }: { children: ReactNode }) => <span className="num text-body font-bold text-accent">{children}</span>;

// A row still loading its detail ("Loading details · 6 at a time").
export function LoadingRow({ cols, num }: { cols: string; num?: ReactNode }) {
  return (
    <div aria-busy="true" className={cx('grid items-start gap-4 border-t border-line px-5 py-4 max-md:grid-cols-1', cols)}>
      {num ? <RowNum>{num}</RowNum> : <span />}
      <span className="flex flex-col gap-2">
        <span className="h-3.5 w-[70%] rounded-tag bg-surface-2" />
        <span className="h-3 w-[45%] rounded-tag bg-surface-2" />
        <span className="text-small text-muted">Loading details · 6 at a time</span>
      </span>
    </div>
  );
}

// ---------- filters ----------

export const congressLabel = (c: number) => `${ordinal(c)} (${congressFirstYear(c)}–${congressFirstYear(c) + 2})`;

// The Congress choice of a list that takes ?congress=. A change keeps the other filters,
// drops the paging and leaves the scroll where it is; the current Congress is left out of
// the address. `congress` is the one the page shows: the address can name one before
// `first` or after today's, which then joins the options.
export function CongressPicker({ congress, first = FIRST_CONGRESS, className }: { congress: number; first?: number; className?: string }) {
  const nav = useNavigator();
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
        const params = Object.fromEntries(sp);
        delete params.offset;
        delete params.page;
        nav.push(withParams(pathname, { ...params, congress: Number(c) === currentCongress() ? '' : c }), { scroll: false });
      }}
    />
  );
}

// A list's filters above it: the ones always showing, what is on (chips), then "More
// filters", which opens the rest in place. It starts closed and only its button toggles it;
// the panel stays mounted, so what is typed in it is kept. `count` is how many of the
// settings inside aren't their default.
export function MoreFilters({ shown, summary, count = 0, children }: { shown: ReactNode; summary?: ReactNode; count?: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col items-start gap-4">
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
export function FilterChips({ chips, clear, aside, className, keep }: { chips: { label: string; href: string }[]; clear?: ReactNode; aside?: ReactNode; className?: string; keep?: Keep }) {
  if (!chips.length && !clear && !aside) return null;
  return (
    <div className={cx('flex flex-wrap items-center gap-2 text-control', className)}>
      {chips.length > 0 && <span className="text-muted">Filtered by</span>}
      {chips.map((c) => (
        <Link
          key={c.label}
          href={c.href}
          aria-label={`Remove filter ${c.label}`}
          scroll={false}
          onClick={keepOnClick(keep)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line-strong bg-surface pr-2.5 pl-3.5 text-small text-ink hover:bg-surface-2 hover:no-underline focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent"
        >
          {c.label}
          <svg viewBox="0 0 14 14" aria-hidden="true" className="size-3.5 fill-none stroke-muted stroke-[1.5] [stroke-linecap:round]">
            <path d="M4 4l6 6M10 4l-6 6" />
          </svg>
        </Link>
      ))}
      {clear}
      {aside && <span className="ml-auto">{aside}</span>}
    </div>
  );
}

// ---------- charts and figures ----------

// A chart in a card: title, blurb, legend on the right, optional "Hide chart".
export function ChartCard({
  title,
  blurb,
  legend,
  hideable = false,
  children,
  className,
}: {
  title: ReactNode;
  blurb?: ReactNode;
  legend?: ReactNode;
  hideable?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const [hidden, setHidden] = useState(false);
  return (
    <Panel className={cx('flex flex-col gap-3.5', className)}>
      <PanelHead
        title={title}
        blurb={blurb}
        aside={
          (legend || hideable) && (
            <>
              {!hidden && legend}
              {hideable && (
                <Button variant="quiet" onPress={() => setHidden((h) => !h)} aria-expanded={!hidden}>
                  {hidden ? 'Show chart' : 'Hide chart'}
                </Button>
              )}
            </>
          )
        }
      />
      {!hidden && children}
    </Panel>
  );
}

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

// Legend swatches: dot, square or diamond, colored by a CSS variable (var(--c-D)).
export function LegendItems({ items }: { items: { label: ReactNode; color: string; shape?: 'dot' | 'square' | 'diamond' | 'ring' }[] }) {
  return (
    <span className="flex flex-wrap gap-4 text-small text-muted">
      {items.map((it, i) => (
        <span key={i} className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cx(
              'inline-block size-2.5',
              it.shape === 'square' && 'rounded-[2px]',
              it.shape === 'diamond' && 'size-2 rotate-45 rounded-[1px]',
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
    <div className="rounded-control border border-dashed border-line-strong bg-bg px-4 py-6 text-center text-control text-muted">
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

// Big numbers in tiles (Senate vote totals, committee counts). A tile with href is a link.
export function StatTiles({ tiles }: { tiles: { n: ReactNode; label: ReactNode; tone?: 'yes' | 'no' | 'muted' | 'ink'; href?: string }[] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3">
      {tiles.map((t, i) => {
        const inner = (
          <>
            <span className={cx('num text-figure', t.tone === 'yes' ? 'text-yes' : t.tone === 'no' ? 'text-no' : t.tone === 'muted' ? 'text-muted' : 'text-ink')}>{t.n}</span>
            <span className="text-control text-muted">{t.label}</span>
          </>
        );
        const cls = 'flex flex-col gap-0.5 rounded-card border border-line bg-surface px-5 py-4';
        return t.href ? (
          <Link key={i} href={t.href} className={cx(cls, 'hover:border-accent hover:no-underline')}>
            {inner}
          </Link>
        ) : (
          <div key={i} className={cls}>
            {inner}
          </div>
        );
      })}
    </div>
  );
}

// A definition list of facts in a card row (nomination: Received, Organization, ...).
export function FactList({ facts }: { facts: { k: string; v: ReactNode }[] }) {
  const shown = facts.filter((f) => f.v || f.v === 0);
  if (!shown.length) return null;
  return (
    <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-px overflow-hidden rounded-card border border-line bg-line">
      {shown.map((f) => (
        <div key={f.k} className="flex flex-col gap-1 bg-surface px-5 py-3.5">
          <dt className="text-label tracking-caps text-muted uppercase">{f.k}</dt>
          <dd className="m-0 text-body text-ink">{f.v}</dd>
        </div>
      ))}
    </dl>
  );
}

// Progress strip of dots (bill, treaty): done stages in accent, the final one in success.
export function ProgressStrip({ steps, label = 'Progress' }: { steps: { label: string; date?: string; done: boolean; final?: boolean; halted?: boolean }[]; label?: string }) {
  return (
    // Three to a row on a phone, where a longer strip's labels would run into each other.
    <ol
      aria-label={label}
      className="m-0 grid list-none grid-cols-3 gap-x-2 gap-y-4 rounded-card border border-line bg-surface px-4 py-5 text-center md:grid-cols-(--strip)"
      style={{ '--strip': `repeat(${steps.length}, minmax(0, 1fr))` } as React.CSSProperties}
    >
      {steps.map((s, i) => (
        <li key={i} className={cx('flex flex-col items-center gap-1.5 text-small', s.done ? 'font-semibold text-ink' : 'text-muted')}>
          <span
            aria-hidden="true"
            className={cx(
              'size-4 rounded-full border-2',
              s.halted ? 'border-danger bg-danger' : s.done ? (s.final ? 'border-success bg-success' : 'border-accent bg-accent') : 'border-line-strong bg-surface',
            )}
          />
          <span>
            {s.label}
            <span className="sr-only">{s.done ? ' (done)' : ' (not yet)'}</span>
          </span>
          {s.date && <span className="num font-normal text-muted">{s.date}</span>}
        </li>
      ))}
    </ol>
  );
}
