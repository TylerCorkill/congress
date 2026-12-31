import { useState } from 'react';
import { View } from 'react-native';
import { useSubList } from '@congress/core/browse/details';
import { listRows, recordOf, type RowConfig } from '@congress/core/browse/rows';
import { useDemoKey, type AppDispatch } from '@congress/core/store';
import { Empty, LoadingRows, Pager, RecordList } from '@congress/ui';
import { Text } from '@congress/ui/native';
import { Failed } from './kit';

// Records as a plain list: what the record screens' sub-lists draw (the web's ItemList in
// components/browse/common.tsx). A collection's own screen takes its rows, filtered, from
// useCollectionView. Stacked: these sit in panels, too narrow for columns.

export function ItemList<T, D>({ items, cfg, details, empty = 'Nothing found.' }: { items: T[]; cfg: RowConfig<T, D>; details: Map<string, D | null>; empty?: string }) {
  const demoKey = useDemoKey();
  const records = listRows(items, cfg, details, demoKey).map(recordOf);
  return records.length ? <RecordList records={records} stacked /> : <Empty>{empty}</Empty>;
}

/** One page of a congress.gov sub-list with a pager; oldest-first lists page back from the end (Newer / Older). */
export function SubList<T, D>(props: {
  fetchPage: (dispatch: AppDispatch, offset: number, limit: number) => Promise<{ items: T[]; total: number }>;
  cfg: RowConfig<T, D>;
  oldestFirst?: boolean;
  offset: number;
  hrefFor: (o: number) => string;
  deps: unknown[];
  refresh?: number;
  empty: string;
  /** For a list that is its section's whole body: with no rows, a plain line at the left rather
   *  than the empty box, saying this when the offset is past the last row and `empty` otherwise. */
  past?: string;
}) {
  // "Try again" loads the page again, like a refresh.
  const [retries, setRetries] = useState(0);
  const { q, items, details, total, pageSize, pagerLabels } = useSubList({ ...props, refresh: (props.refresh ?? 0) + retries });
  if (q.loading) return <LoadingRows label="Loading…" />;
  if (q.error) return <Failed error={q.error} onRetry={() => setRetries((n) => n + 1)} />;
  return (
    <View style={{ gap: 16 }}>
      {props.past && !items.length ? <Text tone="muted">{total ? props.past : props.empty}</Text> : <ItemList items={items} cfg={props.cfg} details={details} empty={props.empty} />}
      {/* draws nothing when the list fits one page; past the end it leads back */}
      <Pager offset={props.offset} size={pageSize} total={total} hrefFor={props.hrefFor} labels={pagerLabels} />
    </View>
  );
}
