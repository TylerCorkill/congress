'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { AppDispatch } from '@/store/store';
import { useAppDispatch, useDemoKey } from '@/store/hooks';
import { usePooledDetails } from '@/lib/fetching';
import { amdtLabel, day, join, label, lc, legLabel, ordinal, clip } from '@/lib/format';
import { apiHref, legHref, memberHref } from '@/lib/routes';
import type { PillTone } from '@congress/ui';
import { Empty, Grid, LinkCard, Party, Pill } from '../ui';

// One list row on a Browse page.
export type RowModel = {
  href?: string | null;
  num: ReactNode;
  title?: string | null;
  fallback?: string | null;
  meta?: ReactNode;
  side?: ReactNode;
  // Extra text the "Filter this page" box should match (meta that isn't a string).
  search?: (string | null | undefined)[];
};

// How a list's rows render, and (optionally) how to fetch each row's detail
// record when the list endpoint returns only IDs.
export type RowConfig<T, D = unknown> = {
  row: (item: T, detail?: D | null) => RowModel;
  enrich?: (item: T) => ((dispatch: AppDispatch) => Promise<D>) | null;
  keyOf?: (item: T, i: number) => string;
};

const rowText = (r: RowModel) =>
  lc([typeof r.num === 'string' ? r.num : '', r.title || r.fallback, typeof r.meta === 'string' ? r.meta : '', ...(r.search || [])].join(' '));

// Fetch each row's detail (6 at a time; skipped on the DEMO_KEY). Returns the map.
export function useRowDetails<T, D>(items: T[], cfg: RowConfig<T, D>): Map<string, D | null> {
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const keyOf = (it: T) => (cfg.enrich?.(it) ? keyFor(cfg, it, items.indexOf(it)) : null);
  return usePooledDetails(
    items,
    keyOf,
    (it) => {
      const load = cfg.enrich?.(it);
      if (!load) throw new Error('No detail');
      return load(dispatch);
    },
    !!cfg.enrich && !demoKey,
  );
}
export const keyFor = <T, D>(cfg: RowConfig<T, D>, it: T, i: number) => (cfg.keyOf ? cfg.keyOf(it, i) : String(i));

export function ItemList<T, D>({
  items,
  cfg,
  details,
  filter = '',
  empty = 'Nothing found.',
}: {
  items: T[];
  cfg: RowConfig<T, D>;
  details: Map<string, D | null>;
  filter?: string;
  empty?: string;
}) {
  const demoKey = useDemoKey();
  const needle = lc(filter).trim();
  const rows = items.map((it, i) => {
    const k = keyFor(cfg, it, i);
    const pending = !!cfg.enrich?.(it) && !demoKey && !details.has(k);
    return { k, r: cfg.row(it, details.get(k)), pending };
  });
  const shown = needle ? rows.filter(({ r }) => rowText(r).includes(needle)) : rows;
  if (!shown.length) return <Empty>{items.length ? 'Nothing on this page matches.' : empty}</Empty>;
  return (
    <ul>
      {shown.map(({ k, r, pending }) => {
        const title = r.title ? r.title : pending ? <span className="text-muted">Loading…</span> : r.fallback || 'Untitled';
        const a = (cls: string, body: ReactNode) =>
          r.href ? (
            <Link className={cls} href={r.href}>
              {body}
            </Link>
          ) : (
            <span className={cls}>{body}</span>
          );
        return (
          <li key={k} className="bill-item doc-item">
            {a('bill-num', r.num)}
            <div>
              {a('bill-title', title)}
              {r.meta && <div className="mt-[3px] text-small text-muted">{r.meta}</div>}
            </div>
            <div className="flex items-center gap-1.5">{r.side}</div>
          </li>
        );
      })}
    </ul>
  );
}

// ---------- shared row/card pieces ----------

export const LatestLine = ({ a }: { a?: { actionDate?: string; text?: string } | null }) =>
  a?.text ? (
    <>
      <b>{day(a.actionDate)}</b> · {a.text}
    </>
  ) : null;

export const Lines = ({ children }: { children: ReactNode[] }) => {
  const parts = children.filter(Boolean);
  return (
    <>
      {parts.map((p, i) => (
        <span key={i}>
          {i > 0 && <br />}
          {p}
        </span>
      ))}
    </>
  );
};

type CommitteeRef = { url?: string; name?: string; systemCode?: string; chamber?: string; referralDate?: string; activities?: { name?: string; date?: string }[] };
export function CommitteeCards({ list = [] }: { list?: CommitteeRef[] }) {
  return (
    <Grid>
      {list.map((c, i) => (
        <LinkCard
          key={`${c.systemCode}-${i}`}
          href={apiHref(c.url)}
          name={c.name || String(c.systemCode || '').toUpperCase()}
          sub={[join(c.chamber, c.referralDate && `referred ${day(c.referralDate)}`), ...(c.activities || []).map((a) => `${a.name} · ${day(a.date)}`)]}
        />
      ))}
    </Grid>
  );
}

type LegRef = { url?: string; congress?: number; type?: string; number?: string | number; title?: string };
export function LegCards({ list = [] }: { list?: LegRef[] }) {
  return (
    <Grid>
      {list.map((b, i) => (
        <LinkCard
          key={`${b.type}-${b.number}-${i}`}
          href={apiHref(b.url) || legHref(b.congress, b.type, b.number)}
          name={legLabel(b.type, b.number)}
          sub={[b.title && clip(b.title, 120), b.congress && `${ordinal(b.congress)} Congress`]}
        />
      ))}
    </Grid>
  );
}

type PersonRef = { bioguideId?: string; fullName?: string; firstName?: string; lastName?: string; state?: string; district?: number; party?: string; sponsorshipDate?: string; sponsorshipWithdrawnDate?: string };
export function MemberCards({ list = [] }: { list?: PersonRef[] }) {
  return (
    <Grid>
      {list.map((c, i) => (
        <LinkCard
          key={`${c.bioguideId}-${i}`}
          href={memberHref(c.bioguideId)}
          name={String(c.fullName || `${c.firstName} ${c.lastName}`).replace(/\s*\[.*\]$/, '')}
          sub={join(
            c.state && `${c.state}${c.district ? '-' + c.district : ''}`,
            c.sponsorshipWithdrawnDate ? `withdrew ${day(c.sponsorshipWithdrawnDate)}` : c.sponsorshipDate && `joined ${day(c.sponsorshipDate)}`,
          )}
          lead={<Party party={c.party} />}
        />
      ))}
    </Grid>
  );
}

// ---------- status helpers ----------

export function nominationStatus(n: { latestAction?: { text?: string } | null }): [string, PillTone] {
  const t = n.latestAction?.text || '';
  if (/confirmed/i.test(t)) return ['Confirmed', 'law'];
  if (/withdraw/i.test(t)) return ['Withdrawn', 'bad'];
  if (/returned to the president/i.test(t)) return ['Returned', 'bad'];
  if (/rejected|failed/i.test(t)) return ['Rejected', 'bad'];
  if (/reported|placed on .*calendar|discharged/i.test(t)) return ['On calendar', 'passed'];
  return ['In committee', 'neutral'];
}
export const nominationId = (n: { url?: string; number?: number | string; partNumber?: string | number }) =>
  String(n.url || '').match(/nomination\/\d+\/([^?/]+)/)?.[1] || `${n.number}${Number(n.partNumber) ? '-' + Number(n.partNumber) : ''}`;
export const MeetingStatusPill = ({ s }: { s?: string }) => <Pill tone={/cancel|postpone/i.test(s || '') ? 'bad' : /resched/i.test(s || '') ? 'president' : 'neutral'}>{s}</Pill>;
export const amendmentOutcome = (text = ''): [string, PillTone] | null =>
  /not agreed|failed|rejected|tabled|fell|ruled out of order|withdrawn/i.test(text) ? ['Rejected', 'bad'] : /agreed to|adopted/i.test(text) ? ['Adopted', 'law'] : null;
export const cmteNames = (list?: { name?: string }[]) => (list || []).map((c) => c.name).filter(Boolean).join(', ');
export const voteResultCls = (r?: string): PillTone => (/pass|agreed/i.test(r || '') ? 'law' : /fail/i.test(r || '') ? 'bad' : 'neutral');

export { amdtLabel, label };
