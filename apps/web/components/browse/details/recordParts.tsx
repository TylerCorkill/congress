'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Fact, RecordGroup, RecordLink } from '@congress/core/browse/details';
import { Empty } from '../../ui';
import { Panel, type LinkedGroup, type LinkedItem } from '../../page';

// Pieces shared by the Browse detail pages (#4 record-detail template). Their data
// (crumbs, facts, linked records) comes from the @congress/core/browse hooks.

export { congressCrumb, sectionCrumbs } from '@congress/core/browse/details';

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

// Core's linked records (label, sub line, href) as LinkedRecords items.
export const linkedItem = (x: RecordLink): LinkedItem => ({ href: x.href, label: withSub(x.label, x.sub) });
export const linkedGroups = (groups: RecordGroup[]): LinkedGroup[] => groups.map((g) => ({ section: g.section, items: g.items.map(linkedItem) }));

// Core's facts as FactList items (a fact with href is a link).
export const factItems = (facts: Fact[]) => facts.map((f) => ({ k: f.k, v: f.href && f.v ? <Link href={f.href}>{f.v}</Link> : f.v }));

// Shown when a record has nothing for the main column.
export const NothingPublished = ({ what = 'No documents have been published for this record yet.' }: { what?: string }) => (
  <Panel>
    <Empty>{what}</Empty>
  </Panel>
);
