import { describe, expect, test } from '@jest/globals';
import { render, screen, within } from '@congress/test-utils/render';
import type { FrontLead, FrontStory } from '@congress/core/views/frontPage';
import { FrontLeadStory, FrontStories } from './FrontPage';

const story = (n: number, over: Partial<FrontStory> = {}): FrontStory => ({
  headline: `House passes H.R. ${n}, 2 to 1`,
  meta: `H.R. ${n}, December 11`,
  href: `/bill/119/hr/${n}`,
  ...over,
});
const vote: FrontLead = {
  ...story(11270, { headline: 'House passes the Farm Act, 376 to 43' }),
  split: 'Every Democrat who voted said yes.',
  totals: [
    { party: 'D', yes: 207, no: 0, present: 0, nv: 6 },
    { party: 'R', yes: 168, no: 43, present: 0, nv: 6 },
    { party: 'I', yes: 1, no: 0, present: 0, nv: 0 },
  ],
};

describe('FrontLeadStory', () => {
  test('a vote: the headline as the h1, the split, the meta line and the counts by party', () => {
    render(<FrontLeadStory lead={vote} />);
    const title = screen.getByRole('heading', { level: 1 });
    expect(within(title).getByRole('link', { name: 'House passes the Farm Act, 376 to 43' })).toHaveAttribute('href', '/bill/119/hr/11270');
    expect(screen.getByText('Every Democrat who voted said yes.')).toBeInTheDocument();
    expect(screen.getByText('H.R. 11270, December 11')).toBeInTheDocument();
    const total = within(screen.getByRole('table')).getByRole('row', { name: /^Total/ });
    expect(total).toHaveTextContent('Total3764312');
    expect(screen.getByRole('row', { name: /^Republican/ })).toHaveTextContent('168436');
  });

  test('a new law, or a Senate lead with no counts, has no table; the official title shows when the headline has none', () => {
    render(<FrontLeadStory lead={story(5, { headline: 'H.R. 5 becomes law', detail: 'To rename a post office.' })} />);
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText('To rename a post office.')).toBeInTheDocument();
  });

  test.each([
    [48, 'text-display'],
    [95, 'text-display-md'],
    [110, 'text-display-sm'],
  ])('a headline of %i characters takes %s', (length, size) => {
    render(<FrontLeadStory lead={story(1, { headline: 'x'.repeat(length) })} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass(size);
  });
});

describe('FrontStories', () => {
  test.each([1, 2, 3])('%i more: an h2 link each, in three columns', (count) => {
    const stories = Array.from({ length: count }, (_, i) => story(i + 1, i ? {} : { detail: 'An official title.' }));
    const { container } = render(<FrontStories stories={stories} />);
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(count);
    expect(screen.getByRole('link', { name: 'House passes H.R. 1, 2 to 1' })).toHaveAttribute('href', '/bill/119/hr/1');
    expect(screen.getByText('An official title.')).toBeInTheDocument();
    expect(container.firstChild).toHaveClass('tablet:grid-cols-3');
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  });
});
