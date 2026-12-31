import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, StyleSheet } from 'react-native';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { StatTiles } from './StatTiles.native';
import { colors } from './tokens.generated';

const setWindow = (width: number, fontScale = 1) => Dimensions.set({ window: { width, height: 800, scale: 2, fontScale } });
afterEach(() => setWindow(750));

const items = [
  { label: 'Bills', value: 20654 },
  { label: 'Laws', value: 0 },
];
const style = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) as Record<string, unknown>;
const columnWidth = () => style(screen.getByLabelText('Bills: 20,654').parent!).width;

describe('StatTiles', () => {
  test.each([
    [750, 1, '25%'],
    [750, 2, '50%'],
    [390, 1, '50%'],
    [390, 2, '100%'],
  ])('at %i points and text %f each tile is %s wide', async (width, scale, expected) => {
    setWindow(width, scale);
    await renderWithStore(<StatTiles items={items} />);
    expect(columnWidth()).toBe(expected);
  });

  test('each tile reads its label and count, with a line over it', async () => {
    await renderWithStore(<StatTiles items={items} />);
    const tile = screen.getByLabelText('Laws: 0');
    expect(style(tile)).toMatchObject({ borderTopWidth: 1, borderTopColor: colors.light.borderStrong, minHeight: 44 });
    expect(screen.queryByRole('link')).toBeNull();
  });

  test('a tile with href opens it; one with onPress does that instead', async () => {
    const onPress = jest.fn();
    const { navigator: nav } = await renderWithStore(
      <StatTiles
        routerOptions={{ scroll: false }}
        items={[
          { label: 'Reports', value: 2, href: '/reports' },
          { label: 'Nominations', value: 3, href: '/nominations', onPress },
          { label: 'Bills', value: 4, onPress },
        ]}
      />,
    );
    const link = screen.getByRole('link', { name: 'Reports: 2' });
    expect(style(link).minHeight).toBe(44);
    expect(style(screen.getByText('Reports'))).toMatchObject({ color: colors.light.accent, textDecorationLine: 'underline' });
    await fireEvent(link, 'focus');
    expect(style(screen.getByRole('link', { name: 'Reports: 2' })).outlineWidth).toBe(3);
    // the responder grant holds the Pressable down, so its pressed style applies
    await fireEvent(link, 'responderGrant', { persist: () => {}, nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: 0 }, touchHistory: { touchBank: [], numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 } });
    expect(style(screen.getByRole('link', { name: 'Reports: 2' })).opacity).toBe(0.5);
    await fireEvent.press(link);
    expect(nav.push).toHaveBeenCalledWith('/reports', { scroll: false });
    await fireEvent.press(screen.getByRole('link', { name: 'Nominations: 3' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Bills: 4' }));
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(nav.push).toHaveBeenCalledTimes(1);
  });

  test('nothing without items', async () => {
    const { toJSON } = await renderWithStore(<StatTiles items={[]} />);
    expect(JSON.stringify(toJSON())).not.toContain('list');
  });
});
