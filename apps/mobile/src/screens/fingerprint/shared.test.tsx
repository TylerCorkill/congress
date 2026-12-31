import { describe, expect, jest, test } from '@jest/globals';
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
});
