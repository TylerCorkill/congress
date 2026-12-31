import { describe, expect, jest, test } from '@jest/globals';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider } from 'react-aria-components';
import { RecordList, RecordRow } from './RecordList';

const full = { key: 'a', number: 'H.R. 1', title: 'A bill', href: '/bill/1', meta: 'Sponsor', status: 'Passed House', date: 'Dec 11', testID: 'bill-row' };
const item = () => screen.getByRole('listitem');

describe('RecordList', () => {
  test('a list of items in which only the title is a link, through the router', async () => {
    const navigate = jest.fn();
    render(
      <RouterProvider navigate={navigate}>
        <RecordList records={[full, { ...full, key: 'b', testID: undefined }]} className="rl" />
      </RouterProvider>,
    );
    expect(screen.getByRole('list')).toHaveClass('rl', 'border-b');
    const [row, second] = screen.getAllByRole('listitem');
    expect(second).not.toHaveAttribute('data-testid');
    expect(row).toHaveAttribute('data-testid', 'bill-row');
    expect(within(row).getAllByRole('link')).toHaveLength(1);
    expect(screen.queryByRole('heading')).toBeNull();
    expect(row).toHaveTextContent('H.R. 1A billSponsorPassed House, Dec 11');
    expect(screen.getAllByText('Passed House')[0].className).not.toMatch(/bg-|text-(?!ink)|rounded/);
    await userEvent.click(within(row).getByRole('link', { name: 'A bill' }));
    expect(navigate).toHaveBeenCalledWith('/bill/1', undefined);
  });

  test('links in meta and status work and are underlined', async () => {
    const navigate = jest.fn();
    render(
      <RouterProvider navigate={navigate}>
        <RecordList records={[{ ...full, meta: <a href="#m">who</a>, status: <a href="#s">where</a> }]} />
      </RouterProvider>,
    );
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual(['A bill', 'who', 'where']);
    expect(screen.getByRole('link', { name: 'who' }).parentElement).toHaveClass('[&_a]:underline');
    expect(screen.getByRole('link', { name: 'where' }).parentElement).toHaveClass('[&_a]:underline');
  });

  test('missing parts leave nothing behind; no href is text', () => {
    render(<RecordList records={[{ key: 'a', number: 'H.R. 1', title: 'Only a title', meta: '', status: false }]} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(item().textContent).toBe('H.R. 1Only a title');
    expect(item().children).toHaveLength(2);
  });

  test.each([
    [{ status: 'Passed' }, 'H.R. 1TPassed'],
    [{ date: 'Dec 11' }, 'H.R. 1TDec 11'],
  ])('no stray comma with %o', (extra, text) => {
    render(<RecordList records={[{ key: 'a', number: 'H.R. 1', title: 'T', ...extra }]} />);
    expect(item().textContent).toBe(text);
  });

  test('a phrase: four columns from 1100, and the comma only on a phone', () => {
    render(<RecordList records={[full]} />);
    expect(item()).toHaveClass('tablet:grid-cols-[128px_minmax(0,1fr)_130px]', 'desktop:grid-cols-[150px_minmax(0,1fr)_290px]');
    expect(item().lastElementChild).toHaveClass('desktop:grid-cols-[170px_100px]');
    expect(screen.getByText(',', { exact: false, selector: 'span.tablet\\:hidden' })).toBeInTheDocument();
    expect(screen.getByText('Dec 11')).toHaveClass('tablet:text-muted', 'desktop:col-start-2');
  });

  test('a sentence sits under the meta line, and the date alone at the right', () => {
    render(<RecordList statusLayout="sentence" records={[full]} />);
    expect(screen.getByText('Passed House').previousElementSibling).toHaveTextContent('Sponsor');
    expect(item().lastElementChild?.textContent).toBe('Dec 11');
    expect(screen.getByText('Dec 11')).toHaveClass('block', 'tablet:text-right');
  });

  test.each(['phrase', 'sentence'] as const)('stacked keeps the phone layout (%s)', (statusLayout) => {
    render(<RecordList stacked statusLayout={statusLayout} records={[full]} />);
    expect(item().outerHTML).not.toMatch(/tablet:|desktop:/);
  });

  test('loading takes the meta line', () => {
    const { rerender } = render(<RecordList records={[{ ...full, loading: true }]} />);
    expect(screen.getByText('Loading details')).toHaveClass('mt-0.75');
    expect(screen.queryByText('Sponsor')).toBeNull();
    rerender(<RecordList records={[full]} />);
    expect(screen.queryByText('Loading details')).toBeNull();
    expect(screen.getByText('Sponsor')).toHaveClass('mt-0.75');
  });

  test('no records, nothing', () => {
    const { container } = render(<RecordList records={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  test('a row on its own', () => {
    render(
      <ul>
        <RecordRow number="S. 1" title="Alone" className="x" />
      </ul>,
    );
    expect(item()).toHaveClass('x');
  });
});
