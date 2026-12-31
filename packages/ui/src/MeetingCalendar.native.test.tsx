import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, ScrollView, StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@congress/test-utils/native';
import { MeetingCalendar } from './MeetingCalendar.native';
import { colors } from './tokens.generated';

const setWindow = (width: number, fontScale = 1) => Dimensions.set({ window: { width, height: 800, scale: 2, fontScale } });
afterEach(() => setWindow(750));

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const strip = (name: string, counts: [string, number][]) => ({ name, days: new Map(counts.map(([d, n]) => [day(d), Array.from({ length: n }, (_, i) => ({ title: `${i}` }))])) });
const window = { start: day('2026-11-30'), weeks: 2, today: day('2026-12-10') };
const house = strip('House', [
  ['2026-12-01', 1],
  ['2026-12-02', 2],
  ['2026-12-03', 3],
  ['2026-12-04', 5],
  ['2026-12-07', 6],
  ['2026-12-08', 9],
  ['2026-12-09', 10],
]);
const style = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
const button = (d: string) => screen.getByRole('button', { name: new RegExp(`December ${d},`) });

describe('MeetingCalendar', () => {
  test('44-point days with counts and shades that match the input', async () => {
    await render(<MeetingCalendar {...window} strips={[house]} onSelect={() => {}} />);
    expect(screen.getByRole('header', { name: 'House, 36 meetings' })).toBeTruthy();
    const c = colors.light;
    expect(['1', '2', '3', '4', '7', '8', '9'].map((d) => style(button(d)).backgroundColor)).toEqual([c.scale2, c.scale2, c.scale3, c.scale3, c.scale4, c.scale4, c.scale5]);
    for (const n of ['1', '2', '3', '5', '6', '9', '10']) expect(screen.getByText(n)).toBeTruthy();
    expect(style(button('1'))).toMatchObject({ width: 44, height: 44, borderWidth: 1, borderColor: c.mark });
    expect(style(screen.getByLabelText('House, Thursday, December 10, no meetings, today'))).toMatchObject({ borderWidth: 3, borderColor: c.text });
    expect(screen.getByLabelText('10 or more')).toBeTruthy();
    expect(screen.getByLabelText('Today')).toBeTruthy();
  });

  test('a press chooses the day; the chosen one has a ring', async () => {
    const onSelect = jest.fn();
    await render(<MeetingCalendar {...window} strips={[house]} selected={{ strip: 'House', t: day('2026-12-08') }} onSelect={onSelect} />);
    expect(button('8').props.accessibilityState).toMatchObject({ selected: true });
    expect(button('9').props.accessibilityState).toMatchObject({ selected: false });
    expect(JSON.stringify(screen.toJSON()).split('"borderWidth":2')).toHaveLength(2);
    await fireEvent.press(button('9'));
    expect(onSelect).toHaveBeenCalledWith({ t: day('2026-12-09'), strip: 'House', list: house.days.get(day('2026-12-09')) });
  });

  test('pressed and focused', async () => {
    await render(<MeetingCalendar {...window} strips={[house]} selected={{ strip: 'Senate', t: 0 }} onSelect={() => {}} />);
    await fireEvent(button('1'), 'focus');
    expect(style(button('1')).outlineWidth).toBe(3);
    await fireEvent(button('1'), 'responderGrant', { persist: () => {}, nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: 0 }, touchHistory: { touchBank: [], numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 } });
    expect(style(button('1')).opacity).toBe(0.5);
  });

  test('the box scrolls to its right end once it is measured; squares grow with the text', async () => {
    const scrollToEnd = jest.spyOn(ScrollView.prototype as unknown as { scrollToEnd: (o: unknown) => void }, 'scrollToEnd').mockImplementation(() => {});
    setWindow(390, 3);
    await render(<MeetingCalendar {...window} strips={[house]} onSelect={() => {}} />);
    await fireEvent(screen.getByTestId('calendar-scroll'), 'contentSizeChange', 700, 400);
    expect(scrollToEnd).toHaveBeenCalledWith({ animated: false });
    expect(style(button('1')).width).toBe(57);
    scrollToEnd.mockRestore();
  });

  test('a chamber without meetings says so; so does a calendar without any', async () => {
    const view = await render(<MeetingCalendar {...window} strips={[strip('Senate', [])]} onSelect={() => {}} />);
    expect(screen.getByText('No meetings in these weeks.')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    await view.rerender(<MeetingCalendar {...window} strips={[]} onSelect={() => {}} />);
    expect(screen.getByText('No meetings in these weeks.')).toBeTruthy();
    expect(screen.queryByRole('header')).toBeNull();
  });
});
