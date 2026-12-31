import { View } from 'react-native';
import { useSubList } from '@congress/core/browse/details';
import { listRows, recordOf, type RowConfig } from '@congress/core/browse/rows';
import { useDemoKey, type AppDispatch } from '@congress/core/store';
import { Empty, Loading, Pagination, RecordList } from '@congress/ui';
import { useTheme } from '@congress/ui/native';
import { ErrorBox } from '~/components/common';

// Records as a plain list: what the record screens' sub-lists draw (the web's ItemList in
// components/browse/common.tsx). A collection's own screen takes its rows, filtered, from
// useCollectionView. Stacked: these sit in panels, too narrow for columns.

export function ItemList<T, D>({ items, cfg, details, empty = 'Nothing found.' }: { items: T[]; cfg: RowConfig<T, D>; details: Map<string, D | null>; empty?: string }) {
  const t = useTheme();
  const demoKey = useDemoKey();
  const records = listRows(items, cfg, details, demoKey).map(recordOf);
  return <View style={{ paddingHorizontal: t.spacing.group }}>{records.length ? <RecordList records={records} stacked /> : <Empty>{empty}</Empty>}</View>;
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
}) {
  const { q, items, details, total, pageSize, paged, pagerLabels } = useSubList(props);
  if (q.loading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} />;
  return (
    <>
      <ItemList items={items} cfg={props.cfg} details={details} empty={props.empty} />
      {paged && <Pagination offset={props.offset} size={pageSize} total={total} hrefFor={props.hrefFor} numbered={!props.oldestFirst} labels={pagerLabels} />}
    </>
  );
}
