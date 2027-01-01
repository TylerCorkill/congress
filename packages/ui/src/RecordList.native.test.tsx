import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, Linking, StyleSheet, Text as RNText, View } from 'react-native';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { RecordList, RecordRow } from './RecordList.native';
import { DetailLayout } from './RecordPage.native';
import { LoadingRows } from './LoadingRows.native';
import { Text } from './native/Text';

const setWindow = (width: number, fontScale = 1) => Dimensions.set({ window: { width, height: 800, scale: 2, fontScale } });
type Node = { props: Record<string, unknown> };
const flat = (n: unknown) => StyleSheet.flatten((n as Node).props.style as never) as Record<string, unknown>;
// The list and its items aren't accessibility elements (that would swallow their links), so by role prop.
const byRole = (role: string) => screen.container.queryAll((n) => n.props.role === role);
const row = () => byRole('listitem')[0];
const widths = () => row().children.map((c) => (typeof c === 'string' ? undefined : flat(c)?.width));

const full = { key: 'a', number: 'H.R. 1', title: 'A bill', href: '/bill/1', meta: 'Sponsor', status: 'Passed House', date: 'Dec 11', testID: 'bill-row' };

beforeEach(() => setWindow(390));
afterEach(() => {
  jest.restoreAllMocks();
  setWindow(390);
});

describe('RecordList', () => {
  test('a list of items; only the title is a link, at least 44pt tall, with the testID', async () => {
    const { navigator } = await renderWithStore(<RecordList records={[full, { ...full, key: 'b' }]} style={{ marginTop: 1 }} />);
    expect(byRole('list')).toHaveLength(1);
    expect(byRole('listitem')).toHaveLength(2);
    expect(screen.getAllByRole('link')).toHaveLength(2);
    const [link] = screen.getAllByRole('link', { name: 'A bill' });
    expect(link.props.testID).toBe('bill-row');
    expect(flat(link).minHeight).toBe(44);
    expect(screen.getAllByText('Passed House, Dec 11')).toHaveLength(2);
    await fireEvent.press(link);
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/1');
  });

  test('pressed and focused; an href with a scheme opens outside', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const { navigator } = await renderWithStore(<RecordList records={[{ ...full, href: 'https://congress.gov' }]} />);
    const link = () => screen.getByRole('link');
    await fireEvent.press(link());
    expect(open).toHaveBeenCalledWith('https://congress.gov');
    expect(navigator.push).not.toHaveBeenCalled();
    await fireEvent(link(), 'focus');
    expect(flat(link()).outlineWidth).toBe(3);
    await fireEvent(link(), 'blur');
    expect(flat(link()).outlineWidth).toBeUndefined();
    await fireEvent(link(), 'responderGrant', { persist: () => {}, nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: 0 }, touchHistory: { touchBank: [], numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 } });
    expect(flat(screen.getByText('A bill')).textDecorationLine).toBe('underline');
  });

  test('missing parts leave nothing behind; no href is text that keeps the testID', async () => {
    await renderWithStore(<RecordList records={[{ key: 'a', number: 'H.R. 1', title: 'Only', meta: '', status: false, testID: 'bill-row' }]} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByTestId('bill-row')).toBeTruthy();
    expect(row().children).toHaveLength(2);
    expect(screen.queryByText(/,/)).toBeNull();
  });

  test.each(['status', 'date'] as const)('no stray comma with only a %s', async (part) => {
    await renderWithStore(<RecordRow number="H.R. 1" title="T" {...{ [part]: 'word' }} />);
    expect(screen.getByText('word')).toBeTruthy();
    expect(screen.queryByText(/,/)).toBeNull();
  });

  test('a status that is not text goes above the date; links in meta and status work', async () => {
    const press = jest.fn();
    await renderWithStore(
      <RecordRow
        number="H.R. 1"
        title="T"
        date="Dec 11"
        meta={
          <RNText accessibilityRole="link" onPress={press}>
            who
          </RNText>
        }
        status={
          <View>
            <RNText accessibilityRole="link" onPress={press}>
              where
            </RNText>
          </View>
        }
      />,
    );
    await fireEvent.press(screen.getByRole('link', { name: 'who' }));
    await fireEvent.press(screen.getByRole('link', { name: 'where' }));
    expect(press).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Dec 11')).toBeTruthy();
    expect(screen.queryByText(/,/)).toBeNull();
  });

  test.each([
    [820, [128, undefined, 130]],
    [1200, [150, undefined, 330]],
  ])('at %ipt: three columns, the date muted', async (width, expected) => {
    setWindow(width);
    await renderWithStore(<RecordList records={[full]} />);
    expect(flat(row()).flexDirection).toBe('row');
    expect(widths()).toEqual(expected);
    expect(screen.queryByText(/,/)).toBeNull();
    expect(flat(screen.getByText('Dec 11')).textAlign).toBe(width > 1100 ? 'right' : undefined);
  });

  test('a sentence sits under the meta line and the date at the right', async () => {
    setWindow(820);
    await renderWithStore(<RecordList statusLayout="sentence" records={[full]} />);
    expect(flat(screen.getByText('Dec 11')).textAlign).toBe('right');
    expect(screen.getByText('Passed House')).toBeTruthy();
  });

  test.each([
    ['stacked', 1200, 1, true],
    ['large text', 1200, 2, false],
  ])('%s is one column', async (_, width, scale, stacked) => {
    setWindow(width, scale);
    await renderWithStore(<RecordList stacked={stacked} records={[full]} />);
    expect(flat(row()).flexDirection).toBe('column');
  });

  test('beside the frames of a DetailLayout the columns narrow, and LoadingRows match', async () => {
    setWindow(1200);
    await renderWithStore(
      <DetailLayout aside={<View />}>
        <RecordList records={[full]} />
        <LoadingRows rows={1} label="Loading" />
      </DetailLayout>,
    );
    expect(widths()).toEqual([130, undefined, 150]);
    const loading = screen.getByTestId('loading-row', { includeHiddenElements: true });
    expect(flat(loading.children[0]).width).toBe(130);
    expect(flat(loading.children[2]).width).toBe(150);
  });

  test('loading takes the meta line; no records, nothing', async () => {
    const { rerender } = await renderWithStore(<RecordList records={[{ ...full, loading: true }]} />);
    expect(screen.getByText('Loading details')).toBeTruthy();
    expect(screen.queryByText('Sponsor')).toBeNull();
    await rerender(<RecordList records={[]} />);
    expect(byRole('list')).toHaveLength(0);
  });
});

describe('party tags', () => {
  test('a row keeps "(R-PA)" whole, in a plain line or inside elements', async () => {
    await renderWithStore(<RecordRow {...full} meta="Glenn Thompson (R-PA), 12 supporters" />);
    expect(screen.getByText('Glenn Thompson (R-\u2060PA), 12 supporters')).toBeTruthy();
    await renderWithStore(
      <RecordRow
        {...full}
        meta={
          <RNText>
            <RNText>(I-VT)</RNText>
            {' and '}
            <View />
          </RNText>
        }
      />,
    );
    expect(screen.getByText('(I-\u2060VT)')).toBeTruthy();
    await renderWithStore(<RecordRow {...full} meta={['Angus King (I-ME)', <View key="v" />]} />);
    expect(screen.getByText('Angus King (I-\u2060ME)')).toBeTruthy();
  });
});

describe('a sentence that is cut short', () => {
  test('is not nested in another Text, where numberOfLines would do nothing', async () => {
    await renderWithStore(<RecordRow {...full} statusLayout="sentence" status={<Text numberOfLines={2}>Official wording.</Text>} />);
    let outer = screen.getByText('Official wording.').parent;
    while (outer && outer.type !== 'Text') outer = outer.parent;
    expect(outer).toBeNull();
  });
});
