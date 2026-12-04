import { Fragment, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSubList } from '@congress/core/browse/details';
import { listRows, type RowConfig, type RowMeta, type RowModel } from '@congress/core/browse/rows';
import { useDemoKey, type AppDispatch } from '@congress/core/store';
import { Empty, Loading, Pagination } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { ErrorBox } from '~/components/common';
import { Tags, useGo } from './kit';

// A Browse list's rows on native (the web's ItemList in components/browse/common.tsx):
// each row is one accessible link (its label sums the row up), testID collection-row.

const metaText = (meta: RowMeta) => (typeof meta === 'string' ? meta : meta.map((line) => line.map((r) => (typeof r === 'string' ? r : r.bold)).join('')).join('\n'));

/** A row's text for screen readers: "H.Amdt. 12, Adopted: purpose. Jan 3, 2025 · Agreed to". */
export const rowLabel = (r: RowModel) =>
  [[r.num, ...(r.side || []).map((x) => x.label).filter(Boolean)].filter(Boolean).join(', '), r.title || r.fallback || 'Untitled', r.meta ? metaText(r.meta) : '']
    .filter(Boolean)
    .join('. ');

function Meta({ meta }: { meta: RowMeta }) {
  if (typeof meta === 'string')
    return (
      <Text token="small" tone="muted">
        {meta}
      </Text>
    );
  return (
    <Text token="small" tone="muted">
      {meta.map((line, i) => (
        <Fragment key={i}>
          {i > 0 && '\n'}
          {line.map((run, j) =>
            typeof run === 'string' ? (
              run
            ) : (
              <Text key={j} token="small" weight={700} tone="muted">
                {run.bold}
              </Text>
            ),
          )}
        </Fragment>
      ))}
    </Text>
  );
}

/** One results row: number + status tags, title, meta. A link when it has an href. */
export function RowView({ r, pending, first }: { r: RowModel; pending?: boolean; first?: boolean }) {
  const t = useTheme();
  const go = useGo();
  const border = { borderTopWidth: first ? 0 : 1, borderColor: t.colors.border, paddingHorizontal: t.spacing.card, paddingVertical: 14, gap: 4 };
  if (pending && !r.title)
    return (
      <View accessible accessibilityLabel={`${r.num || 'Row'}: loading details`} accessibilityState={{ busy: true }} style={border} testID="collection-row">
        <Text token="body" weight={700} tone="accent" num>
          {r.num}
        </Text>
        <View style={{ height: 12, width: '70%', borderRadius: t.radii.tag, backgroundColor: t.colors.surface2 }} />
        <View style={{ height: 10, width: '45%', borderRadius: t.radii.tag, backgroundColor: t.colors.surface2 }} />
        <Text token="small" tone="muted">
          Loading details · 6 at a time
        </Text>
      </View>
    );
  const side = r.side?.some((x) => x.label);
  return (
    <Pressable
      testID="collection-row"
      accessibilityRole={r.href ? 'link' : undefined}
      accessibilityLabel={rowLabel(r)}
      disabled={!r.href}
      onPress={() => go(r.href)}
      style={({ pressed }) => [border, { backgroundColor: pressed ? t.colors.surface2 : 'transparent' }]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        {r.num ? (
          <Text token="body" weight={700} tone="accent" num style={{ flexShrink: 1 }}>
            {r.num}
          </Text>
        ) : null}
        {side && (
          <View style={{ marginLeft: 'auto', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6 }}>
            <Tags tags={r.side} />
          </View>
        )}
      </View>
      <Text weight={500} tone={r.title ? 'text' : 'muted'}>
        {r.title || r.fallback || 'Untitled'}
      </Text>
      {r.meta ? <Meta meta={r.meta} /> : null}
    </Pressable>
  );
}

/** The rows of a sub-list (not virtualized: these sit inside a detail screen's scroll view). */
export function ItemList<T, D>({ items, cfg, details, empty = 'Nothing found.', banner }: { items: T[]; cfg: RowConfig<T, D>; details: Map<string, D | null>; empty?: string; banner?: ReactNode }) {
  const demoKey = useDemoKey();
  const shown = listRows(items, cfg, details, demoKey);
  return (
    <View>
      {banner}
      {shown.length ? (
        shown.map(({ k, r, pending }, i) => <RowView key={k} r={r} pending={pending} first={i === 0} />)
      ) : (
        <Empty>
          {/* v8 ignore next -- this list is never filtered here, so it is empty only when there are no items */}
          {items.length ? 'Nothing on this page matches.' : empty}
        </Empty>
      )}
    </View>
  );
}

/** One page of a congress.gov sub-list with a pager; oldest-first lists page back from the end (Newer / Older). */
export function SubList<T, D>(props: {
  fetchPage: (dispatch: AppDispatch, offset: number, limit: number) => Promise<{ items: T[]; total: number }>;
  cfg: RowConfig<T, D>;
  oldestFirst?: boolean;
  offset: number;
  hrefFor: (o: number) => string;
  deps: unknown[];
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
