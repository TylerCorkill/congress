import { describe, expect, jest, test } from '@jest/globals';
import { fireEvent, render, screen } from '@congress/test-utils/render';
import type { FPItem } from '@congress/core/fingerprint';
import { FingerprintCharts } from './shared';

const items: FPItem[] = [
  { area: 'Health', stage: 'Introduced', introduced: '2025-01-10', party: 'D', congress: 119 },
  { area: 'Health', stage: 'Law', introduced: '2025-02-10', party: 'R', congress: 119 },
  { area: 'Taxation', stage: 'Passed House', introduced: '2024-03-10', party: 'I', congress: 118 },
];

const base = { items, now: Date.UTC(2025, 5, 1), picked: null as string | null, onPick: jest.fn() };

describe('FingerprintCharts', () => {
  test('a Congress: treemap, reach bars and a month chart', () => {
    render(<FingerprintCharts {...base} congress={119} extra={<p>extra row</p>} />);
    expect(screen.getByRole('img', { name: 'Bills by policy area, 119th Congress' })).toBeInTheDocument();
    expect(screen.getByText('extra row')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Where they stand' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Introduced per month' })).toBeInTheDocument();
    expect(screen.getByText('Became law')).toBeInTheDocument();
  });

  test('a whole career: one bar per Congress that picks the Congress', () => {
    const onCongress = jest.fn();
    render(<FingerprintCharts {...base} congress={null} split height={180} scopeNote="the party's" onCongress={onCongress} />);
    expect(screen.getByRole('img', { name: 'Bills by policy area, all congresses' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Introduced per Congress' })).toBeInTheDocument();
    const bar = screen.getAllByRole('img')[1].querySelector('[style*="cursor"]');
    expect(bar).not.toBeNull();
    fireEvent.click(bar!);
    expect(onCongress).toHaveBeenCalledWith(expect.any(Number));
  });

  test('picking a tile reports its area', () => {
    const onPick = jest.fn();
    render(<FingerprintCharts {...base} onPick={onPick} congress={119} picked="Health" />);
    fireEvent.click(screen.getAllByRole('img')[0].querySelector('[style*="cursor"]')!);
    expect(onPick).toHaveBeenCalledWith(expect.any(String));
  });
});
