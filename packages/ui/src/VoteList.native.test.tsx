import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, Linking, StyleSheet } from 'react-native';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { VoteList } from './VoteList.native';
import { colors } from './tokens.generated';

const setWindow = (width: number, fontScale = 1) => Dimensions.set({ window: { width, height: 800, scale: 2, fontScale } });
type Node = { props: Record<string, unknown> };
const flat = (n: unknown) => StyleSheet.flatten((n as Node).props.style as never) as Record<string, unknown>;
const HIDDEN = { includeHiddenElements: true };
const byRole = (role: string) => screen.container.queryAll((n) => n.props.role === role);
const row = () => byRole('listitem')[0];
const widths = () => row().children.map((c) => (typeof c === 'string' ? undefined : flat(c)?.width));
const hidden = (text: string | RegExp) => screen.getByText(text, HIDDEN);

const full = {
  key: 'a',
  number: 'House vote 355',
  date: 'Dec 11',
  title: 'A bill',
  href: '/vote/1',
  question: 'On Passage',
  measure: 'H.R. 1',
  measureHref: '/bill/1',
  yes: 376,
  no: 43,
  result: 'Passed',
  testID: 'vote-row',
};
const sentence = 'House vote 355, Dec 11. A bill. On Passage, H.R. 1. 376 yes, 43 no. Passed';

beforeEach(() => setWindow(390));
afterEach(() => {
  jest.restoreAllMocks();
  setWindow(390);
});

describe('VoteList', () => {
  test('the title link reads the row; the measure is its own link; both 44pt', async () => {
    const { navigator } = await renderWithStore(<VoteList votes={[full]} style={{ marginTop: 1 }} />);
    expect(byRole('list')).toHaveLength(1);
    expect(screen.getAllByRole('link')).toHaveLength(2);
    const title = screen.getByRole('link', { name: sentence });
    const measure = screen.getByRole('link', { name: 'H.R. 1' });
    expect(title.props.testID).toBe('vote-row');
    expect(flat(title).minHeight).toBe(44);
    expect(flat(measure).minHeight).toBe(44);
    await fireEvent.press(title);
    expect(navigator.push).toHaveBeenLastCalledWith('/vote/1');
    await fireEvent.press(measure);
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/1');
    // what the label says isn't read a second time
    expect(screen.queryByText('Passed')).toBeNull();
    expect(screen.queryByText('On Passage,')).toBeNull();
    expect(hidden('Passed')).toBeTruthy();
    expect(flat(hidden('43 no')).color).toBe(colors.light.no);
    expect(flat(hidden('376 yes')).color).toBe(colors.light.yes);
    expect(hidden('43 no').props.maxFontSizeMultiplier).toBeGreaterThan(2);
  });

  test('pressed and focused measure; an outside address', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderWithStore(<VoteList votes={[{ ...full, measureHref: 'https://congress.gov' }]} />);
    const measure = () => screen.getByRole('link', { name: 'H.R. 1' });
    await fireEvent.press(measure());
    expect(open).toHaveBeenCalledWith('https://congress.gov');
    await fireEvent(measure(), 'responderGrant', { persist: () => {}, nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: 0 }, touchHistory: { touchBank: [], numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 } });
    expect(flat(measure()).opacity).toBe(0.6);
    await fireEvent(measure(), 'focus');
    expect(flat(measure()).outlineWidth).toBe(3);
  });

  test('without hrefs everything is read as text', async () => {
    await renderWithStore(<VoteList votes={[{ key: 'a', number: 'N', title: 'T', measure: 'H.R. 1', question: 'Q', totalsPending: true }]} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('N')).toBeTruthy();
    expect(screen.getByText('Q, H.R. 1')).toBeTruthy();
    expect(screen.getByLabelText('Totals loading')).toBeTruthy();
  });

  test.each([
    ['not available', { noTotalsReason: 'Needs a key.' }, true],
    ['0 to 0', { yes: 0, no: 0 }, false],
  ])('totals %s', async (_, extra, reason) => {
    await renderWithStore(<VoteList votes={[{ key: 'a', number: 'N', title: 'T', ...extra }]} />);
    expect(screen.getByText('No totals')).toBeTruthy();
    expect(screen.queryByText('Needs a key.') !== null).toBe(reason);
    expect(screen.queryByText(/ yes/)).toBeNull();
  });

  test('a loading row reads as one and keeps the testID', async () => {
    await renderWithStore(<VoteList votes={[{ key: 'a', number: 'House vote 1', date: 'Dec 11', loading: true, testID: 'vote-row' }]} />);
    expect(screen.getByTestId('vote-row').props.accessibilityLabel).toBe('House vote 1, Dec 11, loading');
    expect(screen.getByText('Loading', HIDDEN)).toBeTruthy();
  });

  test.each([
    [820, [128, undefined, 220]],
    [1200, [150, undefined, 290]],
  ])('at %ipt: three columns with the date under the number', async (width, expected) => {
    setWindow(width);
    await renderWithStore(<VoteList votes={[full]} />);
    expect(widths()).toEqual(expected);
    expect(hidden('House vote 355')).toBeTruthy();
    expect(hidden('Dec 11')).toBeTruthy();
  });

  test.each([
    ['stacked', 1, true],
    ['large text', 2, false],
  ])('%s is one column', async (_, scale, stacked) => {
    setWindow(1200, scale);
    await renderWithStore(<VoteList stacked={stacked} votes={[full]} />);
    expect(flat(row()).flexDirection).toBe('column');
  });

  test('wide without a date; totals still coming under a link', async () => {
    setWindow(820);
    await renderWithStore(<VoteList votes={[{ key: 'a', number: 'N', title: 'T', href: '/v', totalsPending: true }]} />);
    expect(screen.getByRole('link', { name: 'N. T. Totals loading' })).toBeTruthy();
    expect(screen.queryByLabelText('Totals loading')).toBeNull();
  });

  test('no votes, nothing', async () => {
    await renderWithStore(<VoteList votes={[]} />);
    expect(byRole('list')).toHaveLength(0);
  });
});
