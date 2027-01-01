import { describe, expect, test } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { Pager } from './Pager.native';

const hold = (el: Parameters<typeof fireEvent>[0]) => fireEvent(el, 'responderGrant', { persist: () => {}, nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: 0 }, touchHistory: { touchBank: [], numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 } });
const flat = (n: unknown) => StyleSheet.flatten((n as { props: { style?: never } }).props.style) as Record<string, unknown>;
const link = (name: string) => screen.getByRole('link', { name });
const hrefFor = (o: number) => `/list?offset=${o}`;

describe('Pager', () => {
  test('the count and 44pt links that keep the scroll position', async () => {
    const { navigator } = await renderWithStore(<Pager offset={40} size={20} total={20650} hrefFor={hrefFor} style={{ marginTop: 1 }} />);
    expect(screen.getByLabelText('Pages')).toBeTruthy();
    expect(screen.getByText('Page 3 of 1,033')).toBeTruthy();
    expect(flat(link('Next page')).minHeight).toBe(44);
    expect(flat(screen.getByText('Next page')).textDecorationLine).toBe('underline');
    await fireEvent.press(link('Previous page'));
    expect(navigator.push).toHaveBeenLastCalledWith('/list?offset=20', { scroll: false });
    await fireEvent.press(link('Next page'));
    expect(navigator.push).toHaveBeenLastCalledWith('/list?offset=60', { scroll: false });
  });

  test('pressed and focused', async () => {
    await renderWithStore(<Pager offset={0} size={20} total={50} hrefFor={hrefFor} />);
    await hold(link('Next page'));
    expect(flat(link('Next page')).opacity).toBe(0.6);
    await fireEvent(link('Next page'), 'focus');
    expect(flat(link('Next page')).outlineWidth).toBe(3);
    await fireEvent(link('Next page'), 'blur');
    expect(flat(link('Next page')).outlineWidth).toBeUndefined();
  });

  test('the first and last page leave a link out; a single page draws nothing', async () => {
    const { rerender } = await renderWithStore(<Pager offset={0} size={20} total={50} hrefFor={hrefFor} labels={['Newer', 'Older']} aria-label="Bill pages" />);
    expect(screen.queryByRole('link', { name: 'Newer' })).toBeNull();
    expect(link('Older')).toBeTruthy();
    await rerender(<Pager offset={40} size={20} total={50} hrefFor={hrefFor} />);
    expect(screen.queryByRole('link', { name: 'Next page' })).toBeNull();
    await rerender(<Pager offset={0} size={20} total={20} hrefFor={hrefFor} />);
    expect(screen.toJSON()).toBeNull();
  });
});
