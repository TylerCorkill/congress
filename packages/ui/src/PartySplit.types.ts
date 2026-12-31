import type { PartyKey } from '@congress/core/format';

// PartySplit props on every platform (PartySplit.tsx / PartySplit.native.tsx) and the order
// both draw in.
export type PartySplitProps = {
  /** Members of each party; a missing one is 0. */
  counts: Partial<Record<PartyKey, number>>;
  /** Web only (Tailwind classes). */
  className?: string;
};

/** The bar's order: Democrats, Independents, Republicans. */
const BAR_ORDER: PartyKey[] = ['D', 'I', 'R'];

/** The parties with anyone in them: the bar's segments, and the rows largest first (ties in the bar's order). */
export function partySplit(counts: PartySplitProps['counts']) {
  const bar = BAR_ORDER.map((party) => ({ party, count: counts[party] ?? 0 })).filter((p) => p.count > 0);
  return { bar, rows: [...bar].sort((a, b) => b.count - a.count) };
}
