import { describe, expect, jest, test } from '@jest/globals';
import { fireEvent, render, screen } from '@congress/test-utils/render';
import type { FPItem } from '@congress/core/fingerprint';
import { StandingCharts } from './shared';

const items: FPItem[] = [
  { area: 'Health', stage: 'Introduced', introduced: '2025-01-10', party: 'D', congress: 119 },
  { area: 'Health', stage: 'Law', introduced: '2025-02-10', party: 'R', congress: 119 },
  { area: 'Taxation', stage: 'Passed House', introduced: '2024-03-10', party: 'I', congress: 118 },
];

const now = Date.UTC(2025, 5, 1);

describe('StandingCharts', () => {
  test('a Congress: reach bars and a month chart', () => {
    render(<StandingCharts items={items} congress={119} now={now} />);
    expect(screen.getByRole('heading', { name: 'Where they stand' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Introduced per month' })).toBeInTheDocument();
    expect(screen.getByText('Became law')).toBeInTheDocument();
  });

  test('a whole career: one bar per Congress that picks the Congress', () => {
    const onCongress = jest.fn();
    render(<StandingCharts items={items} congress={null} now={now} onCongress={onCongress} />);
    expect(screen.getByRole('heading', { name: 'Introduced per Congress' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('img').querySelector('[style*="cursor"]')!);
    expect(onCongress).toHaveBeenCalledWith(expect.any(Number));
  });
});
