import { createContext, useCallback, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { AccessibilityInfo, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View, type StyleProp, type ViewStyle, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { citationSegments } from '@congress/core/citations';
import { toError } from '@congress/core/fetching';
import { useNavigator } from '@congress/core/nav';
import { congressesSince, congressFirstYear, currentCongress, ordinal } from '@congress/core/format';
import { withParams } from '@congress/core/routes';
import { useDemoKey, useFetchedAt, useLastFetched, useRateLimit } from '@congress/core/store';
import type { Chip } from '@congress/core/ui';
import { Button, LinkButton, Notice, Select } from '@congress/ui';
import { MIN_TOUCH, Screen, Text, useTheme, type TextProps, useFocusRing, maxScale } from '@congress/ui/native';
import type { ColorToken, TypeToken } from '@congress/ui/tokens';
import { ChartToggle, hideChartTip } from '~/charts';
import { openExternal } from '~/components/common';
import { measureTop, useSideInsets } from '~/insets';
import { ShareButton, useCurrentHref } from '~/share';
import { Part, type PartState } from './refreshFailed';

// The native counterparts of the web's page primitives (apps/web/components/page.tsx) and
// shell pieces (components/shell/Chrome.tsx: the demo / rate-limit banner, the footer's
// "Fetched N ago"), for the Bills, Members, Votes, Search and fingerprint screens. Styled
// from the tokens through useTheme(); every piece takes plain data from @congress/core.

// ---------- a Congress that has only just begun ----------

// An empty list of the current Congress (core newCongress): the words, then the way to the
// one before.
export function PreviousLink({ to }: { to: { label: string; href: string } }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      <LinkButton variant="quiet" href={to.href} routerOptions={{ scroll: false }}>
        {to.label}
      </LinkButton>
    </View>
  );
}
export function NothingYet({ words, previous }: { words: string; previous: { label: string; href: string } }) {
  return (
    // Both against the left edge, like the list they stand in for.
    <View style={{ gap: 8, paddingVertical: 32, alignItems: 'flex-start' }}>
      <Text tone="muted">{words}</Text>
      {/* The quiet button's own padding taken back, so its words line up. */}
      <View style={{ marginLeft: -8 }}>
        <PreviousLink to={previous} />
      </View>
    </View>
  );
}

// ---------- time ----------

// Re-renders every `ms` so relative times ("4 minutes ago") stay current.
export function useClock(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export function ago(t: number, now: number) {
  const m = Math.round((now - t) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} hour${h === 1 ? '' : 's'} ago`;
  return `${Math.round(h / 24)} days ago`;
}

// ---------- links in text ----------

/** An in-app path (through the navigator) or an external URL (the in-app browser). */
export function useOpen() {
  const nav = useNavigator();
  return (href: string, opts?: { scroll?: boolean }) => {
    if (/^https?:/i.test(href)) openExternal(href);
    else if (/^[a-z]+:/i.test(href)) void Linking.openURL(href).catch(() => {});
    else nav.push(href, opts);
  };
}

/** A link inside running text: accent, underlined. external adds ↗︎ and opens the browser. */
// A link on a line of its own is a control, so it is 44 tall; one inside a sentence isn't.
const ALONE = { alignSelf: 'flex-start', minHeight: MIN_TOUCH, paddingVertical: 10 } as const;

export function TextLink({ href, children, token, weight = 500, external = false, alone = false, testID }: { href: string; children: ReactNode; token?: TypeToken; weight?: TextProps['weight']; external?: boolean; alone?: boolean; testID?: string }) {
  const open = useOpen();
  return (
    <Text token={token} weight={weight} tone="accent" accessibilityRole="link" onPress={() => open(href)} testID={testID} style={[{ textDecorationLine: 'underline' }, alone && ALONE]}>
      {children}
      {external ? ' ↗︎' : ''}
    </Text>
  );
}

/** Action text with its citations (bills, amendments, roll calls) as in-app links. */
export function CitedText({ text, congress, date, token = 'control', tone = 'text', family }: { text?: string | null; congress: number; date?: string | null; token?: TypeToken; tone?: ColorToken; family?: TextProps['family'] }) {
  const open = useOpen();
  return (
    <Text token={token} tone={tone} family={family}>
      {citationSegments(text, congress, date).map((s, i) =>
        s.href ? (
          <Text key={i} token={token} family={family} tone="accent" accessibilityRole="link" onPress={() => open(s.href)} style={{ textDecorationLine: 'underline' }}>
            {s.text}
          </Text>
        ) : (
          s.text
        ),
      )}
    </Text>
  );
}

// ---------- rows ----------

/** One list row: a single accessible link (summarised by `label`) with a pressed state. */
export function RowLink({ href, label, testID, children, style, onPress }: { href?: string | null; label: string; testID?: string; children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const t = useTheme();
  const open = useOpen();
  const press = onPress ?? (href ? () => open(href) : undefined);
  return (
    <Pressable
      accessible
      accessibilityRole={press ? 'link' : undefined}
      accessibilityLabel={label}
      testID={testID}
      disabled={!press}
      onPress={press}
      style={({ pressed }) => [{ backgroundColor: pressed ? t.colors.surface2 : undefined, minHeight: MIN_TOUCH }, style]}
    >
      {children}
    </Pressable>
  );
}

// ---------- headers ----------

// The gold caps line over a title: "119th Congress", "H.R. 3684 · 117th Congress".
const Eyebrow = ({ children }: { children: ReactNode }) => (
  <Text token="label" tone="gold" caps>
    {children}
  </Text>
);

export function PageHeader({ eyebrow, title, blurb, actions }: { eyebrow?: ReactNode; title: string; blurb?: ReactNode; actions?: ReactNode }) {
  return (
    <View style={{ gap: 6 }}>
      {eyebrow ? <Eyebrow>{eyebrow}</Eyebrow> : null}
      <Text token="displaySm" family="serif" accessibilityRole="header">
        {title}
      </Text>
      {blurb ? <Text tone="muted">{blurb}</Text> : null}
      {actions ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, marginTop: 6 }}>{actions}</View> : null}
    </View>
  );
}

/** The record's one outbound link (primary): opens in the in-app browser. */
export function OpenOn({ url, label = 'Open on congress.gov' }: { url?: string | null; label?: string }) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  return (
    <Button variant="primary" onPress={() => openExternal(url)} accessibilityHint="Opens in the browser">
      {label}
    </Button>
  );
}

const ttlText = (s: number) => (s >= 86400 ? `${Math.round(s / 86400)} day${s >= 172800 ? 's' : ''}` : s >= 3600 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 60)} min`);

// "Source": the API path a page shows and when it was fetched upstream.
export function SourceCard({ apiPath, senate = false }: { apiPath: string; senate?: boolean }) {
  const f = useFetchedAt(apiPath);
  const now = useClock();
  return (
    <View style={{ gap: 6 }}>
      <Text token="label" tone="muted" caps>
        Source
      </Text>
      <Text token="small" tone="muted" selectable>
        {senate ? `senate.gov roll-call XML · /api/${apiPath}` : `api.congress.gov/v3/${apiPath}`}
      </Text>
      {f ? (
        <Text token="control" tone="muted">
          Fetched {ago(f.at, now)}
          {f.ttl ? ` · cached ${ttlText(f.ttl)}` : ''}
        </Text>
      ) : null}
    </View>
  );
}

// ---------- filters ----------

// "Filtered by [119th Congress Remove] [House bills Remove]": each chip drops its filter.
export function FilterChips({ chips }: { chips: Chip[] }) {
  if (!chips.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
      {chips.length > 0 && (
        <Text token="small" tone="muted">
          Filtered by
        </Text>
      )}
      {chips.map((c) => (
        <FilterChip key={c.label} chip={c} />
      ))}
    </View>
  );
}

function FilterChip({ chip }: { chip: Chip }) {
  const t = useTheme();
  const nav = useNavigator();
  const focus = useFocusRing();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Remove filter ${chip.label}`}
      onPress={() => nav.push(chip.href, { scroll: false })}
      {...focus.handlers}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          minHeight: MIN_TOUCH,
          maxWidth: '100%',
          paddingHorizontal: 12,
          paddingVertical: 6,
          borderWidth: 1,
          borderColor: t.colors.borderStrong,
          backgroundColor: pressed ? t.colors.surface2 : t.colors.surface,
        },
        focus.ring,
      ]}
    >
      <Text token="small" style={{ flexShrink: 1 }}>
        {chip.label}
      </Text>
      <Text token="small" tone="accent" style={{ textDecorationLine: 'underline' }}>
        Remove
      </Text>
    </Pressable>
  );
}

export function FilterGroup({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }} accessibilityLabel={legend}>
      {/* the fields' own label: the same style and growth as "Congress" above it */}
      <Text token="bodyStrong" accessibilityRole="header" maxFontSizeMultiplier={maxScale.control}>
        {legend}
      </Text>
      {children}
    </View>
  );
}

// The filter column (tablets) or the sheet's body (phones), with "Clear filters".
export function FilterPanel({ children, clearHref, onClear }: { children: ReactNode; clearHref?: string; onClear?: () => void }) {
  const t = useTheme();
  const nav = useNavigator();
  const focus = useFocusRing();
  return (
    <View style={{ backgroundColor: t.colors.surface, borderWidth: 1, borderColor: t.colors.borderStrong, padding: t.wide ? 24 : 16, gap: 20 }}>
      {children}
      {clearHref ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => {
            onClear?.();
            nav.push(clearHref, { scroll: false });
          }}
          {...focus.handlers}
          style={[{ minHeight: MIN_TOUCH, justifyContent: 'center', alignSelf: 'flex-start' }, focus.ring]}
        >
          <Text token="bodyStrong" tone="accent" style={{ textDecorationLine: 'underline' }}>
            Clear filters
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** "Filters (2)": opens the phone filter sheet. Give the sheet the same ref as `returnTo`. */
export function FiltersButton({ count, onPress, ref }: { count: number; onPress: () => void; ref?: RefObject<ComponentRef<typeof View> | null> }) {
  return (
    <Button ref={ref} onPress={onPress} testID="filters-button" aria-label={count ? `Filters, ${count} active` : 'Filters'}>
      {count ? `Filters (${count})` : 'Filters'}
    </Button>
  );
}

function focusOn(target?: RefObject<ComponentRef<typeof View> | null>) {
  if (target?.current) AccessibilityInfo.sendAccessibilityEvent(target.current, 'focus');
}

// The phone's filter sheet, drawn like the library's Select sheet: square, against the
// bottom, no motion, with a Done button. Screen reader focus goes to its title when it
// opens and to `returnTo` (the Filters button) when it closes.
export function Sheet({ open, onClose, title, returnTo, children }: { open: boolean; onClose: () => void; title: string; returnTo?: RefObject<ComponentRef<typeof View> | null>; children: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const sides = useSideInsets();
  const heading = useRef<ComponentRef<typeof View>>(null);
  // Android's Modal has no onDismiss, so the effect's cleanup runs as the sheet closes;
  // the delay lets the screen's window take focus first.
  useEffect(() => {
    if (!open || Platform.OS === 'ios') return;
    return () => void setTimeout(() => focusOn(returnTo), 100);
  }, [open, returnTo]);
  const scroll = useRef<ScrollViewInstance>(null);
  // The keyboard shrinks the sheet, which can leave the focused field below its new end:
  // bring the field and its label into view once the scroll view has its new size. A frame
  // later, because Android lays out before it resizes the view and would stop short.
  const showField = () => {
    const field = TextInput.State.currentlyFocusedInput();
    const inner = scroll.current?.getInnerViewRef();
    if (field && inner) field.measureLayout(inner, (_x, y) => scroll.current?.scrollTo({ y: Math.max(0, y - 48), animated: false }));
  };
  return (
    <Modal
      visible={open}
      transparent
      animationType="none"
      onRequestClose={onClose}
      onShow={() => focusOn(heading)}
      onDismiss={() => focusOn(returnTo)}
      statusBarTranslucent
      navigationBarTranslucent
      testID="filter-sheet"
    >
      {/* Android's edge-to-edge window is not resized by the keyboard, so both platforms pad. */}
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(11, 17, 28, 0.45)' }} />
        <View
          accessibilityViewIsModal
          style={{ alignSelf: 'center', width: '100%', maxWidth: 560, maxHeight: '88%', backgroundColor: t.colors.surface, borderTopWidth: 1, borderTopColor: t.colors.borderStrong, paddingBottom: Math.max(insets.bottom, 12), ...sides }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 8, minHeight: 52 }}>
            <View ref={heading} accessible accessibilityRole="header" accessibilityLabel={title} style={{ flex: 1 }}>
              <Text token="heading">{title}</Text>
            </View>
            <Button variant="quiet" onPress={onClose} testID="sheet-done">
              Done
            </Button>
          </View>
          <ScrollView ref={scroll} testID="sheet-scroll" onLayout={() => requestAnimationFrame(showField)} style={{ flexShrink: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 8, gap: 12 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// The web masthead's Congress picker, for the lists that take ?congress= (Bills, Members,
// Votes) and Search: keeps the other params, drops the paging.
export function CongressPicker({ path, congress }: { path: string; congress: number }) {
  const nav = useNavigator();
  const sp = useLocalSearchParams<Record<string, string>>();
  return (
    <Select
      label="Congress"
      options={congressesSince(93).map((c) => ({ id: String(c), label: `${ordinal(c)} (${congressFirstYear(c)}–${congressFirstYear(c) + 2})` }))}
      value={String(congress)}
      onChange={(c) => nav.push(withParams(path, { ...sp, offset: '', congress: Number(c) === currentCongress() ? '' : c }), { scroll: false })}
    />
  );
}

// ---------- charts and figures ----------

// A chart on the page background: heading with "Hide chart", the sentence under it, then the
// legend and the chart, which the button hides.
export function ChartFigure({ title, blurb, legend, children }: { title: string; blurb: string; legend?: ReactNode; children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 16 }}>
        <Text weight={700} accessibilityRole="header">
          {title}
        </Text>
        <ChartToggle text={hidden ? 'Show chart' : 'Hide chart'} open={!hidden} onPress={() => setHidden((h) => !h)} />
      </View>
      <Text token="small" tone="muted">
        {blurb}
      </Text>
      {!hidden && (
        <>
          {legend}
          {children}
        </>
      )}
    </View>
  );
}

// Legend swatches: dot, square, diamond or ring, colored by a CSS variable (var(--c-D)).
export function LegendItems({ items }: { items: { label: string; color: string; shape?: 'dot' | 'square' | 'diamond' | 'ring' }[] }) {
  const t = useTheme();
  // the swatches grow with the text, up to the chart text's cap
  const scale = Math.min(maxScale.chart, Math.max(1, useWindowDimensions().fontScale));
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {items.map((it, i) => {
        const c = t.color(it.color);
        const shape: ViewStyle =
          it.shape === 'ring'
            ? { borderRadius: 5 * scale, borderWidth: 2, borderColor: c }
            : it.shape === 'square'
              ? { borderRadius: 2, backgroundColor: c }
              : it.shape === 'diamond'
                ? { width: 8 * scale, height: 8 * scale, borderRadius: 1, backgroundColor: c, transform: [{ rotate: '45deg' }] }
                : { borderRadius: 5 * scale, backgroundColor: c };
        return (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={[{ width: 10 * scale, height: 10 * scale }, shape]} />
            <Text token="small" tone="muted">
              {it.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

// In demo mode, in place of a chart or count that needs per-item lookups.
export function KeyRequired({ what = 'This chart' }: { what?: string }) {
  const t = useTheme();
  return (
    <View testID="key-required" style={{ borderWidth: 1, borderStyle: 'dashed', borderColor: t.colors.borderStrong, backgroundColor: t.colors.bg, borderRadius: t.radii.control, paddingHorizontal: 16, paddingVertical: 20 }}>
      <Text token="control" tone="muted" style={{ textAlign: 'center' }}>
        {what} needs a congress.gov API key: the demo key allows about 10 requests an hour.{' '}
        <Text token="control" tone="accent" accessibilityRole="link" onPress={() => openExternal('https://api.congress.gov/sign-up/')}>
          Get a free key
        </Text>
      </Text>
    </View>
  );
}
export function NeedsKey({ what, children }: { what?: string; children: ReactNode }) {
  return useDemoKey() ? <KeyRequired what={what} /> : <>{children}</>;
}

// ---------- loading and failure ----------

/** A request that failed, with a way to try it again when there is one. */
export function Failed({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Notice urgent action={onRetry && <Button onPress={onRetry}>Try again</Button>}>
      {toError(error).message}
    </Notice>
  );
}

/** A section's body while its sub-list loads or after it failed. "Try again" reads that list
 * alone when the list can (`state.retry`), else what `onRetry` does. */
export function PanelState({ state, onRetry, children }: { state: PartState & { retry?: () => void }; onRetry?: () => void; children: () => ReactNode }) {
  return (
    <Part state={state} onRetry={state.retry ?? onRetry}>
      {children}
    </Part>
  );
}

// ---------- the shell: banner and footer ----------

// On every screen in demo mode, and whenever congress.gov answers 429.
export function DemoBanner() {
  const demoKey = useDemoKey();
  const until = useRateLimit();
  const now = useClock(15_000);
  const limited = until != null && until > now;
  if (!demoKey && !limited) return null;
  const retry = limited ? new Date(until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';
  return (
    <View testID="demo-banner">
      <Notice
        urgent={limited}
        title={limited ? 'Rate limit reached.' : 'Demo key.'}
        action={
          demoKey && (
            <Pressable accessibilityRole="link" onPress={() => openExternal('https://api.congress.gov/sign-up/')} style={{ minHeight: MIN_TOUCH, justifyContent: 'center' }}>
              <Text token="control" style={{ textDecorationLine: 'underline' }}>
                Get a free key
              </Text>
            </Pressable>
          )
        }
      >
        {limited
          ? `congress.gov is refusing requests until about ${retry}; screens show what is cached.`
          : 'Limited to about 10 requests an hour, so counts and charts are off.'}
      </Notice>
    </View>
  );
}

export function Footer() {
  const t = useTheme();
  const last = useLastFetched();
  const now = useClock();
  return (
    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border, paddingTop: 16, gap: 4 }}>
      <Text token="small" tone="muted">
        Data from the congress.gov API and senate.gov roll-call XML.
        {last != null ? ` Fetched ${ago(last, now)}.` : ''}
      </Text>
    </View>
  );
}

// Scroll the screen to a view inside it (the web's scrollIntoView): a chart bar to its
// roll call, a fingerprint tile to its bill list.
type ScrollTo = (target: RefObject<ComponentRef<typeof View> | null>, animated?: boolean) => void;
const ScrollToContext = createContext<ScrollTo>(() => {});
export const useScrollTo = () => useContext(ScrollToContext);

/** The font scale from which the bill list and bill screen stack their rows: 1.3, less a
 * hair, since Android reports its 1.3 setting as 1.2999999523. */
export const STACK_FROM = 1.29;

// The blocks a screen wants kept on screen when its width changes (a rotation), in reading
// order. ScreenScroll notes which one is at the top and how far into it, and goes back there
// once the new width has laid out. Past a block's end (content between two blocks, such as a
// record page's frames) it notes how far along the way to the next block instead.
type Blocks = RefObject<ComponentRef<typeof View> | null>[];
const KeepPlaceContext = createContext<(blocks: Blocks) => void>(() => {});
export function useKeepPlace(blocks: Blocks) {
  const keep = useContext(KeepPlaceContext);
  useEffect(() => keep(blocks));
}

/** How long a new width takes to lay out before its place is scrolled to. */
export const RELAYOUT_MS = 150;

function usePlace(scroll: RefObject<ScrollViewInstance | null>) {
  const { width } = useWindowDimensions();
  const blocks = useRef<Blocks>([]);
  const place = useRef<{ block: Blocks[number]; next?: Blocks[number]; into: number }>(undefined);
  // The scroll view's width when the place was noted: a scroll at another width is the
  // relayout's own, and says nothing about where the reader was.
  const noted = useRef<number>(undefined);
  const moving = useRef(false);
  const measure = useCallback(
    (block: Blocks[number], done: (y: number, height: number) => void) => {
      const inner = scroll.current?.getInnerViewRef();
      if (inner) block.current?.measureLayout(inner, (_x, y, _w, h) => done(y, h || 1));
    },
    [scroll],
  );
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, layoutMeasurement } = e.nativeEvent;
      if (moving.current || (noted.current !== undefined && layoutMeasurement.width !== noted.current)) return;
      noted.current = layoutMeasurement.width;
      // Above the first block (the title) the offset itself holds its place.
      place.current = undefined;
      const at = contentOffset.y;
      let above: { block: Blocks[number]; y: number; height: number } | undefined;
      let below: { block: Blocks[number]; y: number } | undefined;
      const note = () => {
        if (!above) return;
        const end = above.y + above.height;
        place.current =
          below && at > end && below.y > end
            ? { block: above.block, next: below.block, into: (at - end) / (below.y - end) }
            : { block: above.block, into: (at - above.y) / above.height };
      };
      for (const block of blocks.current)
        measure(block, (y, height) => {
          if (y <= at) {
            if (!above || y > above.y) above = { block, y, height };
          } else if (!below || y < below.y) below = { block, y };
          note();
        });
    },
    [measure],
  );
  const before = useRef(width);
  useEffect(() => {
    if (before.current === width) return;
    before.current = width;
    moving.current = true;
    const timer = setTimeout(() => {
      moving.current = false;
      noted.current = undefined;
      const p = place.current;
      if (!p) return;
      const go = (to: number) => scroll.current?.scrollTo({ y: to, animated: false });
      measure(p.block, (y, height) => {
        if (!p.next) go(y + p.into * height);
        else measure(p.next, (next) => go(y + height + p.into * (next - y - height)));
      });
    }, RELAYOUT_MS);
    return () => clearTimeout(timer);
  }, [width, measure, scroll]);
  const keep = useCallback((next: Blocks) => void (blocks.current = next), []);
  return { keep, onScroll };
}

// How far the fills above and below a banded screen reach: further than any overscroll.
const OVERSCROLL = 1000;

// A screen: its header title (with a Share button for the page's web URL), the banner,
// content in a scroll view with pull to refresh (a forced refetch), and the footer.
// `band` (a record page's RecordHero) runs edge to edge above the padded content. Then
// the scroll view itself is masthead, so pulling down continues the header, and the
// content (with a fill under it, for a bounce past the end) is the page background.
export function ScreenScroll({
  title,
  children,
  onRefresh,
  refreshing = false,
  share = true,
  testID,
  band,
}: {
  title: string;
  band?: ReactNode;
  children: ReactNode;
  share?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  testID?: string;
}) {
  const t = useTheme();
  const href = useCurrentHref();
  const ref = useRef<ScrollViewInstance>(null);
  // How far down the window the screen starts (under the header), for KeyboardAvoidingView.
  const box = useRef<ComponentRef<typeof View>>(null);
  const [top, setTop] = useState(0);
  const scrollTo = useCallback<ScrollTo>((target, animated = true) => {
    const sv = ref.current;
    const inner = sv?.getInnerViewRef();
    if (!sv || !inner || !target.current) return;
    target.current.measureLayout(inner, (_x, y) => sv.scrollTo({ y: Math.max(0, y - 8), animated }));
  }, []);
  const place = usePlace(ref);
  const pad = { padding: t.wide ? 24 : 16, gap: 18, paddingBottom: 32 };
  // A band stays edge to edge, so under one the insets go around its content, not the screen.
  const sides = useSideInsets();
  const spinner = band ? t.colors.onMasthead : t.colors.accent;
  const content = (
    <>
      <DemoBanner />
      {children}
      <Footer />
    </>
  );
  return (
    <Screen style={band ? undefined : sides}>
      <Stack.Screen options={{ title, headerRight: share ? () => <ShareButton href={href} title={title} /> : undefined }} />
      <ScrollToContext value={scrollTo}>
      <KeepPlaceContext value={place.keep}>
      {/* Keeps a focused field above the keyboard: the inset on iOS, padding on Android,
          whose edge-to-edge window the keyboard covers without resizing it. */}
      <View ref={box} testID="keyboard-box" style={{ flex: 1 }} onLayout={() => measureTop(box.current, setTop)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'android' ? 'padding' : undefined} keyboardVerticalOffset={top}>
          <ScrollView
            ref={ref}
            testID={testID}
            style={band ? { backgroundColor: t.colors.masthead } : undefined}
            contentContainerStyle={band ? { flexGrow: 1, backgroundColor: t.colors.bg } : pad}
            onScrollBeginDrag={() => hideChartTip()}
            onScroll={place.onScroll}
            scrollEventThrottle={100}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            refreshControl={
              // Android draws the arrow on its own disc: masthead under a banded screen's.
              onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={spinner} colors={[spinner]} progressBackgroundColor={band ? t.colors.masthead : undefined} /> : undefined
            }
          >
            {band ? (
              <>
                <View testID="band-inset" style={[{ backgroundColor: t.colors.band }, sides]}>
                  {band}
                </View>
                <View testID="content-inset" style={sides}>
                  <View style={pad}>{content}</View>
                </View>
                <View testID="overscroll-fill" pointerEvents="none" style={{ position: 'absolute', top: '100%', left: 0, right: 0, height: OVERSCROLL, backgroundColor: t.colors.bg }} />
              </>
            ) : (
              content
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
      </KeepPlaceContext>
      </ScrollToContext>
    </Screen>
  );
}
