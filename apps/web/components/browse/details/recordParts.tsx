'use client';

import type { ReactNode } from 'react';
import { clip, day, join, legLabel, ordinal } from '@congress/core/format';
import { apiHref, collectionHref, legHref } from '@congress/core/routes';
import { sectionOfCollection } from '@congress/core/sections';
import { Empty } from '../../ui';
import { Panel, type Crumb, type LinkedItem } from '../../page';

// Pieces shared by the Committees and Record detail pages (#4 record-detail template).

// "Committees / Reports / 119th Congress / H. Rept. 119-12": the section, then the
// collection's tab (skipped when it has the section's own name), then the rest.
export function sectionCrumbs(colKey: string, rest: Crumb[]): Crumb[] {
  const s = sectionOfCollection(colKey);
  if (!s) return rest;
  const tab = s.tabs.find((t) => t.collection === colKey);
  return [[s.name, s.tabs[0].href], ...(tab && tab.label !== s.name ? ([[tab.label, tab.href]] as Crumb[]) : []), ...rest];
}
export const congressCrumb = (colKey: string, congress: number): Crumb => [`${ordinal(congress)} Congress`, collectionHref(colKey, { congress })];

// A linked-record label with a muted second line.
export const withSub = (label: ReactNode, sub?: ReactNode) =>
  sub ? (
    <>
      {label}
      <span className="block text-small text-muted">{sub}</span>
    </>
  ) : (
    label
  );

type CommitteeRef = { url?: string; name?: string; systemCode?: string; chamber?: string; referralDate?: string; activities?: { name?: string; date?: string }[] };
export const committeeItems = (list: CommitteeRef[] = []): LinkedItem[] =>
  list.map((c) => ({
    href: apiHref(c.url),
    label: withSub(
      c.name || String(c.systemCode || '').toUpperCase(),
      join(c.chamber, c.referralDate && `referred ${day(c.referralDate)}`, ...(c.activities || []).map((a) => `${a.name} · ${day(a.date)}`)),
    ),
  }));

type LegRef = { url?: string; congress?: number; type?: string; number?: string | number; title?: string };
export const legItems = (list: LegRef[] = []): LinkedItem[] =>
  list.map((b) => ({
    href: apiHref(b.url) || legHref(b.congress, b.type, b.number),
    label: withSub(legLabel(b.type, b.number), join(b.title && clip(b.title, 90), b.congress && `${ordinal(b.congress)} Congress`)),
  }));

export const treatyItems = (list: { url?: string; congress?: number; number?: number | string; part?: string }[] = []): LinkedItem[] =>
  list.map((x) => ({ href: apiHref(x.url), label: `Treaty Doc. ${x.congress}-${x.number}${x.part || ''}` }));

// Shown when a record has nothing for the main column.
export const NothingPublished = ({ what = 'No documents have been published for this record yet.' }: { what?: string }) => (
  <Panel>
    <Empty>{what}</Empty>
  </Panel>
);
