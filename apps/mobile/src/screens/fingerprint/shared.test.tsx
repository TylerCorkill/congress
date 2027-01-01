import { describe, expect, jest, test } from '@jest/globals';
import { Dimensions, type ScaledSize } from 'react-native';
import { render, screen } from '@congress/test-utils/native';
import { StandingCharts } from './shared';

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

describe('StandingCharts', () => {
  test('one Congress: where they stand, and the bills by month', async () => {
    await render(<StandingCharts items={[{ area: 'Health', stage: 'Law', introduced: '2025-02-01', congress: 119 }]} congress={119} now={Date.UTC(2025, 5, 1)} />);
    expect(screen.getByText('Where they stand')).toBeTruthy();
    expect(screen.getByText('Introduced per month')).toBeTruthy();
    expect(screen.getByTestId('chart:MonthBars')).toBeTruthy();
  });

  test('every Congress at once: one bar per Congress', async () => {
    await render(<StandingCharts items={[]} congress={null} now={0} />);
    expect(screen.getByText('Introduced per Congress')).toBeTruthy();
    expect(screen.getByTestId('chart:CongressBars')).toBeTruthy();
  });

  test('on a tablet the two charts sit side by side', async () => {
    jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);
    await render(<StandingCharts items={[]} congress={119} now={Date.UTC(2025, 5, 1)} />);
    expect(screen.getByTestId('chart:BarRows')).toBeTruthy();
    jest.restoreAllMocks();
  });
});
