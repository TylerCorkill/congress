import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, StyleSheet, Text as RNText } from 'react-native';
import { fireEvent, render, screen } from '@congress/test-utils/native';
import { ActionList } from './ActionList.native';

const setWindow = (width: number, fontScale = 1) => Dimensions.set({ window: { width, height: 800, scale: 2, fontScale } });
type Node = { props: Record<string, unknown> };
const flat = (n: unknown) => StyleSheet.flatten((n as Node).props.style as never) as Record<string, unknown>;
const byRole = (role: string) => screen.container.queryAll((n) => n.props.role === role);

beforeEach(() => setWindow(390));
afterEach(() => setWindow(390));

describe('ActionList', () => {
  test('rows of date, sentence, official wording and the chamber before meta, with working links', async () => {
    const press = jest.fn();
    await render(
      <ActionList
        style={{ marginTop: 1 }}
        actions={[
          {
            date: 'Dec 11',
            text: (
              <RNText accessibilityRole="link" onPress={press}>
                Passed.
              </RNText>
            ),
            official: 'On passage Passed.',
            chamber: 'House',
            meta: 'Agriculture',
          },
          { date: 'Dec 9', text: 'Introduced.' },
        ]}
      />,
    );
    expect(byRole('list')).toHaveLength(1);
    expect(byRole('listitem')).toHaveLength(2);
    expect(screen.getByText('House, Agriculture')).toBeTruthy();
    expect(screen.getByText('On passage Passed.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Passed.' }));
    expect(press).toHaveBeenCalled();
    expect(flat(byRole('listitem')[0]).flexDirection).toBe('column');
  });

  test.each([
    [{ chamber: 'House' }, 'House'],
    [{ meta: 'Extra' }, 'Extra'],
  ])('no stray comma with %o', async (extra, text) => {
    await render(<ActionList actions={[{ date: 'D', text: 'T', ...extra }]} />);
    expect(screen.getByText(text)).toBeTruthy();
    expect(screen.queryByText(/,/)).toBeNull();
  });

  test.each([
    [820, 1, 'row', 128],
    [1200, 1, 'row', 150],
    [1200, 2, 'column', undefined],
  ])('at %ipt and font scale %i', async (width, scale, direction, date) => {
    setWindow(width, scale);
    await render(<ActionList actions={[{ date: 'D', text: 'T' }]} />);
    const [row] = byRole('listitem');
    expect(flat(row).flexDirection).toBe(direction);
    expect(flat(row.children[0])?.width).toBe(date);
  });

  test('nothing without actions', async () => {
    await render(<ActionList actions={[]} />);
    expect(byRole('list')).toHaveLength(0);
  });
});
