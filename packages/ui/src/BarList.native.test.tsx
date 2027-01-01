import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, StyleSheet } from 'react-native';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { BarList } from './BarList.native';
import { colors } from './tokens.generated';

const setWindow = (fontScale = 1) => Dimensions.set({ window: { width: 390, height: 800, scale: 2, fontScale } });
type Node = { props: Record<string, unknown> };
const flat = (n: unknown) => StyleSheet.flatten((n as Node).props.style as never) as Record<string, unknown>;
const byRole = (role: string) => screen.container.queryAll((n) => n.props.role === role);
const bars = () => screen.queryAllByTestId('bar').map((b) => flat(b).width);

const items = [
  { id: 'a', label: 'Taxation', value: 20654 },
  { id: 'b', label: 'Health', value: 10327 },
  { id: 'c', label: 'Water', value: 0 },
];

beforeEach(() => setWindow());
afterEach(() => setWindow());

describe('BarList', () => {
  test('plain rows read as label and count; bars from the longest, none for zero', async () => {
    await renderWithStore(<BarList label="Areas" items={items} style={{ marginTop: 1 }} />);
    expect(screen.getByLabelText('Areas')).toBeTruthy();
    expect(byRole('listitem').map((r) => r.props.accessibilityLabel)).toEqual(['Taxation, 20,654', 'Health, 10,327', 'Water, 0']);
    expect(bars()).toEqual(['100%', '50%']);
    expect(flat(screen.getAllByTestId('bar')[0])).toMatchObject({ minWidth: 2, backgroundColor: colors.light.mark });
    expect(screen.queryByRole('link')).toBeNull();
  });

  test('link rows navigate and are 44pt', async () => {
    const { navigator } = await renderWithStore(<BarList label="Areas" items={[{ ...items[0], href: '/a' }]} />);
    const link = screen.getByRole('link', { name: 'Taxation, 20,654' });
    expect(flat(link).minHeight).toBe(44);
    expect(flat(link).borderLeftWidth).toBeUndefined();
    await fireEvent.press(link);
    expect(navigator.push).toHaveBeenLastCalledWith('/a');
    await fireEvent(link, 'focus');
    expect(flat(screen.getByRole('link')).outlineWidth).toBe(3);
  });

  test('choices: the chosen one is checked, bold and edged; choosing it again clears', async () => {
    const onSelect = jest.fn();
    await renderWithStore(<BarList label="Areas" items={items} selected="b" onSelect={onSelect} />);
    const off = screen.getByRole('togglebutton', { name: 'Taxation, 20,654' });
    const on = screen.getByRole('togglebutton', { name: 'Health, 10,327' });
    expect(off.props.accessibilityState).toMatchObject({ checked: false });
    expect(on.props.accessibilityState).toMatchObject({ checked: true });
    expect(flat(on)).toMatchObject({ minHeight: 44, borderLeftWidth: 3, borderLeftColor: colors.light.accent });
    expect(flat(off).borderLeftColor).toBe('transparent');
    expect(flat(screen.getByText('Health')).fontFamily).toContain('700');
    await fireEvent.press(off);
    await fireEvent.press(on);
    expect(onSelect.mock.calls).toEqual([['a'], [null]]);
  });

  test('a list to choose from hangs the chosen bar in the margin, so its rows start at the heading', async () => {
    await renderWithStore(<BarList label="Areas" items={items} />);
    expect(flat(screen.getByLabelText('Areas')).marginLeft).toBeUndefined();
    await screen.rerender(<BarList label="Areas" items={items} onSelect={() => {}} />);
    // the 3px edge and 6px fill the 9px that hang
    expect(flat(screen.getByLabelText('Areas')).marginLeft).toBe(-9);
    expect(flat(screen.getByRole('togglebutton', { name: 'Taxation, 20,654' }))).toMatchObject({ borderLeftWidth: 3, paddingLeft: 6 });
  });

  test('a note is read with its row; a disabled row is plain, lined up with the choices', async () => {
    await renderWithStore(
      <BarList
        label="Stages"
        onSelect={() => {}}
        items={[
          { id: 'a', label: 'Confirmed', value: 2, note: 'median 3 days to confirm' },
          { id: 'b', label: 'Returned', value: 0, disabled: true },
        ]}
      />,
    );
    expect(screen.getByRole('togglebutton', { name: 'Confirmed, 2, median 3 days to confirm' })).toBeTruthy();
    expect(screen.getByText('median 3 days to confirm')).toBeTruthy();
    expect(screen.getAllByRole('togglebutton')).toHaveLength(1);
    expect(flat(byRole('listitem')[1])).toMatchObject({ borderLeftWidth: 3, borderLeftColor: 'transparent' });
  });

  test('pressed underlines the label', async () => {
    await renderWithStore(<BarList label="Areas" items={items} onSelect={() => {}} />);
    const row = screen.getByRole('togglebutton', { name: 'Water, 0' });
    await fireEvent(row, 'responderGrant', {
      persist: () => {},
      nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: 0 },
      touchHistory: { touchBank: [], numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 },
    });
    expect(flat(screen.getByText('Water')).textDecorationLine).toBe('underline');
  });

  test.each([
    [1, 'row'],
    [3, 'column'],
  ])('at font scale %i the label and count are a %s, both wrapping', async (scale, direction) => {
    setWindow(scale);
    await renderWithStore(<BarList label="Areas" items={items.slice(0, 1)} />);
    expect(flat(screen.getByText('Taxation').parent!).flexDirection).toBe(direction);
    expect(screen.getByText('Taxation').props.numberOfLines).toBeUndefined();
  });

  test('empty draws nothing', async () => {
    await renderWithStore(<BarList label="Areas" items={[]} />);
    expect(byRole('list')).toHaveLength(0);
  });
});
