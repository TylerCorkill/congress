import type { ReactElement, ReactNode } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import type { CommitteeColumn, MeetingDay } from '@congress/core/browse/groups';
import { recordOf, type ListRow } from '@congress/core/browse/rows';
import { useNavigator } from '@congress/core/nav';
import type { ListRecord } from '@congress/ui';
import { MIN_TOUCH, Text, useFocusRing, useTheme } from '@congress/ui/native';

// The collections that aren't a plain record list (committees, meetings, bill summaries,
// Congresses). Core does the grouping; this draws it as items of the screen's one list, a
// heading or a row of cells each, so the list stays virtualized.

/** One item of the list. `ids` are the records and headings in it, to find a place again after a rotation. */
export type LayoutItem = { key: string; ids: string[]; render: (dim: StyleProp<ViewStyle>) => ReactElement };

type Token = 'item' | 'panel';

// A title that is a link at least 44pt tall, or plain words for a record with no page.
function Title({ record, token, indent }: { record: ListRecord; token: Token | 'body'; indent?: boolean }) {
  const t = useTheme();
  const nav = useNavigator();
  const focus = useFocusRing();
  const pad = Math.max(0, Math.ceil((MIN_TOUCH - (t.text(token).lineHeight as number)) / 2));
  const words = (pressed: boolean) => (
    <Text token={token} family="serif" style={[indent && { paddingLeft: 20 }, pressed && { textDecorationLine: 'underline' }]}>
      {record.title}
    </Text>
  );
  const { href } = record;
  if (!href)
    return (
      <View testID={record.testID} style={{ paddingVertical: pad }}>
        {words(false)}
      </View>
    );
  return (
    <Pressable testID={record.testID} accessibilityRole="link" onPress={() => nav.push(href)} {...focus.handlers} style={[{ minHeight: MIN_TOUCH, justifyContent: 'center', paddingVertical: pad }, focus.ring]}>
      {({ pressed }) => words(pressed)}
    </Pressable>
  );
}

function Heading({ children, token, rule, style }: { children: ReactNode; token: 'section' | 'panel'; rule: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ paddingTop: 16, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: rule }, style]}>
      <Text token={token} family="serif" accessibilityRole="header">
        {children}
      </Text>
    </View>
  );
}

// Cells side by side; a short last row keeps the columns' width.
function Cells({ cells, columns, gap, style }: { cells: ReactElement[]; columns: number; gap: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'flex-start', columnGap: gap }, style]}>
      {cells.map((cell, i) => (
        // by place: a list that moved between two requests can give a record twice
        <View key={i} style={{ flex: 1, minWidth: 0 }}>
          {cell}
        </View>
      ))}
      {Array.from({ length: columns - cells.length }, (_, i) => (
        <View key={cells.length + i} style={{ flex: 1 }} />
      ))}
    </View>
  );
}

const chunks = <T,>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

// ---------- committees ----------

function Committee({ row, indented }: { row: ListRow; indented?: boolean }) {
  const t = useTheme();
  const r = recordOf(row);
  return (
    <View role="listitem" style={{ borderBottomWidth: 1, borderBottomColor: t.colors.border }}>
      <Title record={r} token={indented ? 'body' : 'item'} indent={indented} />
      {/* One listed on its own says whose it is; under its parent that goes without saying. */}
      {!indented && r.meta ? (
        <Text tone="muted" style={{ paddingBottom: 11 }}>
          {r.meta}
        </Text>
      ) : null}
    </View>
  );
}

function committeeItems(columns: CommitteeColumn[], across: boolean, rule: string): LayoutItem[] {
  const count = across ? 2 : 1;
  return columns.flatMap((c) => [
    { key: `h:${c.chamber}`, ids: [`h:${c.chamber}`], render: () => <Heading token="section" rule={rule}>{c.chamber}</Heading> },
    ...chunks(c.entries, count).map((entries) => ({
      key: entries[0]!.row.k,
      ids: entries.flatMap((e) => [e.row.k, ...e.subcommittees.map((s) => s.k)]),
      render: (dim: StyleProp<ViewStyle>) => (
        <Cells
          columns={count}
          gap={32}
          style={dim}
          cells={entries.map((e) => (
            <View key={e.row.k}>
              <Committee row={e.row} />
              {e.subcommittees.map((s) => (
                <Committee key={s.k} row={s} indented />
              ))}
            </View>
          ))}
        />
      ),
    })),
  ]);
}

// ---------- meetings ----------

/** A committee meeting without its day: the time, then the title, committee, and type or that it's off. */
export function MeetingRow({ record: r, style }: { record: ListRecord; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View role="listitem" style={[{ paddingVertical: 16, borderTopWidth: 1, borderTopColor: t.colors.border, gap: 4 }, style]}>
      {r.number ? (
        <Text weight={700} num>
          {r.number}
        </Text>
      ) : null}
      <Title record={r} token="item" />
      {r.meta ? <Text tone="muted">{r.meta}</Text> : null}
      {r.status ? <Text>{r.status}</Text> : null}
    </View>
  );
}

const meetingItems = (days: MeetingDay[], rule: string): LayoutItem[] =>
  days.flatMap((d) => [
    {
      key: `h:${d.key}`,
      ids: [`h:${d.key}`],
      render: () => (
        <Heading token="panel" rule={rule} style={{ borderBottomWidth: 0 }}>
          {d.heading}
        </Heading>
      ),
    },
    ...d.rows.map((row) => ({ key: row.k, ids: [row.k], render: (dim: StyleProp<ViewStyle>) => <MeetingRow record={recordOf(row)} style={dim} /> })),
  ]);

// ---------- bill summaries and Congresses ----------

function Summary({ record: r }: { record: ListRecord }) {
  const t = useTheme();
  return (
    <View role="listitem" style={{ borderTopWidth: 1, borderTopColor: t.colors.text, paddingTop: 18, gap: 10 }}>
      <Title record={r} token="panel" />
      {r.meta ? (
        <Text token="reading" family="serif">
          {r.meta}
        </Text>
      ) : null}
      <View>
        <Text tone="muted" num>
          {[r.number, r.date].filter(Boolean).join(', ')}
        </Text>
        {r.status ? <Text tone="muted">{r.status}</Text> : null}
      </View>
    </View>
  );
}

function Congress({ record: r }: { record: ListRecord }) {
  const t = useTheme();
  return (
    <View role="listitem" style={{ borderTopWidth: 1, borderTopColor: t.colors.text, paddingTop: 14 }}>
      <Title record={r} token="panel" />
      <Text tone="muted" num>
        {r.number}
      </Text>
      {r.meta ? <Text tone="muted">{r.meta}</Text> : null}
      {r.status ? <Text weight={700}>{r.status}</Text> : null}
    </View>
  );
}

const cardItems = (records: ListRecord[], Card: typeof Summary, count: number, gap: number, below: number): LayoutItem[] =>
  chunks(records, count).map((row) => ({
    key: row[0]!.key,
    ids: row.map((r) => r.key),
    render: (dim) => <Cells columns={count} gap={gap} style={[{ paddingBottom: below }, dim]} cells={row.map((r) => <Card key={r.key} record={r} />)} />,
  }));

/**
 * The list's items for a collection with a layout of its own; null for one that is a plain
 * record list (meetings too with the demo key, which has no days to group by). `across`:
 * there is room for more than one column.
 */
export function layoutItems(
  colKey: string,
  v: { columns?: CommitteeColumn[]; days?: MeetingDay[]; records: ListRecord[] },
  across: boolean,
  rule: string,
): LayoutItem[] | null {
  if (v.columns) return committeeItems(v.columns, across, rule);
  if (v.days) return meetingItems(v.days, rule);
  if (colKey === 'summaries') return cardItems(v.records, Summary, across ? 2 : 1, 40, 40);
  if (colKey === 'congresses') return cardItems(v.records, Congress, across ? 3 : 1, 32, 34);
  return null;
}
