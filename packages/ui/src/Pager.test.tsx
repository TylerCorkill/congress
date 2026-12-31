import { describe, expect, jest, test } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider } from 'react-aria-components';
import { Pager } from './Pager';

const hrefFor = (o: number) => `/p?offset=${o}`;
const show = (offset: number, navigate = jest.fn(), total = 20650) =>
  render(
    <RouterProvider navigate={navigate as never}>
      <Pager offset={offset} size={20} total={total} hrefFor={hrefFor} className="pg" />
    </RouterProvider>,
  );

describe('Pager', () => {
  test('a middle page: the count and two links, each with its own address, 44px tall', async () => {
    const user = userEvent.setup();
    const navigate = jest.fn();
    show(40, navigate);
    const nav = screen.getByRole('navigation', { name: 'Pages' });
    expect(nav).toHaveClass('pg');
    expect(nav).toHaveTextContent('Page 3 of 1,033');
    const previous = screen.getByRole('link', { name: 'Previous page' });
    const next = screen.getByRole('link', { name: 'Next page' });
    expect(previous).toHaveAttribute('href', '/p?offset=20');
    expect(next).toHaveAttribute('href', '/p?offset=60');
    for (const l of [previous, next]) expect(l).toHaveClass('min-h-11', 'underline', 'text-accent');
    await user.click(next);
    expect(navigate).toHaveBeenCalledWith('/p?offset=60', { scroll: false });
    await user.click(previous);
    expect(navigate).toHaveBeenLastCalledWith('/p?offset=20', { scroll: false });
  });

  test('the first and last page leave a link out', () => {
    const { unmount } = show(0);
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual(['Next page']);
    unmount();
    show(20640);
    expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual(['Previous page']);
  });

  test('nothing for a single page', () => {
    const { container } = show(0, jest.fn(), 20);
    expect(container).toBeEmptyDOMElement();
  });

  test('custom labels and name', () => {
    render(<Pager offset={20} size={20} total={100} hrefFor={hrefFor} labels={['Newer', 'Older']} aria-label="Bill pages" />);
    expect(screen.getByRole('navigation', { name: 'Bill pages' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Newer' })).toHaveAttribute('href', '/p?offset=0');
    expect(screen.getByRole('link', { name: 'Older' })).toHaveAttribute('href', '/p?offset=40');
  });
});
