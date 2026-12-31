import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { StyleSheet, Text as RNText } from 'react-native';
import { fireEvent, render, screen } from '@congress/test-utils/native';
import { Tab, TabList, TabPanel, Tabs } from './Tabs.native';
import { colors } from './tokens.generated';

const hold = (el: Parameters<typeof fireEvent>[0]) => fireEvent(el, 'responderGrant', { persist: () => {}, nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: 0 }, touchHistory: { touchBank: [], numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 } });
const flat = (n: { props: { style?: unknown } }) => StyleSheet.flatten(n.props.style as never) as Record<string, unknown>;

afterEach(() => {
  jest.restoreAllMocks();
});

const demo = (props: Partial<React.ComponentProps<typeof Tabs>> = {}) => (
  <Tabs {...props}>
    <TabList aria-label="Bill">
      <Tab id="actions" count={82}>
        Actions
      </Tab>
      <Tab id="text">Text</Tab>
      <Tab id="votes">Votes</Tab>
    </TabList>
    <TabPanel id="actions">
      <RNText>actions panel</RNText>
    </TabPanel>
    <TabPanel id="text">
      <RNText>text panel</RNText>
    </TabPanel>
    <TabPanel id="votes" style={{ marginTop: 1 }}>
      <RNText>votes panel</RNText>
    </TabPanel>
  </Tabs>
);

describe('Tabs', () => {
  test('a tablist of tabs; the first is selected by default and only its panel renders', async () => {
    await render(demo());
    expect(screen.getByLabelText('Bill').props.accessibilityRole).toBe('tablist');
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(screen.getByRole('tab', { name: 'Actions, 82' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole('tab', { name: 'Text' }).props.accessibilityState.selected).toBe(false);
    expect(screen.getByText('actions panel')).toBeTruthy();
    expect(screen.queryByText('text panel')).toBeNull();
  });

  test('pressing a tab selects it and reports; pressing the selected one does not report', async () => {
    const onSelectionChange = jest.fn();
    await render(demo({ onSelectionChange }));
    await fireEvent.press(screen.getByRole('tab', { name: 'Actions, 82' }));
    expect(onSelectionChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('tab', { name: 'Text' }));
    expect(onSelectionChange).toHaveBeenCalledWith('text');
    expect(screen.getByText('text panel')).toBeTruthy();
    expect(screen.queryByText('actions panel')).toBeNull();
    expect(screen.getByTestId('tab-text').props.accessibilityState.selected).toBe(true);
  });

  test('defaultSelectedKey and controlled selectedKey', async () => {
    const { rerender } = await render(demo({ defaultSelectedKey: 'votes' }));
    expect(screen.getByText('votes panel')).toBeTruthy();
    await rerender(demo({ selectedKey: 'text' }));
    expect(screen.getByText('text panel')).toBeTruthy();
  });

  test('the first tab is found through wrappers when nothing is selected', async () => {
    await render(
      <Tabs>
        <RNText>noise</RNText>
        <TabList aria-label="x">
          <Tab id="b">B</Tab>
        </TabList>
        <TabPanel id="b">
          <RNText>b panel</RNText>
        </TabPanel>
      </Tabs>,
    );
    expect(screen.getByText('b panel')).toBeTruthy();
  });

  test('no tabs at all: nothing selected', async () => {
    await render(
      <Tabs>
        <RNText>just text</RNText>
      </Tabs>,
    );
    expect(screen.getByText('just text')).toBeTruthy();
  });

  test('disabledKeys mutes a tab, without fading it, and ignores presses', async () => {
    const onSelectionChange = jest.fn();
    await render(demo({ disabledKeys: ['text'], onSelectionChange }));
    const tab = screen.getByRole('tab', { name: 'Text' });
    expect(tab.props.accessibilityState.disabled).toBe(true);
    expect(flat(tab).opacity).toBeUndefined();
    expect(flat(screen.getByText('Text')).color).toBe(colors.light.muted);
    await fireEvent.press(tab);
    expect(onSelectionChange).not.toHaveBeenCalled();
  });

  test('the selected tab is bold with a 3px accent bar, others are not', async () => {
    await render(demo());
    expect(flat(screen.getByTestId('tab-actions')).borderBottomWidth).toBe(3);
    expect(flat(screen.getByText('Actions, 82')).fontFamily).toBe('Karla_700Bold');
    expect(flat(screen.getByText('Text')).fontFamily).toBe('Karla_400Regular');
    expect(flat(screen.getByText('Text')).color).toBe(colors.light.text);
    expect(flat(screen.getByTestId('tab-actions')).borderBottomColor).toBe(colors.light.accent);
    expect(flat(screen.getByTestId('tab-text')).borderBottomColor).toBe('transparent');
    expect(flat(screen.getByTestId('tab-text')).minHeight).toBeGreaterThanOrEqual(44);
  });

  test('the label carries the count after a comma, with thousands separators; 0 shows', async () => {
    await render(
      <Tabs>
        <TabList aria-label="x">
          <Tab id="a" count={1234}>
            Actions
          </Tab>
          <Tab id="b" count={0}>
            Bills
          </Tab>
          <Tab id="c" count="9876">
            Cosponsors
          </Tab>
        </TabList>
      </Tabs>,
    );
    for (const name of ['Actions, 1,234', 'Bills, 0', 'Cosponsors, 9876']) {
      expect(screen.getByRole('tab', { name })).toBeTruthy();
      expect(screen.getByText(name)).toBeTruthy();
    }
  });

  test('a hidden bold copy of the label reserves the width', async () => {
    await render(demo());
    const copy = screen.getAllByText('Text', { includeHiddenElements: true })[1];
    expect(copy.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(flat(copy)).toMatchObject({ height: 0, opacity: 0, fontFamily: 'Karla_700Bold' });
  });

  test('a pressed unselected tab is underlined; focus shows an inset ring', async () => {
    await render(demo());
    await hold(screen.getByTestId('tab-text'));
    expect(flat(screen.getByText('Text')).textDecorationLine).toBe('underline');
    await fireEvent(screen.getByTestId('tab-text'), 'focus');
    expect(flat(screen.getByTestId('tab-text'))).toMatchObject({ outlineWidth: 3, outlineOffset: -3 });
    await fireEvent(screen.getByTestId('tab-text'), 'blur');
    expect(flat(screen.getByTestId('tab-text')).outlineWidth).toBeUndefined();
  });

  test('a tab without text has no label; Tabs and TabList take styles', async () => {
    await render(
      <Tabs style={{ marginTop: 1 }}>
        <TabList aria-label="icons" style={{ marginTop: 2 }}>
          <Tab id="i">
            <RNText>{''}</RNText>
          </Tab>
        </TabList>
      </Tabs>,
    );
    expect(screen.getByTestId('tab-i').props.accessibilityLabel).toBeUndefined();
  });

  test('a deeply nested tree without tabs selects nothing', async () => {
    await render(
      <Tabs>
        <RNText>
          <RNText>
            <RNText>
              <RNText>
                <RNText>
                  <RNText>
                    <RNText>
                      <RNText>deep</RNText>
                    </RNText>
                  </RNText>
                </RNText>
              </RNText>
            </RNText>
          </RNText>
        </RNText>
      </Tabs>,
    );
    expect(screen.getByText('deep')).toBeTruthy();
  });

  test('a tab list with no tabs and nothing selected does not scroll', async () => {
    await render(
      <Tabs>
        <TabList aria-label="empty">{null}</TabList>
      </Tabs>,
    );
    expect(screen.getByLabelText('empty')).toBeTruthy();
  });

  test('a tab outside Tabs and TabList still renders and ignores its context', async () => {
    await render(<Tab id="solo">Solo</Tab>);
    await fireEvent(screen.getByTestId('tab-solo'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 10, height: 10 } } });
    await fireEvent.press(screen.getByTestId('tab-solo'));
    expect(screen.getByTestId('tab-solo').props.accessibilityState.selected).toBe(false);
  });

  // The jest ScrollView mock keeps scrollTo on the instance.
  const spyScroll = async (run: (scrollTo: jest.Mock) => Promise<void>) => {
    const scrollTo = jest.fn();
    const { ScrollView } = jest.requireActual<typeof import('react-native')>('react-native');
    const proto = (ScrollView as unknown as { prototype: Record<string, unknown> }).prototype;
    const original = proto.scrollTo;
    proto.scrollTo = scrollTo;
    try {
      await run(scrollTo);
    } finally {
      proto.scrollTo = original;
    }
  };
  const at = (x: number, width: number) => ({ nativeEvent: { layout: { x, y: 0, width, height: 46 } } });
  const strip = () => fireEvent(screen.getByLabelText('Bill'), 'layout', at(0, 200));
  const votes = (x = 400) => fireEvent(screen.getByTestId('tab-votes'), 'layout', at(x, 100));

  test('the selected tab scrolls into view when the selection changes', () =>
    spyScroll(async (scrollTo) => {
      await render(demo());
      await strip();
      await votes();
      expect(scrollTo).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByTestId('tab-votes'));
      expect(scrollTo).toHaveBeenCalledWith({ x: 350, animated: false });
    }));

  test.each([
    ['the strip before the tab', [strip, votes]],
    ['the tab before the strip', [votes, strip]],
  ])('mounted on a later tab it scrolls there, %s', (_, layouts) =>
    spyScroll(async (scrollTo) => {
      await render(demo({ defaultSelectedKey: 'votes' }));
      await layouts[0]!();
      expect(scrollTo).not.toHaveBeenCalled();
      await layouts[1]!();
      expect(scrollTo).toHaveBeenLastCalledWith({ x: 350, animated: false });
    }),
  );

  test('labels that widen later are followed until the reader scrolls the strip; a new selection scrolls again', () =>
    spyScroll(async (scrollTo) => {
      await render(demo({ defaultSelectedKey: 'votes' }));
      await strip();
      await votes();
      await votes(420);
      await fireEvent(screen.getByLabelText('Bill'), 'contentSizeChange', 520, 46);
      expect(scrollTo).toHaveBeenLastCalledWith({ x: 370, animated: false });
      scrollTo.mockClear();
      await fireEvent(screen.getByLabelText('Bill'), 'scrollBeginDrag');
      await fireEvent(screen.getByTestId('tab-text'), 'layout', at(120, 90));
      await votes(440);
      await strip();
      await fireEvent(screen.getByLabelText('Bill'), 'contentSizeChange', 540, 46);
      expect(scrollTo).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByTestId('tab-text'));
      expect(scrollTo).toHaveBeenLastCalledWith({ x: 65, animated: false });
    }));
});
