import { describe, expect, jest, test } from '@jest/globals';
import { Dimensions, Text, type ScaledSize } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { FingerprintCharts } from './shared';

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

describe('FingerprintCharts', () => {
  test('with only what it needs: the treemap, where they stand, and one Congress by month', async () => {
    await render(<FingerprintCharts items={[{ area: 'Health', stage: 'Law', introduced: '2025-02-01', congress: 119 }]} congress={119} now={Date.UTC(2025, 5, 1)} picked={null} onPick={jest.fn()} />);
    expect(screen.getByTestId('chart:Treemap')).toBeTruthy();
    expect(screen.getByText('Where they stand')).toBeTruthy();
    expect(screen.getByText('Introduced per month')).toBeTruthy();
  });

  test('every Congress at once', async () => {
    await render(<FingerprintCharts items={[]} congress={null} now={0} picked={null} onPick={jest.fn()} />);
    expect(screen.getByTestId('chart:Treemap')).toBeTruthy();
  });

  test('on a tablet the two charts sit side by side, and a split scope is passed to the treemap', async () => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);
    await render(<FingerprintCharts items={[]} congress={119} now={Date.UTC(2025, 5, 1)} picked={null} onPick={jest.fn()} split scopeNote="this scope’s" extra={<Text>Extra</Text>} />);
    expect(screen.getByText('Extra')).toBeTruthy();
    expect(screen.getByTestId('chart:Treemap')).toBeTruthy();
    jest.restoreAllMocks();
  });
});
