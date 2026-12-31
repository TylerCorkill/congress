import { describe, expect, test } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { renderWithStore, screen } from '@congress/test-utils/native';
import { PartySplit } from './PartySplit.native';
import { colors } from './tokens.generated';

const style = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID, { includeHiddenElements: true }).props.style);

describe('PartySplit', () => {
  test('segments in proportion, rows largest first and read as name and number', async () => {
    await renderWithStore(<PartySplit counts={{ D: 269, R: 1284, I: 3 }} style={{ marginTop: 1 }} />);
    expect(style('split-D')).toMatchObject({ flexGrow: 269, minWidth: 2, backgroundColor: colors.light.dem });
    expect(style('split-I')).toMatchObject({ flexGrow: 3, backgroundColor: colors.light.ind });
    expect(style('split-R')).toMatchObject({ flexGrow: 1284, backgroundColor: colors.light.rep });
    expect(screen.queryByTestId('split-D')).toBeNull();
    expect(screen.getAllByLabelText(/: /).map((r) => r.props.accessibilityLabel)).toEqual(['Republicans: 1,284', 'Democrats: 269', 'Independents: 3']);
  });

  test('a party with nobody has no segment or row', async () => {
    await renderWithStore(<PartySplit counts={{ R: 2, I: 0 }} />);
    expect(screen.queryByTestId('split-I', { includeHiddenElements: true })).toBeNull();
    expect(screen.getAllByLabelText(/: /)).toHaveLength(1);
  });

  test('nobody at all: a bar in the border color and no rows', async () => {
    await renderWithStore(<PartySplit counts={{}} />);
    expect(style('split-none').backgroundColor).toBe(colors.light.border);
    expect(screen.queryAllByLabelText(/: /)).toHaveLength(0);
  });
});
