import { afterEach, describe, expect, test } from '@jest/globals';
import { Dimensions, StyleSheet } from 'react-native';
import { fireEvent, renderWithStore, screen, within } from '@congress/test-utils/native';
import { StateTileMap, type StateTile } from './StateTileMap.native';
import { colors } from './tokens.generated';

const tiles: StateTile[] = [
  { code: 'OR', col: 2, row: 3, value: 12, label: 'Oregon: 12 bills per member', href: '/members?state=OR', current: true },
  { code: 'WA', col: 1, row: 1, value: 3, text: '3.0', label: 'Washington: 3 bills per member' },
  { code: 'ID', col: 3, row: 2, value: null, label: 'Idaho: no data', href: '/members?state=ID' },
  { code: 'CA', col: 1, row: 4, value: 30, label: 'California: 30 bills per member' },
];

// The map measures its own width before drawing the grid.
async function layout(width: number) {
  const host = screen.root!.children[0] as unknown as Parameters<typeof fireEvent>[0];
  await fireEvent(host, 'layout', { nativeEvent: { layout: { width, height: 100, x: 0, y: 0 } } });
}

describe('StateTileMap', () => {
  const legend = () => screen.getAllByLabelText(/^[\d.,]+( to [\d.,]+)?$/).map((n) => n.props.accessibilityLabel);

  test('without numbers the tiles fit the width under 44 points, and still read them', async () => {
    await renderWithStore(<StateTileMap tiles={tiles} aria-label="m" numbers={false} />);
    await layout(358);
    // the number is left out of the tile and still read
    const or = screen.getByRole('link', { name: 'OR 12. Oregon: 12 bills per member' });
    expect(box(/^OR/)).toMatchObject({ width: 26, height: 26, paddingHorizontal: 1 });
    expect(within(or).getByText('OR')).toBeTruthy();
    expect(within(or).queryByText('12')).toBeNull();
  });

  test('draws nothing but the legend until it has a width', async () => {
    await renderWithStore(<StateTileMap tiles={tiles} unit="bills per member" aria-label="Bills per member" />);
    expect(screen.queryByLabelText('Bills per member')).toBeNull();
    expect(legend()).toEqual(['3.0', '12', '30']);
    expect(screen.getByText('bills per member')).toBeTruthy();
  });

  test('no tiles, no legend', async () => {
    await renderWithStore(<StateTileMap tiles={[]} aria-label="m" style={{ marginTop: 1 }} />);
    expect(screen.queryByText(/\d/)).toBeNull();
  });

  test('tiles read as code, shown number and label; linked tiles navigate', async () => {
    const { navigator } = await renderWithStore(<StateTileMap tiles={tiles} aria-label="Bills per member" />);
    await layout(600);
    expect(screen.getByLabelText('Bills per member').props.accessibilityRole).toBe('list');
    const or = screen.getByRole('link', { name: 'OR 12. Oregon: 12 bills per member' });
    expect(or.props.accessibilityState.selected).toBe(true);
    expect(screen.getByLabelText('WA 3.0. Washington: 3 bills per member')).toBeTruthy();
    expect(screen.getByLabelText('CA 30. California: 30 bills per member')).toBeTruthy();
    await fireEvent.press(or);
    expect(navigator.push).toHaveBeenCalledWith('/members?state=OR', undefined);
  });

  const box = (name: string | RegExp) => StyleSheet.flatten(screen.getByLabelText(name).props.style);

  test('a tile without a value is a dash, and 0 a 0, on the plain tile', async () => {
    await renderWithStore(<StateTileMap tiles={[...tiles, { code: 'AZ', col: 5, row: 5, value: 0, text: '0.0', label: 'Arizona' }]} aria-label="m" />);
    await layout(600);
    expect(box('ID . Idaho: no data').backgroundColor).toBe(colors.light.bg);
    expect(box('AZ 0. Arizona').backgroundColor).toBe(colors.light.bg);
    expect(screen.getByText('—')).toBeTruthy();
    expect(legend()[0]).toBe('0');
  });

  test('the neutral steps follow the rank, square with a mark border; the current tile has a ring in its text colour', async () => {
    await renderWithStore(<StateTileMap tiles={tiles} aria-label="m" />);
    await layout(600);
    expect(box(/^CA 30/)).toMatchObject({ backgroundColor: colors.light.scale5, borderWidth: 1, borderColor: colors.light.mark });
    expect(box(/^CA 30/).borderRadius).toBeUndefined();
    expect(box(/^WA/).backgroundColor).toBe(colors.light.scale2);
    expect(box(/^OR/)).toMatchObject({ backgroundColor: colors.light.scale3, borderWidth: 3, borderColor: colors.light.onScaleLow });
  });

  test('tile size is clamped: wide screens stop at 70, narrow ones at 44 and scroll', async () => {
    await renderWithStore(<StateTileMap tiles={tiles} aria-label="m" />);
    await layout(2000);
    expect(box(/^WA/).width).toBe(70);
    await layout(200);
    expect(box(/^WA/)).toMatchObject({ width: 44, height: 44 });
  });

  test('every linked tile takes keyboard focus with the 3px ring and opens', async () => {
    const { navigator } = await renderWithStore(<StateTileMap tiles={tiles} aria-label="m" routerOptions={{ scroll: false }} />);
    await layout(600);
    for (const tile of tiles.filter((x) => x.href)) {
      const link = () => screen.getByRole('link', { name: new RegExp(`^${tile.code}`) });
      await fireEvent(link(), 'focus');
      expect(StyleSheet.flatten(link().props.style)).toMatchObject({ outlineWidth: 3, outlineColor: colors.light.accent });
      await fireEvent.press(link());
      expect(navigator.push).toHaveBeenLastCalledWith(tile.href as string, { scroll: false });
      await fireEvent(link(), 'blur');
      expect(StyleSheet.flatten(link().props.style).outlineWidth).toBeUndefined();
    }
  });

  test('a pressed link tile gets a border; the current one keeps its ring', async () => {
    await renderWithStore(<StateTileMap tiles={tiles} aria-label="m" />);
    await layout(600);
    const hold = (name: RegExp) =>
      fireEvent(screen.getByRole('link', { name }), 'responderGrant', {
        persist: () => {},
        nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: 0 },
        touchHistory: { touchBank: [], numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 },
      });
    await hold(/^ID/);
    expect(box(/^ID/).borderWidth).toBe(2);
    await hold(/^OR/);
    expect(box(/^OR/).borderWidth).toBe(3);
  });
});

describe('at a large text size', () => {
  const window = Dimensions.get('window');
  afterEach(() => Dimensions.set({ window }));

  test.each([
    [1, 14],
    [2, 14 * 1.3],
  ])('font scale %s: a legend swatch is %s wide, and a tile keeps room round its number', async (fontScale, size) => {
    Dimensions.set({ window: { ...window, fontScale } });
    await renderWithStore(<StateTileMap tiles={tiles} aria-label="Bills per member" />);
    const swatch = screen.getByLabelText('12').children[0] as unknown as { props: { style: object } };
    expect(StyleSheet.flatten(swatch.props.style)).toMatchObject({ width: size, height: size });
    await layout(390);
    // on a phone the map scrolls at its smallest tile, which grows with the text
    expect(StyleSheet.flatten(screen.getByLabelText(/^WA 3\.0/).props.style)).toMatchObject({ height: Math.round((size / 14) * 44) });
    expect(StyleSheet.flatten(screen.getAllByText('3.0')[0].parent!.props.style)).toMatchObject({ paddingHorizontal: 4 });
    expect(screen.getAllByText('3.0')[0].props).toMatchObject({ numberOfLines: 1, adjustsFontSizeToFit: true });
  });
});
