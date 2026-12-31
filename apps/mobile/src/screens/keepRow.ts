import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { useWindowDimensions, type FlatList, type FlatListProps, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { RELAYOUT_MS } from './kit';

// A virtualized list's place across a change of width (the bill and collection lists).

// A sliver of the row above (its rule) is not the row on screen.
export const VIEWABLE = { viewAreaCoveragePercentThreshold: 5 };

/** How long a row has to stay at the top to count: a rotation lays the rows out again
 * before the app hears the new width, and those are not the reader's rows. */
export const ROW_SETTLE_MS = 250;

/** How long the list has to stop changing size, after a change of width, before the row
 * is no longer followed. */
export const FOLLOW_MS = 1000;

// Which row is at the top, to go back to it when the width changes. With the header still in
// view the offset is left alone, so the heading stays put.
export function useKeepRow<T>(list: RefObject<FlatList<T> | null>, count: number) {
  const { width } = useWindowDimensions();
  const at = useRef({ offset: 0, header: 0, row: 0 });
  const moving = useRef(false);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  // From a change of width until the reader drags the list again, the row stays the one
  // they were on: where a scroll of ours lands says nothing new, and noting it would creep
  // up the list with every rotation.
  const held = useRef(false);
  const quiet = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [onViewableItemsChanged] = useState(() => ({ viewableItems }: Parameters<NonNullable<FlatListProps<unknown>['onViewableItemsChanged']>>[0]) => {
    const first = viewableItems[0]?.index;
    if (held.current || first == null) return;
    clearTimeout(settle.current);
    settle.current = setTimeout(() => (at.current.row = first), ROW_SETTLE_MS);
  });
  // The list can get shorter while a timer runs (a filter, the search, a new page), and
  // FlatList throws on a row it no longer has.
  const rowsNow = useRef(count);
  useEffect(() => {
    rowsNow.current = count;
  });
  const retry = useRef<ReturnType<typeof setTimeout>>(undefined);
  const retried = useRef(false);
  useEffect(
    () => () => {
      clearTimeout(retry.current);
      clearTimeout(settle.current);
      clearTimeout(quiet.current);
    },
    [],
  );
  const toRow = useCallback(
    (index: number) => {
      if (index < rowsNow.current) list.current?.scrollToIndex({ index, animated: false });
    },
    [list],
  );
  // Once more when the list has stopped changing size: only then are the rows above it
  // all measured.
  const follow = useCallback(() => {
    clearTimeout(quiet.current);
    quiet.current = setTimeout(() => {
      moving.current = false;
      retried.current = false;
      toRow(at.current.row);
    }, FOLLOW_MS);
  }, [toRow]);
  const before = useRef(width);
  useEffect(() => {
    if (before.current === width) return;
    before.current = width;
    const { offset, header, row } = at.current;
    if (offset <= header) return;
    moving.current = true;
    clearTimeout(retry.current);
    clearTimeout(settle.current);
    held.current = true;
    const timer = setTimeout(() => {
      retried.current = false;
      toRow(row);
    }, RELAYOUT_MS);
    follow();
    return () => clearTimeout(timer);
  }, [width, toRow, follow]);
  return {
    onViewableItemsChanged,
    // The rows are measured at the new width a few at a time, and the first scroll goes
    // by the old heights: follow the row as they come in.
    onContentSizeChange: () => {
      if (!moving.current) return;
      toRow(at.current.row);
      follow();
    },
    onScrollBeginDrag: () => {
      held.current = false;
      moving.current = false;
      clearTimeout(quiet.current);
    },
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!moving.current) at.current.offset = e.nativeEvent.contentOffset.y;
    },
    onHeaderLayout: (e: LayoutChangeEvent) => {
      if (!moving.current) at.current.header = e.nativeEvent.layout.height;
    },
    // A row not drawn yet: get near it by the rows' average height, then ask once more.
    onScrollToIndexFailed: ({ index, averageItemLength }: { index: number; averageItemLength: number }) => {
      if (retried.current || index >= rowsNow.current) return;
      retried.current = true;
      list.current?.scrollToOffset({ offset: at.current.header + index * averageItemLength, animated: false });
      retry.current = setTimeout(() => toRow(index), RELAYOUT_MS);
    },
  };
}
