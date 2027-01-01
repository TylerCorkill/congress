'use client';

import { useGetBillsByCongressQuery, useGetLawsByCongressQuery } from '@congress/api/generated';
import { currentCongress, ordinal } from '../format';

// "This Congress so far": how many bills a Congress has seen and how many became law, from
// the totals of two one-row lists. congress.gov's lists can't be asked for any other stage,
// and counting those takes the whole-Congress build. The web draws it over the Bills list;
// the phone app uses the same hook.

export type CongressCounts = { title: string; counts: { label: string; value: number }[] };

type Total = { currentData?: { pagination?: { count?: number } }; isFetching: boolean; isError: boolean; isUninitialized: boolean };
const settled = (q: Total) => !q.isUninitialized && (!q.isFetching || !!q.currentData);
const totalOf = (q: Total) => (q.isError ? undefined : q.currentData?.pagination?.count);

/** Null until both requests settle, when there is nothing to show, and with `skip`. */
export function useCongressCounts(congress: number, { skip = false }: { skip?: boolean } = {}): CongressCounts | null {
  const bills = useGetBillsByCongressQuery({ congress, limit: 1 }, { skip });
  const laws = useGetLawsByCongressQuery({ congress, limit: 1 }, { skip });
  if (skip || !settled(bills) || !settled(laws)) return null;
  const introduced = totalOf(bills);
  // no bills yet: a Congress that has only just begun
  if (introduced === 0) return null;
  const counts = [
    { label: 'Introduced', value: introduced },
    { label: 'Became law', value: totalOf(laws) },
  ].filter((c): c is { label: string; value: number } => c.value !== undefined);
  if (!counts.length) return null;
  return { title: congress === currentCongress() ? 'This Congress so far' : `The ${ordinal(congress)} Congress`, counts };
}
