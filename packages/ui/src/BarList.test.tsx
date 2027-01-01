import { describe, expect, jest, test } from '@jest/globals';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider } from 'react-aria-components';
import { BarList } from './BarList';
import { barPct } from './BarList.types';

const items = [
  { id: 'a', label: 'Taxation', value: 20654 },
  { id: 'b', label: 'Health', value: 10327 },
  { id: 'c', label: 'Water', value: 0 },
];
const rows = () => screen.getAllByRole('listitem');
const bar = (row: HTMLElement) => row.querySelector<HTMLElement>('[aria-hidden]');

describe('BarList', () => {
  test('a list to choose from hangs the chosen bar in the margin, so its rows start at the heading', () => {
    const { rerender } = render(<BarList label="Areas" items={items} />);
    expect(screen.getByRole('list')).not.toHaveClass('-ml-2.25');
    rerender(<BarList label="Areas" items={[items[0], { ...items[1], disabled: true }]} onSelect={() => {}} />);
    expect(screen.getByRole('list')).toHaveClass('-ml-2.25');
    // the 3px edge and 6px fill the 9px that hang, on a choice and on a row that cannot be chosen
    expect(screen.getByRole('button')).toHaveClass('border-l-3', 'pl-1.5');
    expect(rows()[1].firstElementChild).toHaveClass('border-l-3', 'pl-1.5');
  });

  test('plain rows: a named list, label and grouped count, bars from the longest, none for zero', () => {
    render(<BarList label="Areas" items={items} className="bl" />);
    expect(screen.getByRole('list', { name: 'Areas' })).toHaveClass('bl');
    expect(rows().map((r) => r.textContent)).toEqual(['Taxation, 20,654', 'Health, 10,327', 'Water, 0']);
    expect(bar(rows()[0])).toHaveStyle({ width: '100%' });
    expect(bar(rows()[0])).toHaveClass('bg-mark', 'min-w-0.5');
    expect(bar(rows()[1])).toHaveStyle({ width: '50%' });
    expect(bar(rows()[2])).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('link rows: each a 44px link with a ring, followed by keyboard', async () => {
    const navigate = jest.fn();
    render(
      <RouterProvider navigate={navigate}>
        <BarList label="Areas" items={items.map((i) => ({ ...i, href: `/a/${i.id}` }))} />
      </RouterProvider>,
    );
    const link = screen.getByRole('link', { name: /^Taxation ?, 20,654$/ });
    expect(link).toHaveClass('min-h-11', 'data-focus-visible:outline-3');
    await userEvent.tab();
    expect(link).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(navigate).toHaveBeenLastCalledWith('/a/a', undefined);
  });

  test('choosable rows: choose, move and clear by keyboard; at most one on', async () => {
    const onSelect = jest.fn();
    function Choosing() {
      const [selected, setSelected] = useState<string | null>(null);
      return (
        <BarList
          label="Areas"
          items={items}
          selected={selected}
          onSelect={(id) => {
            onSelect(id);
            setSelected(id);
          }}
        />
      );
    }
    render(<Choosing />);
    const [a, b] = screen.getAllByRole('button');
    const pressed = () => screen.getAllByRole('button').map((x) => x.getAttribute('aria-pressed'));
    expect(pressed()).toEqual(['false', 'false', 'false']);
    expect(a).toHaveClass('min-h-11', 'data-selected:font-bold', 'data-selected:border-accent');
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    expect(pressed()).toEqual(['true', 'false', 'false']);
    await userEvent.tab();
    expect(b).toHaveFocus();
    await userEvent.keyboard(' ');
    expect(pressed()).toEqual(['false', 'true', 'false']);
    await userEvent.keyboard(' ');
    expect(pressed()).toEqual(['false', 'false', 'false']);
    expect(onSelect.mock.calls).toEqual([['a'], ['b'], [null]]);
  });

  test('empty draws nothing; one row and equal counts fill the width', () => {
    const { container, rerender } = render(<BarList label="Areas" items={[]} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<BarList label="Areas" items={items.slice(1, 2)} />);
    expect(bar(rows()[0])).toHaveStyle({ width: '100%' });
    rerender(<BarList label="Areas" items={[{ id: 'x', label: 'X'.repeat(200), value: 4 }, { id: 'y', label: 'Y', value: 4 }]} />);
    expect(rows().map((r) => bar(r)!.style.width)).toEqual(['100%', '100%']);
    expect(screen.getByText('X'.repeat(200))).toHaveClass('wrap-anywhere');
  });

  test('a note sits under its bar; a disabled row is plain, lined up with the choices', () => {
    render(
      <BarList
        label="Stages"
        onSelect={() => {}}
        items={[
          { id: 'a', label: 'Confirmed', value: 2, note: 'median 3 days to confirm' },
          { id: 'b', label: 'Returned', value: 0, disabled: true },
        ]}
      />,
    );
    expect(screen.getByRole('button', { name: /median 3 days to confirm/ })).toBeInTheDocument();
    expect(screen.getByText('median 3 days to confirm')).toHaveClass('text-muted', 'font-normal');
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(rows()[1].firstElementChild).toHaveClass('border-l-3', 'pl-1.5');
  });

  test('barPct of zeroes', () => {
    expect(barPct(0, [{ id: 'a', label: 'a', value: 0 }])).toBe(0);
  });
});
