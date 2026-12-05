import { describe, expect, test } from '@jest/globals';
import { StyleSheet, Text } from 'react-native';
import { fireEvent, renderWithStore, screen } from '@congress/test-utils/native';
import { StateTileMap, stepOf, type StateTile } from './StateTileMap.native';
import { colors, ramps } from './tokens.generated';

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
  test('draws nothing but the legend until it has a width', async () => {
    await renderWithStore(<StateTileMap tiles={tiles} aria-label="Bills per member" />);
    expect(screen.queryByLabelText('Bills per member')).toBeNull();
    expect(screen.getByText('Fewer', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('More', { includeHiddenElements: true })).toBeTruthy();
  });

  test('a custom legend', async () => {
    await renderWithStore(<StateTileMap tiles={[]} aria-label="m" legend={['Few', <Text key="m">Many</Text>]} style={{ marginTop: 1 }} />);
    expect(screen.getByText('Few', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('Many', { includeHiddenElements: true })).toBeTruthy();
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
    expect(navigator.push).toHaveBeenCalledWith('/members?state=OR');
  });

  test('a tile without a value is a dash on the neutral surface', async () => {
    await renderWithStore(<StateTileMap tiles={tiles} aria-label="m" />);
    await layout(600);
    const id = screen.getByRole('link', { name: 'ID . Idaho: no data' });
    expect(StyleSheet.flatten(id.props.style).backgroundColor).toBe(colors.light.surface2);
    expect(screen.getByText('—')).toBeTruthy();
  });

  test('shading follows the rank on the blue ramp; the current tile has a border', async () => {
    await renderWithStore(<StateTileMap tiles={tiles} aria-label="m" />);
    await layout(600);
    const ca = screen.getByLabelText('CA 30. California: 30 bills per member');
    const wa = screen.getByLabelText('WA 3.0. Washington: 3 bills per member');
    expect(StyleSheet.flatten(ca.props.style).backgroundColor).toBe(ramps.blue['800']);
    expect(StyleSheet.flatten(wa.props.style).backgroundColor).toBe(ramps.blue['100']);
    expect(StyleSheet.flatten(screen.getByRole('link', { name: /^OR/ }).props.style).borderWidth).toBe(2);
    expect(StyleSheet.flatten(wa.props.style).borderWidth).toBe(0);
  });

  test('tile size is clamped: wide screens stop at 70, narrow ones at 44 and scroll', async () => {
    await renderWithStore(<StateTileMap tiles={tiles} aria-label="m" />);
    await layout(2000);
    expect(StyleSheet.flatten(screen.getByLabelText('WA 3.0. Washington: 3 bills per member').props.style).width).toBe(70);
    await layout(200);
    expect(StyleSheet.flatten(screen.getByLabelText('WA 3.0. Washington: 3 bills per member').props.style).width).toBe(44);
  });

  test('a pressed link tile gets a border', async () => {
    await renderWithStore(<StateTileMap tiles={tiles} aria-label="m" />);
    await layout(600);
    await fireEvent(screen.getByRole('link', { name: /^ID/ }), 'responderGrant', {
      persist: () => {},
      nativeEvent: { touches: [], changedTouches: [], target: 1, timestamp: 0 },
      touchHistory: { touchBank: [], numberActiveTouches: 0, indexOfSingleActiveTouch: -1, mostRecentTimeStamp: 0 },
    });
    expect(StyleSheet.flatten(screen.getByRole('link', { name: /^ID/ }).props.style).borderWidth).toBe(2);
  });

  test('re-exports stepOf', () => {
    expect(stepOf(1, [1])).toBe(7);
  });
});
