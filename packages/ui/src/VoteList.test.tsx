import { describe, expect, jest, test } from '@jest/globals';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider } from 'react-aria-components';
import { VoteList } from './VoteList';
import { hasTotals, voteSentence } from './VoteList.types';

const full = {
  key: 'a',
  number: 'House vote 355',
  date: 'Dec 11',
  title: 'A bill',
  href: '/vote/1',
  question: 'On Passage',
  measure: 'H.R. 1',
  measureHref: '/bill/1',
  yes: 376,
  no: 43,
  result: 'Passed',
  testID: 'vote-row',
};
const item = () => screen.getByRole('listitem');

describe('VoteList', () => {
  test('title and measure are the only links, reached by keyboard, neither inside the other', async () => {
    const navigate = jest.fn();
    render(
      <RouterProvider navigate={navigate}>
        <VoteList votes={[full]} className="vl" />
      </RouterProvider>,
    );
    expect(screen.getByRole('list')).toHaveClass('vl', 'border-b');
    expect(item()).toHaveAttribute('data-testid', 'vote-row');
    const links = within(item()).getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual(['A bill', 'H.R. 1']);
    expect(item().querySelector('a a')).toBeNull();
    await userEvent.tab();
    expect(links[0]).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(navigate).toHaveBeenLastCalledWith('/vote/1', undefined);
    await userEvent.tab();
    expect(links[1]).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(navigate).toHaveBeenLastCalledWith('/bill/1', undefined);
  });

  test('yes and no each have a word, no in the no token; the result is plain', () => {
    render(<VoteList votes={[full]} />);
    expect(screen.getByText('376 yes')).toHaveClass('text-yes');
    expect(screen.getByText('43 no')).toHaveClass('text-no');
    expect(screen.getByText('Passed').className).toBe('wrap-anywhere');
    expect(item()).toHaveTextContent('House vote 355, Dec 11A billOn Passage, H.R. 1376 yes43 noPassed');
  });

  test('plain title and measure without hrefs; missing parts leave nothing', () => {
    render(<VoteList votes={[{ key: 'a', number: 'N', title: 'T', measure: 'H.R. 1' }]} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(item().textContent).toBe('NTH.R. 1No totals');
  });

  test('a question without a measure', () => {
    render(<VoteList votes={[{ key: 'a', number: 'N', title: 'T', question: 'Q' }]} />);
    expect(item().textContent).toBe('NTQNo totals');
  });

  test.each([
    ['pending', { totalsPending: true }, 'Totals loading'],
    ['not available', { noTotalsReason: 'Needs a key.' }, 'No totalsNeeds a key.'],
    ['0 to 0', { yes: 0, no: 0 }, 'No totals'],
  ])('totals %s: no counts', (_, extra, text) => {
    render(<VoteList votes={[{ key: 'a', number: 'N', title: 'T', ...extra }]} />);
    expect(item().textContent).toBe(`NT${text}`);
    expect(screen.queryByText(/yes/)).toBeNull();
  });

  test('a loading row is a still skeleton that says so', () => {
    render(<VoteList votes={[{ key: 'a', number: 'House vote 1', loading: true }]} />);
    expect(item()).toHaveAttribute('aria-busy', 'true');
    expect(item()).toHaveTextContent('House vote 1Loading');
    expect(item().innerHTML).not.toContain('animate-');
  });

  test('the columns, and stacked without them', () => {
    const { rerender } = render(<VoteList votes={[full]} />);
    expect(item()).toHaveClass('tablet:grid-cols-[128px_minmax(0,1fr)_220px]', 'desktop:grid-cols-[150px_minmax(0,1fr)_290px]');
    rerender(<VoteList stacked votes={[full]} />);
    expect(item().outerHTML).not.toMatch(/tablet:|desktop:/);
  });

  test('no votes, nothing', () => {
    const { container } = render(<VoteList votes={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('voteSentence and hasTotals', () => {
  test('the whole row, without doubled full stops', () => {
    expect(voteSentence(full)).toBe('House vote 355, Dec 11. A bill. On Passage, H.R. 1. 376 yes, 43 no. Passed');
    expect(voteSentence({ number: 'N', title: 'T.', totalsPending: true })).toBe('N. T. Totals loading');
    expect(voteSentence({ number: 'N', noTotalsReason: 'Needs a key.' })).toBe('N. No totals. Needs a key');
  });

  test('counts need both, and a vote cast', () => {
    expect([hasTotals(1, 0), hasTotals(0, 0), hasTotals(1), hasTotals(undefined, 1)]).toEqual([true, false, false, false]);
  });
});
