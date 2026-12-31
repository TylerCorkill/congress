import { useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { Stack } from 'expo-router';
import { citationSegments } from '@congress/core/citations';
import type { Fact, RecordGroup, Step } from '@congress/core/browse/details';
import { toError, useNow } from '@congress/core/fetching';
import { safeUrl } from '@congress/core/format';
import { useNavigator } from '@congress/core/nav';
import { useDemoKey, useFetchedAt } from '@congress/core/store';
import type { Crumb, Tag } from '@congress/core/ui';
import { Button, Loading, LoadingRows, Notice, Pill, RecordSection } from '@congress/ui';
import { MIN_TOUCH, Screen, Text, useTheme } from '@congress/ui/native';
import { ErrorBox, openExternal } from '~/components/common';
import { ShareButton, useCurrentHref } from '~/share';
import { useSideInsets } from '~/insets';

// Native page building blocks for the Browse screens: the counterparts of
// apps/web/components/page.tsx (Breadcrumbs, DetailHeader, Panel, FactList,
// LinkedRecords, SourceCard, ProgressStrip, StatTiles, ChartCard, KeyRequired, ...),
// drawn from the theme. Their data comes from the @congress/core/browse hooks.

/** Open an href: an app path through the Navigator, an http(s) URL in the browser sheet. */
export function useGo() {
  const nav = useNavigator();
  return (href: string | null | undefined) => {
    if (!href) return;
    if (/^https?:/i.test(href)) openExternal(href);
    else nav.push(href);
  };
}

// ---------- screens ----------

/** A detail screen: header title, a scroll view with pull to refresh (a forced refetch). */
export function DetailScreen({ title, refreshing = false, onRefresh, children }: { title: string; refreshing?: boolean; onRefresh?: () => void; children: ReactNode }) {
  const t = useTheme();
  const sides = useSideInsets();
  const href = useCurrentHref();
  return (
    <Screen style={sides}>
      <Stack.Screen options={{ title, headerRight: () => <ShareButton href={href} title={title} /> }} />
      <ScrollView
        contentContainerStyle={{ padding: t.spacing.card, gap: t.spacing.card, paddingBottom: t.spacing.section * 2 }}
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.colors.accent} /> : undefined}
      >
        {children}
      </ScrollView>
    </Screen>
  );
}

/** Loading / error wrapper for a detail screen's main record (the web's Main). */
export function Main<T>({
  q,
  msg,
  notFound,
  title,
  refreshing,
  onRefresh,
  children,
}: {
  q: { data?: T; error?: unknown; isLoading: boolean };
  msg: string;
  notFound: string;
  title: string;
  refreshing?: boolean;
  onRefresh?: () => void;
  children: (d: T) => ReactNode;
}) {
  return (
    <DetailScreen title={title} refreshing={refreshing} onRefresh={onRefresh}>
      {q.isLoading ? (
        <Panel>
          <Loading msg={msg} />
        </Panel>
      ) : q.error || !q.data ? (
        <Panel>
          <ErrorBox error={q.error || notFound} />
        </Panel>
      ) : (
        children(q.data)
      )}
    </DetailScreen>
  );
}

// ---------- headers ----------

export const Eyebrow = ({ children }: { children: ReactNode }) => (
  <Text token="label" tone="gold" caps>
    {children}
  </Text>
);

/** "Senate / Nominations / 119th Congress / PN12": each crumb with an href is a link. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  const go = useGo();
  return (
    <View accessibilityRole="header" accessibilityLabel={`Breadcrumb: ${items.map(([l]) => l).join(', ')}`} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 }}>
      {items.map(([label, href], i) => {
        const last = i === items.length - 1;
        return (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {i > 0 && (
              <Text token="control" tone="muted" hidden>
                /
              </Text>
            )}
            {href && !last ? (
              <Pressable accessibilityRole="link" onPress={() => go(href)} hitSlop={8} style={{ minHeight: 32, justifyContent: 'center' }}>
                <Text token="control" tone="accent">
                  {label}
                </Text>
              </Pressable>
            ) : (
              <Text token="control" tone={last ? 'text' : 'muted'}>
                {label}
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

/** Status tags (Pill). */
export const Tags = ({ tags }: { tags?: (Tag | null | undefined | false)[] }) => (
  <>
    {(tags || []).filter((x): x is Tag => !!x && !!x.label).map((x, i) => (
      <Pill key={i} tone={x.tone}>
        {x.label}
      </Pill>
    ))}
  </>
);

/** A detail page's header: eyebrow (+ status tags), serif h1, a sub line, actions. */
export function DetailHeader({ eyebrow, status, title, sub, actions }: { eyebrow?: string; status?: ReactNode; title: string; sub?: ReactNode; actions?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: 10 }}>
      {(eyebrow || status) && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
          {status}
        </View>
      )}
      <Text token={t.wide ? 'displaySm' : 'title'} family="serif" accessibilityRole="header" selectable>
        {title}
      </Text>
      {typeof sub === 'string' ? sub ? <Text tone="muted">{sub}</Text> : null : sub}
      {actions && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{actions}</View>}
    </View>
  );
}

/** The record's one outbound link (primary). */
export function OpenOn({ url, label = 'Open on congress.gov' }: { url?: string | null; label?: string }) {
  const href = safeUrl(url);
  if (!href) return null;
  return (
    <Button variant="primary" onPress={() => openExternal(href)} accessibilityHint="Opens outside the app">
      {`${label} \u2197\uFE0E`}
    </Button>
  );
}

// ---------- layout ----------

/** Main column and the rail: side by side on a tablet, the rail after the main column on a phone. */
export function DetailLayout({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  const t = useTheme();
  if (!t.wide) {
    return (
      <View style={{ gap: t.spacing.card }}>
        {children}
        {aside}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.cardLg }}>
      <View style={{ flex: 1, minWidth: 0, gap: t.spacing.cardLg }}>{children}</View>
      {aside && <View style={{ width: 320, gap: t.spacing.card }}>{aside}</View>}
    </View>
  );
}

/** A surface card; padded: the standard inset. */
export function Panel({ children, padded = true, style }: { children: ReactNode; padded?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <View
      style={[
        { backgroundColor: t.colors.surface, borderColor: t.colors.border, borderWidth: 1, borderRadius: t.radii.card, overflow: 'hidden' },
        t.shadow.card,
        padded && { padding: t.spacing.group, gap: 12 },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** A card's title row: heading, muted blurb, extras on the right. */
export function PanelHead({ title, blurb, aside }: { title: string; blurb?: ReactNode; aside?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12, rowGap: 6 }}>
      <Text token="heading" accessibilityRole="header">
        {title}
      </Text>
      {typeof blurb === 'string' ? blurb ? <Text token="small" tone="muted">{blurb}</Text> : null : blurb}
      {aside ? <View style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 12 }}>{aside}</View> : null}
    </View>
  );
}

/** A request that failed, with a way to try it again when there is one. */
export function Failed({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Notice urgent action={onRetry && <Button onPress={onRetry}>Try again</Button>}>
      {toError(error).message}
    </Notice>
  );
}

/** A section under a rule, for lists (Nominees, Amendments, Text): no card. `blurb` and `aside` sit under the heading. */
export function ListPanel({ title, aside, blurb, children }: { title: string; aside?: ReactNode; blurb?: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: t.colors.borderStrong, paddingTop: 20 }}>
      <RecordSection title={title}>
        {blurb ? (
          <Text token="small" tone="muted">
            {blurb}
          </Text>
        ) : null}
        {aside}
        <View>{children}</View>
      </RecordSection>
    </View>
  );
}

/** A row inside a ListPanel, under a thin rule. */
export function ListRow({ children, first, style }: { children: ReactNode; first?: boolean; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[{ borderTopWidth: first ? 0 : 1, borderColor: t.colors.border, paddingVertical: 12, gap: 3 }, style]}>{children}</View>;
}

/** A panel's body while its sub-list loads or after it failed. */
export function PanelState({ state, onRetry, children }: { state: { loading: boolean; error?: unknown }; onRetry?: () => void; children: () => ReactNode }) {
  if (state.loading) return <LoadingRows label="Loading…" />;
  if (state.error) return <Failed error={state.error} onRetry={onRetry} />;
  return <>{children()}</>;
}

/** The caps label strip at the top of a rail card. */
export function CapsHead({ children }: { children: string }) {
  const t = useTheme();
  return (
    <View style={{ backgroundColor: t.colors.surface2, paddingHorizontal: t.spacing.group, paddingVertical: 12 }}>
      <Text token="label" tone="muted" caps accessibilityRole="header">
        {children}
      </Text>
    </View>
  );
}

/** A rail card with a caps title. */
export function AsideCard({ title, children }: { title: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <Panel padded={false}>
      <CapsHead>{title}</CapsHead>
      <View style={{ paddingHorizontal: t.spacing.group, paddingVertical: 14, gap: 6 }}>{children}</View>
    </Panel>
  );
}

/** A tappable line of text (a link). */
/** `inline`: beside words of its own line, so underlined, since colour alone doesn't set it apart. */
export function LinkText({ href, children, sub, token = 'control', inline }: { href?: string | null; children: string; sub?: string | null; token?: 'control' | 'body' | 'small'; inline?: boolean }) {
  const go = useGo();
  const external = !!href && /^https?:/i.test(href);
  if (!href)
    return (
      <View>
        <Text token={token} tone="muted">
          {children}
        </Text>
        {sub ? (
          <Text token="small" tone="muted">
            {sub}
          </Text>
        ) : null}
      </View>
    );
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={sub ? `${children}, ${sub}` : children}
      accessibilityHint={external ? 'Opens outside the app' : undefined}
      onPress={() => go(href)}
      style={({ pressed }) => ({ minHeight: MIN_TOUCH, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
    >
      <Text token={token} tone="accent" style={inline ? { textDecorationLine: 'underline' } : undefined}>
        {external ? `${children} \u2197\uFE0E` : children}
      </Text>
      {sub ? (
        <Text token="small" tone="muted">
          {sub}
        </Text>
      ) : null}
    </Pressable>
  );
}

// ---------- facts, linked records, source ----------

/** Facts in a grid of cells (a fact with href is a link). */
export function FactList({ facts }: { facts: Fact[] }) {
  const t = useTheme();
  const shown = facts.filter((f) => f.v || f.v === 0);
  if (!shown.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 1, backgroundColor: t.colors.border, borderWidth: 1, borderColor: t.colors.border, borderRadius: t.radii.card, overflow: 'hidden' }}>
      {shown.map((f) => (
        <View key={f.k} accessible={!f.href} style={{ flexGrow: 1, flexBasis: t.wide ? 200 : 150, backgroundColor: t.colors.surface, paddingHorizontal: t.spacing.group, paddingVertical: 12, gap: 4 }}>
          <Text token="label" tone="muted" caps>
            {f.k}
          </Text>
          {f.href ? <LinkText href={f.href} token="body">{String(f.v)}</LinkText> : <Text selectable>{String(f.v)}</Text>}
        </View>
      ))}
    </View>
  );
}

/** "Linked records": other records this one cites, by section; nothing when all are empty. */
export function LinkedRecords({ groups, title = 'Linked records' }: { groups: RecordGroup[]; title?: string }) {
  const t = useTheme();
  const shown = groups.map((g) => ({ ...g, items: g.items.filter((i) => i.label) })).filter((g) => g.items.length);
  if (!shown.length) return null;
  return (
    <Panel padded={false}>
      <CapsHead>{title}</CapsHead>
      {shown.map((g) => (
        <View key={g.section} style={{ borderTopWidth: 1, borderColor: t.colors.border, paddingHorizontal: t.spacing.group, paddingVertical: 10 }}>
          <Text token="label" tone="gold">
            {g.section}
          </Text>
          {g.items.map((it, i) => (
            <LinkText key={i} href={it.href} sub={it.sub}>
              {it.label}
            </LinkText>
          ))}
        </View>
      ))}
    </Panel>
  );
}

const ttlText = (s: number) => (s >= 86400 ? `${Math.round(s / 86400)} day${s >= 172800 ? 's' : ''}` : s >= 3600 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 60)} min`);
const ago = (at: number, now: number) => {
  const s = Math.max(0, Math.round((now - at) / 1000));
  return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : s < 86400 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`;
};

/** "Source": the API path and when it was fetched upstream. */
export function SourceCard({ apiPath }: { apiPath: string }) {
  const f = useFetchedAt(apiPath);
  const now = useNow();
  return (
    <Panel>
      <Text token="label" tone="muted" caps>
        Source
      </Text>
      <Text token="small" tone="muted" selectable>
        api.congress.gov/v3/{apiPath}
      </Text>
      {f ? (
        <Text token="control" tone="muted">
          Fetched {ago(f.at, Math.max(now, f.at))}
          {f.ttl ? ` · cached ${ttlText(f.ttl)}` : ''}
        </Text>
      ) : null}
    </Panel>
  );
}

// ---------- figures ----------

/** Big numbers in tiles; a tile with href is a link. */
export function StatTiles({ tiles }: { tiles: { n: string; label: string; href?: string; onPress?: () => void }[] }) {
  const t = useTheme();
  const go = useGo();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {tiles.map((x, i) => (
        <Pressable
          key={i}
          disabled={!x.href && !x.onPress}
          accessibilityRole={x.href || x.onPress ? 'link' : undefined}
          accessibilityLabel={`${x.n} ${x.label}`}
          onPress={() => (x.onPress ? x.onPress() : go(x.href))}
          style={({ pressed }) => ({
            flexGrow: 1,
            flexBasis: 140,
            backgroundColor: pressed ? t.colors.surface2 : t.colors.surface,
            borderColor: t.colors.border,
            borderWidth: 1,
            borderRadius: t.radii.card,
            paddingHorizontal: t.spacing.group,
            paddingVertical: 14,
            gap: 2,
          })}
        >
          <Text token="figure" num>
            {x.n}
          </Text>
          <Text token="control" tone="muted">
            {x.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** A strip of stage dots: done in accent, the final one in success, a halted one in danger. */
export function ProgressStrip({ steps, label = 'Progress' }: { steps: Step[]; label?: string }) {
  const t = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${steps.map((s) => `${s.label}${s.date ? ' ' + s.date : ''} (${s.done ? 'done' : 'not yet'})`).join(', ')}`}
      style={{ flexDirection: 'row', backgroundColor: t.colors.surface, borderColor: t.colors.border, borderWidth: 1, borderRadius: t.radii.card, paddingVertical: 16, paddingHorizontal: 8 }}
    >
      {steps.map((s, i) => (
        <View key={i} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
          <View
            style={{
              width: 16,
              height: 16,
              borderRadius: 8,
              borderWidth: 2,
              borderColor: s.halted ? t.colors.danger : s.done ? (s.final ? t.colors.success : t.colors.accent) : t.colors.borderStrong,
              backgroundColor: s.halted ? t.colors.danger : s.done ? (s.final ? t.colors.success : t.colors.accent) : t.colors.surface,
            }}
          />
          <Text token="chart" weight={s.done ? 600 : 400} tone={s.done ? 'text' : 'muted'} style={{ textAlign: 'center' }}>
            {s.label}
          </Text>
          {s.date ? (
            <Text token="chart" tone="muted" num style={{ textAlign: 'center' }}>
              {s.date}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** In demo mode, in place of a chart or count that needs per-item lookups. */
export function KeyRequired({ what = 'This chart' }: { what?: string }) {
  const t = useTheme();
  return (
    <View style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: t.colors.borderStrong, borderRadius: t.radii.control, backgroundColor: t.colors.bg, padding: 16, gap: 8, alignItems: 'center' }}>
      <Text token="control" tone="muted" style={{ textAlign: 'center' }}>
        {what} needs a congress.gov API key: the demo key allows about 10 requests an hour.
      </Text>
      <LinkText href="https://api.congress.gov/sign-up/">Get a free key</LinkText>
    </View>
  );
}

export function NeedsKey({ what, children }: { what?: string; children: ReactNode }) {
  return useDemoKey() ? <KeyRequired what={what} /> : <>{children}</>;
}

/** A chart in a card: title, blurb, legend, optional "Hide chart". */
export function ChartCard({ title, blurb, legend, hideable = false, children }: { title: string; blurb?: string; legend?: ReactNode; hideable?: boolean; children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  return (
    <Panel>
      <PanelHead
        title={title}
        blurb={blurb}
        aside={
          (legend || hideable) && (
            <>
              {!hidden && legend}
              {hideable && (
                <Button variant="quiet" onPress={() => setHidden((h) => !h)}>
                  {hidden ? 'Show chart' : 'Hide chart'}
                </Button>
              )}
            </>
          )
        }
      />
      {!hidden && children}
    </Panel>
  );
}

// ---------- text ----------

/** Action text with its citations ("H.R. 12", "Record Vote Number: 274") as in-app links. */
export function CitedText({ text, congress, date, token = 'control', lead }: { text?: string | null; congress: number; date?: string | null; token?: 'control' | 'body'; lead?: string }) {
  const go = useGo();
  const segs = citationSegments(text, congress, date);
  return (
    <Text token={token} selectable>
      {lead ? (
        <Text token={token} weight={600} num>
          {lead}
        </Text>
      ) : null}
      {segs.map((s, i) =>
        s.href ? (
          <Text key={i} token={token} tone="accent" accessibilityRole="link" onPress={() => go(s.href)} style={{ textDecorationLine: 'underline' }}>
            {s.text}
          </Text>
        ) : (
          s.text
        ),
      )}
    </Text>
  );
}

/** A record has nothing for the main column. */
export function NothingPublished({ what = 'No documents have been published for this record yet.' }: { what?: string }) {
  return (
    <Panel>
      <Text tone="muted" style={{ textAlign: 'center', paddingVertical: 24 }}>
        {what}
      </Text>
    </Panel>
  );
}

/** Index terms, topics: a wrap of neutral tags. */
export const TagWrap = ({ list }: { list: string[] }) => (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
    {list.map((x, i) => (
      <Pill key={i}>{x}</Pill>
    ))}
  </View>
);
