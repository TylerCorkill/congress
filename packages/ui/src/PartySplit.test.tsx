import { describe, expect, test } from '@jest/globals';
import { render, screen, within } from '@testing-library/react';
import { PartySplit } from './PartySplit';
import { partySplit } from './PartySplit.types';

const bar = (c: HTMLElement) => [...c.querySelector('[aria-hidden="true"]')!.children] as HTMLElement[];

describe('PartySplit', () => {
  test('the bar runs D, I, R in proportion and is hidden; the counts are a list, largest first', () => {
    const { container } = render(<PartySplit counts={{ D: 269, R: 1284, I: 3 }} className="x" />);
    expect(bar(container).map((s) => [s.className, s.style.flexGrow])).toEqual([
      ['min-w-0.5 bg-dem', '269'],
      ['min-w-0.5 bg-ind', '3'],
      ['min-w-0.5 bg-rep', '1284'],
    ]);
    const rows = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(rows.map((r) => r.textContent)).toEqual(['Republicans 1,284', 'Democrats 269', 'Independents 3']);
    expect(container.firstChild).toHaveClass('x');
  });

  test('a party with nobody has no segment or row', () => {
    const { container } = render(<PartySplit counts={{ D: 0, R: 2 }} />);
    expect(bar(container)).toHaveLength(1);
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  test('nobody at all: a bar in the border color and no rows', () => {
    const { container } = render(<PartySplit counts={{}} />);
    expect(bar(container).map((s) => s.className)).toEqual(['flex-1 bg-line']);
    expect(screen.queryByRole('list')).toBeNull();
  });

  test('ties keep the bar’s order', () => {
    expect(partySplit({ R: 1, I: 1, D: 1 }).rows.map((r) => r.party)).toEqual(['D', 'I', 'R']);
  });
});
