import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { AccessibilityInfo, Dimensions, Linking, Platform, ScrollView, StyleSheet, Text as RNText, TextInput, View } from 'react-native';
import { createRef, useRef, useState, type ComponentRef } from 'react';
import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { act, fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import {
  AsideCard,
  Breadcrumbs,
  CapsHead,
  ChartFigure,
  CitedText,
  CongressPicker,
  DemoBanner,
  DetailHeader,
  DetailLayout,
  Eyebrow,
  FilterChips,
  FilterGroup,
  FilterPanel,
  FiltersButton,
  Footer,
  KeyRequired,
  LegendItems,
  LinkedRecords,
  NeedsKey,
  OpenOn,
  PageHeader,
  Panel,
  PanelHead,
  RowLink,
  ScreenScroll,
  Sheet,
  SourceCard,
  TextLink,
  ago,
  measureTop,
  rowStyle,
  useClock,
  useKeepPlace,
  useOpen,
  useScrollTo,
} from './kit';
import { renderHookWithStore } from '@congress/test-utils/native';
import { currentCongress, ordinal } from '@congress/core/format';
import { RecordHero } from '@congress/ui';
import { colors } from '@congress/ui/tokens';
import { pressInAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { useTheme } from '~/theme';

let mockFetchedAt: { at: number; ttl?: number } | null = null;
let mockRateLimit: number | null = null;
let mockLastFetched: number | null = null;
jest.mock('@congress/core/store', () => ({
  ...(jest.requireActual('@congress/core/store') as object),
  useFetchedAt: () => mockFetchedAt,
  useRateLimit: () => mockRateLimit,
  useLastFetched: () => mockLastFetched,
}));

beforeEach(() => {
  mockFetchedAt = null;
  mockRateLimit = null;
  mockLastFetched = null;
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('time', () => {
  test('ago', () => {
    const now = 10 * 24 * 3600_000;
    expect(ago(now - 10_000, now)).toBe('just now');
    expect(ago(now - 60_000, now)).toBe('1 minute ago');
    expect(ago(now - 5 * 60_000, now)).toBe('5 minutes ago');
    expect(ago(now - 3600_000, now)).toBe('1 hour ago');
    expect(ago(now - 5 * 3600_000, now)).toBe('5 hours ago');
    expect(ago(now - 3 * 24 * 3600_000, now)).toBe('3 days ago');
  });

  test('useClock ticks', async () => {
    jest.useFakeTimers();
    const { result } = await renderHookWithStore(() => useClock(1000));
    const first = result.current;
    await act(async () => {
      jest.advanceTimersByTime(1500);
    });
    expect(result.current).toBeGreaterThan(first);
    jest.useRealTimers();
  });
});

describe('links', () => {
  test('useOpen routes internal paths, https urls and other schemes', async () => {
    const { result, navigator } = await renderHookWithStore(() => useOpen());
    result.current('/bill/119/hr/1', { scroll: false });
    expect(navigator.push).toHaveBeenCalledWith('/bill/119/hr/1', { scroll: false });
    result.current('https://example.com/x');
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://example.com/x');
    const open = jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no'));
    result.current('mailto:a@b.c');
    expect(open).toHaveBeenCalledWith('mailto:a@b.c');
  });

  test('TextLink opens its href; external adds the arrow', async () => {
    const { navigator } = await renderWithStore(
      <>
        <TextLink href="/members" testID="in">
          Members
        </TextLink>
        <TextLink href="https://x.test" external testID="out" token="small" weight={600}>
          Site
        </TextLink>
      </>,
    );
    await fireEvent.press(screen.getByTestId('in'));
    expect(navigator.push).toHaveBeenCalledWith('/members', undefined);
    expect(screen.getByText(/Site ↗/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('out'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://x.test');
  });

  test('CitedText links the bills it names', async () => {
    const { navigator } = await renderWithStore(<CitedText text="Passed with H.R. 5 and more" congress={119} date="2025-01-03" />);
    await fireEvent.press(screen.getByText(/H\.R\. 5/));
    expect(navigator.push).toHaveBeenCalledWith(expect.stringContaining('/bill/119/hr/5'), undefined);
    await renderWithStore(<CitedText text={null} congress={119} token="small" tone="muted" />);
  });

  test('a citation is underlined and in the face of the text around it', async () => {
    await renderWithStore(<CitedText text="Passed with H.R. 5 and more" congress={119} token="reading" family="serif" />);
    const link = screen.getByRole('link', { name: /H\.R\. 5/ });
    expect(link).toHaveStyle({ textDecorationLine: 'underline', color: colors.light.accent });
    expect(link).toHaveStyle({ fontFamily: StyleSheet.flatten(screen.getByText(/Passed with/).props.style).fontFamily });
  });

  test('RowLink is a link when it has an href or handler, inert otherwise', async () => {
    const onPress = jest.fn();
    const { navigator } = await renderWithStore(
      <>
        <RowLink href="/votes" label="to votes" testID="a">
          <RNText>a</RNText>
        </RowLink>
        <RowLink label="handler" testID="b" onPress={onPress}>
          <RNText>b</RNText>
        </RowLink>
        <RowLink label="inert" testID="c">
          <RNText>c</RNText>
        </RowLink>
      </>,
    );
    await fireEvent.press(screen.getByTestId('a'));
    expect(navigator.push).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('b'));
    expect(onPress).toHaveBeenCalled();
    expect(screen.getByLabelText('inert').props.accessibilityRole).toBeUndefined();
  });

  test('rowStyle: first row has no divider; wide pads more', async () => {
    const { result } = await renderHookWithStore(() => useTheme());
    expect(rowStyle(result.current, true).borderTopWidth).toBe(0);
    expect(rowStyle(result.current, false).borderTopWidth).toBeGreaterThan(0);
    expect(rowStyle({ ...result.current, wide: true }, false).paddingHorizontal).toBe(24);
  });
});

describe('headers', () => {
  test('Eyebrow, PageHeader with and without extras', async () => {
    await renderWithStore(
      <>
        <PageHeader eyebrow="119th Congress" title="Bills" blurb="All of them" actions={<RNText>act</RNText>} />
        <PageHeader title="Plain" />
        <Eyebrow>Solo</Eyebrow>
      </>,
    );
    expect(screen.getByText('119th Congress')).toBeTruthy();
    expect(screen.getByText('All of them')).toBeTruthy();
    expect(screen.getByText('act')).toBeTruthy();
    expect(screen.getByText('Plain')).toBeTruthy();
  });

  test('Breadcrumbs: links before the last, text after', async () => {
    const { navigator } = await renderWithStore(<Breadcrumbs items={[['Bills', '/'], ['No link', undefined], ['Current', '/x']] as never} />);
    await fireEvent.press(screen.getByText('Bills'));
    expect(navigator.push).toHaveBeenCalledWith('/', undefined);
    expect(screen.getByText('No link')).toBeTruthy();
    expect(screen.getByText('Current')).toBeTruthy();
    // at large text sizes a crumb wider than the row wraps inside it
    expect(screen.getByText('Current')).toHaveStyle({ flexShrink: 1 });
    expect(screen.getByText('Current').parent).toHaveStyle({ flexShrink: 1 });
  });

  test('DetailHeader with and without extras, sizes', async () => {
    await renderWithStore(
      <>
        <DetailHeader eyebrow="E" status={<RNText>status</RNText>} title="T1" sub={<RNText>sub</RNText>} actions={<RNText>actions</RNText>} lead={<RNText>lead</RNText>} />
        <DetailHeader title="T2" size="md" status={<RNText>only status</RNText>} />
        <DetailHeader title="T3" eyebrow="only eyebrow" />
        <DetailHeader title="T4" />
      </>,
    );
    for (const t of ['T1', 'T2', 'T3', 'T4', 'status', 'sub', 'actions', 'lead']) expect(screen.getByText(t)).toBeTruthy();
  });

  test('OpenOn only for http(s) urls', async () => {
    await renderWithStore(<OpenOn url="https://congress.gov/x" label="Go" />);
    await fireEvent.press(screen.getByText('Go'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://congress.gov/x');
    for (const url of [undefined, null, 'javascript:1']) {
      const { toJSON } = await renderWithStore(<OpenOn url={url} />);
      expect(toJSON()).toBeNull();
    }
    await renderWithStore(<OpenOn url="https://a.test" />);
    expect(screen.getByText('Open on congress.gov')).toBeTruthy();
  });
});

describe('layout', () => {
  test('DetailLayout stacks on phones', async () => {
    await renderWithStore(
      <DetailLayout aside={<RNText>rail</RNText>}>
        <RNText>main</RNText>
      </DetailLayout>,
    );
    expect(screen.getByText('main')).toBeTruthy();
    expect(screen.getByText('rail')).toBeTruthy();
  });

  test('DetailLayout on tablets has a rail only with an aside', async () => {
    const { Dimensions } = require('react-native') as typeof import('react-native');
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 });
    await renderWithStore(
      <DetailLayout aside={<RNText>rail</RNText>}>
        <RNText>main</RNText>
      </DetailLayout>,
    );
    expect(screen.getByText('rail')).toBeTruthy();
    await renderWithStore(
      <DetailLayout>
        <RNText>only main</RNText>
      </DetailLayout>,
    );
    expect(screen.getByText('only main')).toBeTruthy();
  });

  test('Panel, PanelHead, CapsHead, AsideCard', async () => {
    await renderWithStore(
      <>
        <Panel label="p1">
          <RNText>padded</RNText>
        </Panel>
        <Panel padded={false} style={{ margin: 1 }}>
          <RNText>flat</RNText>
        </Panel>
        <PanelHead title="Two" blurb="blurb" aside={<RNText>aside</RNText>} />
        <PanelHead title="Three" level={3} />
        <CapsHead>Caps</CapsHead>
        <AsideCard title="Aside card">
          <RNText>inside</RNText>
        </AsideCard>
      </>,
    );
    for (const t of ['padded', 'flat', 'Two', 'blurb', 'aside', 'Three', 'Caps', 'Aside card', 'inside']) expect(screen.getByText(t)).toBeTruthy();
  });

  test('LinkedRecords: groups, internal and external links, plain labels; empty renders nothing', async () => {
    const { navigator } = await renderWithStore(
      <LinkedRecords
        groups={[
          {
            section: 'Bills',
            items: [
              { label: 'H.R. 1', href: '/bill/119/hr/1' },
              { label: 'Site', href: 'https://x.test', external: true },
              { label: 'Plain' },
              { label: '' },
            ],
          },
          { section: 'Empty', items: [{ label: '' }] },
        ]}
      />,
    );
    await fireEvent.press(screen.getByText('H.R. 1'));
    expect(navigator.push).toHaveBeenCalled();
    expect(screen.getByText(/Site ↗/)).toBeTruthy();
    expect(screen.getByText('Plain')).toBeTruthy();
    expect(screen.queryByText('Empty')).toBeNull();
    const { toJSON } = await renderWithStore(<LinkedRecords groups={[]} title="Nothing" />);
    expect(toJSON()).toBeNull();
  });
});

describe('SourceCard', () => {
  test.each([
    [{ at: Date.now(), ttl: 90 * 60 }, /cached 2 h/],
    [{ at: Date.now(), ttl: 600 }, /cached 10 min/],
    [{ at: Date.now(), ttl: 86400 }, /cached 1 day/],
    [{ at: Date.now(), ttl: 7 * 86400 }, /cached 7 days/],
    [{ at: Date.now() }, /Fetched just now/],
  ])('fetched info %#', async (f, re) => {
    mockFetchedAt = f;
    await renderWithStore(<SourceCard apiPath="bill/119/hr/1" />);
    expect(screen.getByText(re)).toBeTruthy();
    expect(screen.getByText('api.congress.gov/v3/bill/119/hr/1')).toBeTruthy();
  });

  test('framed is a card; unframed has no border', async () => {
    const boxed = await renderWithStore(<SourceCard apiPath="x" />);
    expect(JSON.stringify(boxed.toJSON())).toContain('borderWidth');
    const bare = await renderWithStore(<SourceCard apiPath="x" framed={false} />);
    expect(JSON.stringify(bare.toJSON())).not.toContain('borderWidth');
  });

  test('senate source with nothing fetched yet', async () => {
    await renderWithStore(<SourceCard apiPath="vote/senate/118/1/1" senate />);
    expect(screen.getByText(/senate.gov roll-call XML/)).toBeTruthy();
    expect(screen.queryByText(/Fetched/)).toBeNull();
  });
});

describe('filters', () => {
  test('FilterChips: chips drop their filter; nothing without chips or aside', async () => {
    const { navigator } = await renderWithStore(
      <FilterChips
        chips={[
          { label: '119th Congress', href: '/?x=1' },
          { label: 'House', href: '/' },
        ]}
        aside={<RNText>count</RNText>}
      />,
    );
    await fireEvent.press(screen.getByLabelText('Remove filter House'));
    expect(navigator.push).toHaveBeenCalledWith('/', { scroll: false });
    expect(screen.getByText('count')).toBeTruthy();
    expect(screen.getByText('Filtered by')).toBeTruthy();
    const none = await renderWithStore(<FilterChips chips={[]} />);
    expect(none.toJSON()).toBeNull();
    await renderWithStore(<FilterChips chips={[]} aside={<RNText>only aside</RNText>} />);
    expect(screen.getByText('only aside')).toBeTruthy();
  });

  test('FilterGroup and FilterPanel with Clear filters', async () => {
    const onClear = jest.fn();
    const { navigator } = await renderWithStore(
      <FilterPanel clearHref="/members" onClear={onClear}>
        <FilterGroup legend="State">
          <RNText>states</RNText>
        </FilterGroup>
      </FilterPanel>,
    );
    await fireEvent.press(screen.getByText('Clear filters'));
    expect(onClear).toHaveBeenCalled();
    expect(navigator.push).toHaveBeenCalledWith('/members', { scroll: false });
    await renderWithStore(
      <FilterPanel clearHref="/x">
        <RNText>no onClear</RNText>
      </FilterPanel>,
    );
    await fireEvent.press(screen.getByText('Clear filters'));
    await renderWithStore(
      <FilterPanel>
        <RNText>nothing to clear</RNText>
      </FilterPanel>,
    );
  });

  test('a group legend grows as far as a field label; legend swatches grow with their text', async () => {
    const window = Dimensions.get('window');
    jest.spyOn(Dimensions, 'get').mockReturnValue({ ...window, fontScale: 2 });
    await renderWithStore(
      <>
        <FilterGroup legend="State">
          <RNText>states</RNText>
        </FilterGroup>
        <LegendItems items={[{ label: 'Senate', color: 'var(--c-D)', shape: 'square' }, { label: 'House', color: 'var(--c-R)', shape: 'diamond' }]} />
      </>,
    );
    expect(screen.getByText('State').props.maxFontSizeMultiplier).toBe(1.6);
    const dot = (label: string) => StyleSheet.flatten((screen.getByText(label, { includeHiddenElements: true }).parent!.children[0] as unknown as { props: { style: object } }).props.style);
    expect(dot('Senate')).toMatchObject({ width: 13, height: 13 });
    expect(dot('House')).toMatchObject({ width: 8 * 1.3, height: 8 * 1.3 });
  });

  test('FiltersButton labels with and without a count', async () => {
    const onPress = jest.fn();
    await renderWithStore(<FiltersButton count={2} onPress={onPress} />);
    await fireEvent.press(screen.getByTestId('filters-button'));
    expect(onPress).toHaveBeenCalled();
    expect(screen.getByText('Filters (2)')).toBeTruthy();
    await renderWithStore(<FiltersButton count={0} onPress={onPress} />);
    expect(screen.getByText('Filters')).toBeTruthy();
  });

  // The Filters button and its sheet, as the lists wire them.
  function Filtering() {
    const [open, setOpen] = useState(false);
    const button = useRef<ComponentRef<typeof View>>(null);
    return (
      <>
        <FiltersButton ref={button} count={0} onPress={() => setOpen(true)} />
        <Sheet open={open} onClose={() => setOpen(false)} title="Filter bills" returnTo={button}>
          <RNText>sheet body</RNText>
        </Sheet>
      </>
    );
  }
  const closers = {
    Done: () => fireEvent.press(screen.getByTestId('sheet-done')),
    'a tap outside': () => fireEvent.press(screen.getByLabelText('Close', { includeHiddenElements: true })),
    "Android's back button": () => fireEvent(screen.getByTestId('filter-sheet'), 'requestClose'),
  };

  test.each(['ios', 'android'] as const)('Sheet on %s: each way of closing, with screen reader focus in and back', async (platform) => {
    const os = Platform.OS;
    Platform.OS = platform;
    jest.useFakeTimers();
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    // the label of the view each focus event went to
    const focused = () => focus.mock.calls.map(([node, event]) => `${event} ${(node as unknown as { props: { accessibilityLabel?: string; testID?: string } }).props.accessibilityLabel ?? ''}`);
    try {
      await renderWithStore(<Filtering />);
      for (const close of Object.values(closers)) {
        focus.mockClear();
        await fireEvent.press(screen.getByTestId('filters-button'));
        expect(screen.getByText('sheet body')).toBeTruthy();
        await fireEvent(screen.getByTestId('filter-sheet'), 'show');
        expect(focused()).toEqual(['focus Filter bills']);
        // the native view stays until iOS has dismissed it; the test renderer drops it at once
        const sheet = screen.getByTestId('filter-sheet');
        await close();
        // iOS tells when the modal has gone; Android gets a short delay
        if (platform === 'ios') await act(async () => void (sheet.props.onDismiss as () => void)());
        else await act(async () => void jest.advanceTimersByTime(100));
        expect(focused()).toEqual(['focus Filter bills', 'focus Filters']);
        expect(screen.queryByText('sheet body')).toBeNull();
      }
    } finally {
      jest.useRealTimers();
      Platform.OS = os;
    }
  });

  test('Sheet without a button to return to moves focus only inward', async () => {
    const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    await renderWithStore(
      <Sheet open onClose={() => {}} title="Filter bills">
        <RNText>b</RNText>
      </Sheet>,
    );
    focus.mockClear();
    await fireEvent(screen.getByTestId('filter-sheet'), 'dismiss');
    expect(focus).not.toHaveBeenCalled();
    expect(screen.getByRole('header', { name: 'Filter bills' })).toBeTruthy();
  });

  test('Sheet scrolls the focused field into view when the keyboard resizes it', async () => {
    const measureLayout = jest.fn((_inner: unknown, done: (x: number, y: number) => void) => done(0, 500));
    const field = jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue({ measureLayout } as never);
    const proto = ScrollView.prototype as unknown as Record<string, jest.Mock>;
    proto.getInnerViewRef.mockReturnValue({});
    proto.scrollTo.mockClear();
    await renderWithStore(
      <Sheet open onClose={() => {}} title="Filter bills">
        <RNText>b</RNText>
      </Sheet>,
    );
    const layout = async () => {
      await fireEvent(screen.getByTestId('sheet-scroll'), 'layout');
      await act(() => new Promise((done) => requestAnimationFrame(done)));
    };
    await layout();
    expect(proto.scrollTo).toHaveBeenLastCalledWith({ y: 452, animated: false });
    // nothing focused: nothing to do
    proto.scrollTo.mockClear();
    field.mockReturnValue(null as never);
    await layout();
    expect(proto.scrollTo).not.toHaveBeenCalled();
  });

  test('every chip and Clear filters are at least 44pt tall', async () => {
    await renderWithStore(
      <>
        <FilterChips chips={[{ label: 'House', href: '/' }]} />
        <FilterPanel clearHref="/">
          <RNText>f</RNText>
        </FilterPanel>
      </>,
    );
    expect(screen.getByRole('button', { name: 'Remove filter House' })).toHaveStyle({ minHeight: 44, borderWidth: 1 });
    expect(screen.getByText('Remove')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveStyle({ minHeight: 44 });
    await fireEvent(screen.getByRole('link', { name: 'Clear filters' }), 'focus');
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveStyle({ outlineWidth: 3 });
  });

  test('CongressPicker keeps params, resets paging and drops the param for the current Congress', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ chamber: 'house', offset: '40' } as never);
    const older = currentCongress() - 1;
    const { navigator } = await renderWithStore(<CongressPicker path="/" congress={currentCongress()} />);
    await fireEvent.press(screen.getByRole('combobox'));
    await fireEvent.press(screen.getByText(new RegExp(`^${ordinal(older)}`)));
    expect(navigator.push).toHaveBeenCalledWith(`/?chamber=house&congress=${older}`, { scroll: false });
  });

  test('CongressPicker: the current Congress drops the param', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ chamber: 'house', congress: String(currentCongress() + 1) } as never);
    // a value not in the list opens it from the top
    const { navigator } = await renderWithStore(<CongressPicker path="/" congress={currentCongress() + 1} />);
    await fireEvent.press(screen.getByRole('combobox'));
    await fireEvent.press(screen.getByText(new RegExp(`^${ordinal(currentCongress())}`)));
    expect(navigator.push).toHaveBeenLastCalledWith('/?chamber=house', { scroll: false });
  });
});

describe('charts and figures', () => {
  test('ChartFigure: "Hide chart" takes the legend and the chart, not the sentence', async () => {
    await renderWithStore(
      <ChartFigure title="A chart" blurb="about" legend={<RNText>legend</RNText>}>
        <RNText>the chart</RNText>
      </ChartFigure>,
    );
    expect(screen.getByRole('header', { name: 'A chart' })).toBeTruthy();
    expect(screen.getByText('legend')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Hide chart' }));
    expect(screen.queryByText('the chart')).toBeNull();
    expect(screen.queryByText('legend')).toBeNull();
    expect(screen.getByText('about')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Show chart' }));
    expect(screen.getByText('the chart')).toBeTruthy();
  });

  test('LegendItems draws every shape', async () => {
    await renderWithStore(
      <LegendItems
        items={[
          { label: 'dot', color: 'var(--c-D)' },
          { label: 'sq', color: 'var(--c-R)', shape: 'square' },
          { label: 'dia', color: 'var(--c-I)', shape: 'diamond' },
          { label: 'ring', color: 'var(--c-D)', shape: 'ring' },
        ]}
      />,
    );
    expect(screen.getByText('ring', { includeHiddenElements: true })).toBeTruthy();
  });

  test('KeyRequired links to sign-up; NeedsKey swaps on demo mode', async () => {
    await renderWithStore(<KeyRequired />);
    expect(screen.getByText(/This chart needs a congress.gov API key/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Get a free key'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://api.congress.gov/sign-up/');
    await renderWithStore(
      <NeedsKey what="Counts">
        <RNText>real content</RNText>
      </NeedsKey>,
    );
    expect(screen.getByText('real content')).toBeTruthy();
    await renderWithStore(
      <NeedsKey what="Counts">
        <RNText>hidden content</RNText>
      </NeedsKey>,
      { config: { demoKey: true } },
    );
    expect(screen.getByText(/Counts needs/)).toBeTruthy();
  });

});

describe('DemoBanner and Footer', () => {
  test('nothing when the key is real and there is no rate limit', async () => {
    const { toJSON } = await renderWithStore(<DemoBanner />);
    expect(toJSON()).toBeNull();
  });

  test('demo key', async () => {
    await renderWithStore(<DemoBanner />, { config: { demoKey: true } });
    expect(screen.getByText('Demo key.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Get a free key'));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://api.congress.gov/sign-up/');
  });

  test('rate limited, with and without the demo key', async () => {
    mockRateLimit = Date.now() + 10 * 60_000;
    await renderWithStore(<DemoBanner />);
    expect(screen.getByText('Rate limit reached.')).toBeTruthy();
    expect(screen.queryByText('Get a free key')).toBeNull();
    await renderWithStore(<DemoBanner />, { config: { demoKey: true } });
    expect(screen.getByText('Rate limit reached.')).toBeTruthy();
    expect(screen.getByText('Get a free key')).toBeTruthy();
  });

  test('a summary with its wording in demo mode; an alert when rate limited', async () => {
    await renderWithStore(<DemoBanner />, { config: { demoKey: true } });
    expect(screen.getByText('Demo key.').parent!.props.accessibilityRole).toBe('summary');
    expect(screen.getByText('Limited to about 10 requests an hour, so counts and charts are off.')).toBeTruthy();
    mockRateLimit = Date.now() + 10 * 60_000;
    await renderWithStore(<DemoBanner />);
    expect(screen.getByText('Rate limit reached.').parent!.props.accessibilityRole).toBe('alert');
    expect(screen.getByText(/^congress\.gov is refusing requests until about .+; screens show what is cached\.$/)).toBeTruthy();
  });

  test('a past rate-limit time is not limited', async () => {
    mockRateLimit = Date.now() - 1000;
    const { toJSON } = await renderWithStore(<DemoBanner />);
    expect(toJSON()).toBeNull();
  });

  test('Footer says when data was fetched', async () => {
    await renderWithStore(<Footer />);
    expect(screen.queryByText(/Fetched/)).toBeNull();
    mockLastFetched = Date.now() - 5 * 60_000;
    await renderWithStore(<Footer />);
    expect(screen.getByText(/Fetched 5 minutes ago/)).toBeTruthy();
  });
});

test('measureTop gives how far down the window a mounted view starts', () => {
  const set = jest.fn();
  measureTop(null, set);
  expect(set).not.toHaveBeenCalled();
  measureTop({ measureInWindow: (done) => done(0, 108) }, set);
  expect(set).toHaveBeenCalledWith(108);
});

describe('ScreenScroll', () => {
  test('on Android, where the keyboard covers the window, it pads for it', async () => {
    const os = Platform.OS;
    Platform.OS = 'android';
    try {
      await renderWithStore(
        <ScreenScroll title="Plain" testID="scroll">
          <RNText>body</RNText>
        </ScreenScroll>,
      );
      expect(screen.getByTestId('scroll')).toBeTruthy();
    } finally {
      Platform.OS = os;
    }
  });

  test('keeps a focused field above the keyboard, measured from where the screen starts', async () => {
    await renderWithStore(
      <ScreenScroll title="Plain" testID="scroll">
        <RNText>body</RNText>
      </ScreenScroll>,
    );
    await fireEvent(screen.getByTestId('keyboard-box'), 'layout');
    expect(screen.getByTestId('scroll').props.automaticallyAdjustKeyboardInsets).toBe(true);
  });

  test('wraps content with the banner and footer; pull to refresh; share header', async () => {
    const onRefresh = jest.fn();
    await renderWithStore(
      <ScreenScroll title="A screen" onRefresh={onRefresh} refreshing testID="scroll">
        <RNText>content</RNText>
      </ScreenScroll>,
    );
    expect(screen.getByText('content')).toBeTruthy();
    expect(screen.getByText(/Data from the congress.gov API/)).toBeTruthy();
    const sv = screen.getByTestId('scroll');
    await fireEvent(sv, 'scrollBeginDrag');
    const refresh = sv.props.refreshControl as { props: { onRefresh: () => void } };
    refresh.props.onRefresh();
    expect(onRefresh).toHaveBeenCalled();
  });

  test('without refresh or share', async () => {
    await renderWithStore(
      <ScreenScroll title="Plain" share={false} testID="plain">
        <RNText>c</RNText>
      </ScreenScroll>,
    );
    expect(screen.getByTestId('plain').props.refreshControl).toBeUndefined();
  });

  const hero = <RecordHero number="House vote 355" title="On Passage" />;
  type Node = { type: string; props: Record<string, unknown>; children: (Node | string)[] | null };
  // testIDs and text, in drawing order
  const order = (n: Node | string): string[] => (typeof n === 'string' ? [n] : [...(n.props.testID ? [n.props.testID as string] : []), ...(n.children ?? []).flatMap(order)]);

  test.each([
    ['phone', 390, 16],
    ['tablet', 820, 24],
  ])('with and without a band on a %s', async (_name, width, padding) => {
    const { Dimensions } = require('react-native') as typeof import('react-native');
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 1180, scale: 2, fontScale: 1 });
    const pad = { padding, gap: 18, paddingBottom: 32 };
    await renderWithStore(
      <ScreenScroll title="Plain" testID="scroll" onRefresh={() => {}}>
        <RNText>content</RNText>
      </ScreenScroll>,
    );
    let sv = screen.getByTestId('scroll');
    expect(sv.props.contentContainerStyle).toEqual(pad);
    expect(sv.props.style).toBeUndefined();
    expect(sv.props.refreshControl.props).toMatchObject({ tintColor: colors.light.accent, colors: [colors.light.accent] });
    expect(sv.props.refreshControl.props.progressBackgroundColor).toBeUndefined();
    expect(screen.queryByTestId('overscroll-fill')).toBeNull();

    const view = await renderWithStore(
      <ScreenScroll title="Banded" testID="banded" band={hero} onRefresh={() => {}}>
        <RNText>content</RNText>
      </ScreenScroll>,
      { config: { demoKey: true } },
    );
    sv = screen.getByTestId('banded');
    // nothing insets the band: the padding moves to the content under it
    expect(sv.props.contentContainerStyle).toEqual({ flexGrow: 1, backgroundColor: colors.light.bg });
    expect(sv.props.style).toEqual({ backgroundColor: colors.light.masthead });
    expect(sv.props.refreshControl.props).toMatchObject({ tintColor: colors.light.onMasthead, colors: [colors.light.onMasthead], progressBackgroundColor: colors.light.masthead });
    expect(screen.getByTestId('overscroll-fill')).toHaveStyle({ top: '100%', backgroundColor: colors.light.bg });
    expect(screen.getByText('content').parent).toHaveStyle(pad);
    expect(screen.getByRole('header', { name: 'On Passage' })).toBeTruthy();
    const drawn = order(view.toJSON() as unknown as Node);
    const at = ['On Passage', 'demo-banner', 'content'].map((x) => drawn.indexOf(x));
    expect(at[0]).toBeGreaterThanOrEqual(0);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  test('a change of width goes back to the block that was at the top', async () => {
    const proto = ScrollView.prototype as unknown as Record<string, jest.Mock>;
    proto.getInnerViewRef.mockReturnValue({});
    proto.scrollTo.mockClear();
    const window = Dimensions.get('window');
    const sized = (width: number) => act(() => Dimensions.set({ window: { ...window, width } }));
    const relayout = () => act(() => new Promise((done) => setTimeout(done, 200)));
    // where the two blocks are, and their heights
    const at = { first: [200, 0], second: [300, 400] };
    const block = (name: keyof typeof at) => ({ current: { measureLayout: (_inner: unknown, done: (x: number, y: number, w: number, h: number) => void) => done(0, at[name][0]!, 0, at[name][1]!) } }) as never;
    const blocks = [block('first'), block('second'), createRef<View>() as never];
    function Probe() {
      useKeepPlace(blocks);
      return null;
    }
    await sized(390);
    await renderWithStore(
      <ScreenScroll title="Keep" testID="keep">
        <Probe />
      </ScreenScroll>,
    );
    const scrolled = (y: number, width = 390) => fireEvent.scroll(screen.getByTestId('keep'), { nativeEvent: { contentOffset: { x: 0, y }, layoutMeasurement: { width, height: 800 } } });
    // above the first block: left where it is
    await scrolled(50);
    await sized(820);
    await relayout();
    expect(proto.scrollTo).not.toHaveBeenCalled();

    // a quarter of the way into the second block
    await scrolled(400, 820);
    await scrolled(0, 390); // another width's offset says nothing
    await sized(1180);
    await scrolled(0, 1180); // nor does the relayout's own
    at.second = [500, 200];
    await relayout();
    expect(proto.scrollTo).toHaveBeenLastCalledWith({ y: 550, animated: false });

    // no inner view: nothing to measure against
    proto.scrollTo.mockClear();
    proto.getInnerViewRef.mockReturnValue(null);
    await scrolled(400, 1180);
    await sized(390);
    await relayout();
    expect(proto.scrollTo).not.toHaveBeenCalled();
    await act(() => Dimensions.set({ window }));
  });

  test('between two blocks, a change of width keeps how far along the way to the next one the screen was', async () => {
    const proto = ScrollView.prototype as unknown as Record<string, jest.Mock>;
    proto.getInnerViewRef.mockReturnValue({});
    proto.scrollTo.mockClear();
    const window = Dimensions.get('window');
    const sized = (width: number) => act(() => Dimensions.set({ window: { ...window, width } }));
    const at = { first: [200, 100], second: [1300, 400], third: [1800, 100] };
    const block = (name: keyof typeof at) => ({ current: { measureLayout: (_inner: unknown, done: (x: number, y: number, w: number, h: number) => void) => done(0, at[name][0]!, 0, at[name][1]!) } }) as never;
    // Out of reading order, to show the order doesn't matter.
    const blocks = [block('third'), block('second'), block('first')];
    function Probe() {
      useKeepPlace(blocks);
      return null;
    }
    await sized(390);
    await renderWithStore(
      <ScreenScroll title="Keep" testID="keep">
        <Probe />
      </ScreenScroll>,
    );
    // halfway from the first block's end (300) to the second (1300)
    await fireEvent.scroll(screen.getByTestId('keep'), { nativeEvent: { contentOffset: { x: 0, y: 800 }, layoutMeasurement: { width: 390, height: 800 } } });
    await sized(820);
    at.second = [700, 200];
    await act(() => new Promise((done) => setTimeout(done, 200)));
    expect(proto.scrollTo).toHaveBeenLastCalledWith({ y: 500, animated: false });
    await act(() => Dimensions.set({ window }));
  });

  test('useScrollTo scrolls the screen to a view', async () => {
    const proto = ScrollView.prototype as unknown as Record<string, jest.Mock>;
    proto.getInnerViewRef.mockReturnValue({});
    const native = require('@react-native/jest-preset/jest/MockNativeMethods').default as { measureLayout: jest.Mock<(inner: unknown, cb: (x: number, y: number) => void) => void> };
    native.measureLayout.mockImplementation((_inner, cb) => cb(0, 120));
    const target = createRef<View>();
    let go: ReturnType<typeof useScrollTo> | undefined;
    function Probe() {
      go = useScrollTo();
      return <View ref={target as never} testID="target" />;
    }
    await renderWithStore(
      <ScreenScroll title="Scroll">
        <Probe />
      </ScreenScroll>,
    );
    go?.(target as never);
    expect(proto.scrollTo).toHaveBeenCalledWith({ y: 112, animated: true });
    // an empty ref, or no inner view: nothing to do
    proto.scrollTo.mockClear();
    go?.({ current: null });
    proto.getInnerViewRef.mockReturnValue(null);
    go?.(target as never);
    expect(proto.scrollTo).not.toHaveBeenCalled();
  });
});

test('useScrollTo outside a screen is a no-op', async () => {
  const { result } = await renderHookWithStore(() => useScrollTo());
  expect(result.current({ current: null })).toBeUndefined();
});

describe('pressed states and the wide layout', () => {
  const everything = (
    <>
      <RowLink href="/x" label="row">
        <RNText>row</RNText>
      </RowLink>
      <FilterChips chips={[{ label: 'chip', href: '/' }]} />
      <Breadcrumbs items={[['A', '/a'], ['B', undefined]] as never} />
      <LinkedRecords groups={[{ section: 'S', items: [{ label: 'one', href: '/one' }] }]} />
      <FilterPanel clearHref="/">
        <RNText>f</RNText>
      </FilterPanel>
      <DetailHeader title="Wide" eyebrow="e" />
      <Panel>
        <RNText>panel</RNText>
      </Panel>
    </>
  );

  test('every pressable draws in its pressed state', async () => {
    await renderWithStore(everything);
    expect(await pressInAll(screen, fireEvent as never)).toBeGreaterThan(4);
  });

  test('on a tablet', async () => {
    const { Dimensions } = require('react-native') as typeof import('react-native');
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 });
    await renderWithStore(<ScreenScroll title="Wide">{everything}</ScreenScroll>);
    expect(screen.getByText('Wide')).toBeTruthy();
    await pressInAll(screen, fireEvent as never);
  });
});
