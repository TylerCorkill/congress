import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { act, render, renderWithStore, screen } from '@congress/test-utils/render';
import { usePathname, useSearchParams, type ReadonlyURLSearchParams } from 'next/navigation';
import { currentCongress } from '@congress/core/format';
import {
  ChartFigure,
  CongressPicker,
  CopyLink,
  FilterChips,
  MoreFilters,
  KeyRequired,
  LegendItems,
  NeedsKey,
  ListHeader,
  ListPage,
  RefreshButton,
  SourceCard,
} from './page';
import { fetchedAt } from '@congress/core/store/configSlice';

describe('headers', () => {
  test('ListPage holds a list page, and ListHeader its title in the display size', () => {
    const { rerender } = render(<ListHeader title="Votes" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Votes' })).toHaveClass('text-display');
    expect(document.querySelector('p')).toBeNull();
    rerender(
      <ListPage>
        <ListHeader title="Members" blurb="Everyone">
          <button>Act</button>
        </ListHeader>
      </ListPage>,
    );
    expect(screen.getByText('Everyone')).toHaveClass('font-serif', 'text-lede');
    expect(screen.getByRole('button', { name: 'Act' })).toBeInTheDocument();
  });

});

describe('header actions', () => {
  describe('CopyLink', () => {
    beforeEach(() => {
      jest.useFakeTimers();
    });
    afterEach(() => {
      jest.useRealTimers();
      // @ts-expect-error cleanup
      delete navigator.clipboard;
    });

    test('copies the page URL and says so for two seconds', async () => {
      const writeText = jest.fn<(text: string) => Promise<void>>(async () => {});
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      // userEvent.setup() installs its own clipboard: replace it afterwards.
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      render(<CopyLink />);
      await user.click(screen.getByRole('button'));
      expect(writeText).toHaveBeenCalledWith(location.href);
      expect(await screen.findByText('Copied')).toBeInTheDocument();
      act(() => void jest.advanceTimersByTime(2000));
      expect(screen.getByText('Copy link')).toBeInTheDocument();
    });

    test('a refused copy leaves the label alone; no clipboard does nothing', async () => {
      const writeText = jest.fn(async () => {
        throw new Error('denied');
      });
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      // userEvent.setup() installs its own clipboard: replace it afterwards.
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      render(<CopyLink />);
      await user.click(screen.getByRole('button'));
      expect(screen.getByText('Copy link')).toBeInTheDocument();
      // @ts-expect-error simulate no clipboard
      delete navigator.clipboard;
      await user.click(screen.getByRole('button'));
      expect(screen.getByText('Copy link')).toBeInTheDocument();
    });
  });

  test('RefreshButton refreshes, ignores presses while busy and keeps the focus', async () => {
    const onRefresh = jest.fn();
    const user = userEvent.setup();
    const { rerender } = render(<RefreshButton onRefresh={onRefresh} />);
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    rerender(<RefreshButton onRefresh={onRefresh} busy />);
    const busy = screen.getByRole('button', { name: 'Refreshing…' });
    expect(busy).toHaveAttribute('aria-disabled', 'true');
    expect(busy).toHaveFocus();
    await user.click(busy);
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });
});

describe('SourceCard', () => {
  const NOW = new Date('2026-06-01T12:00:00Z').getTime();
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  test('shows the congress.gov path and, once fetched, age and cache lifetime', () => {
    const { store } = renderWithStore(<SourceCard apiPath="bill/117/hr/1" />);
    expect(screen.getByText('api.congress.gov/v3/bill/117/hr/1')).toBeInTheDocument();
    act(() => {
      store.dispatch(fetchedAt({ path: '/api/cg/bill/117/hr/1', at: NOW - 120_000, ttl: 1800 }));
      jest.advanceTimersByTime(1);
    });
    expect(screen.getByText(/Fetched 2 minutes ago · cached 30 min/)).toBeInTheDocument();
  });

  test.each([
    [0, ''],
    [7200, ' · cached 2 h'],
    [86400, ' · cached 1 day'],
    [172800, ' · cached 2 days'],
  ])('ttl %i seconds', (ttl, text) => {
    const { store } = renderWithStore(<SourceCard apiPath="member/X" />);
    act(() => {
      store.dispatch(fetchedAt({ path: '/api/cg/member/X', at: NOW, ttl }));
      jest.advanceTimersByTime(1);
    });
    expect(screen.getByText(`Fetched just now${text}`)).toBeInTheDocument();
  });

  test('the Senate variant names the XML source', () => {
    renderWithStore(<SourceCard apiPath="vote/senate/117/1/314" senate />);
    expect(screen.getByText('senate.gov roll-call XML · /api/vote/senate/117/1/314')).toBeInTheDocument();
  });
});

describe('filters', () => {
  test('MoreFilters keeps the shown controls out and the rest behind its button', async () => {
    const user = userEvent.setup();
    render(
      <MoreFilters shown={<input aria-label="Name" />} summary={<span>chips</span>} count={2}>
        <input aria-label="Bioguide ID" />
      </MoreFilters>,
    );
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeInTheDocument();
    expect(screen.getByText('chips')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Bioguide ID' })).toBeNull();
    const button = screen.getByRole('button', { name: 'More filters, 2 on' });
    await user.click(button);
    await user.type(screen.getByRole('textbox', { name: 'Bioguide ID' }), 'W0');
    await user.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'false');
    // what was typed is kept
    await user.click(button);
    expect(screen.getByRole('textbox', { name: 'Bioguide ID' })).toHaveValue('W0');
  });

  test('FilterChips shows a lone "Clear"', () => {
    render(<FilterChips chips={[]} clear={<a href="#clear">Clear</a>} />);
    expect(screen.getByRole('link', { name: 'Clear' })).toBeInTheDocument();
  });

  test('FilterChips: links that remove a filter; nothing when empty', () => {
    const { container, rerender } = render(<FilterChips chips={[]} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<FilterChips chips={[{ label: 'House bills', href: '/?chamber=' }]} className="x" />);
    expect(screen.getByText('Filtered by')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Remove filter House bills' })).toHaveAttribute('href', '/?chamber=');
  });
});

describe('charts and figures', () => {
  test('ChartFigure: "Hide chart" takes the legend and the chart, not the sentence', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <ChartFigure title="A chart" blurb="about" legend={<span>legend</span>}>
        <p>content</p>
      </ChartFigure>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'A chart' })).toBeInTheDocument();
    expect(screen.getByText('legend')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hide chart' }));
    expect(screen.queryByText('content')).toBeNull();
    expect(screen.queryByText('legend')).toBeNull();
    expect(screen.getByText('about')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show chart' }));
    expect(screen.getByText('content')).toBeInTheDocument();
    rerender(
      <ChartFigure as="h3" title="A chart" blurb="about">
        <p>content</p>
      </ChartFigure>,
    );
    expect(screen.getByRole('heading', { level: 3, name: 'A chart' })).toBeInTheDocument();
  });

  test('LegendItems draw each shape', () => {
    const { container } = render(
      <LegendItems
        items={[
          { label: 'dot', color: 'red' },
          { label: 'd2', color: 'red', shape: 'dot' },
          { label: 'sq', color: 'blue', shape: 'square' },
          { label: 'di', color: 'green', shape: 'diamond' },
          { label: 'ring', color: 'gold', shape: 'ring' },
        ]}
      />,
    );
    const marks = container.querySelectorAll<HTMLElement>('[aria-hidden=true]');
    expect(marks).toHaveLength(5);
    expect(marks[2]).not.toHaveClass('rounded-full'); // a square mark is square
    expect(marks[0]).toHaveClass('rounded-full');
    expect(marks[3]).toHaveClass('rotate-45');
    expect(marks[4]).toHaveStyle({ borderColor: 'gold' });
    expect(marks[0]).toHaveStyle({ background: 'red' });
  });

  test('KeyRequired and NeedsKey', () => {
    const { rerender } = renderWithStore(<NeedsKey>chart</NeedsKey>);
    expect(screen.getByText('chart')).toBeInTheDocument();
    rerender(<KeyRequired />);
    expect(screen.getByText(/This chart needs a congress.gov API key/)).toBeInTheDocument();
    rerender(<KeyRequired what="Counts" />);
    expect(screen.getByText(/Counts needs/)).toBeInTheDocument();
  });

  test('NeedsKey shows the notice in demo mode', () => {
    renderWithStore(<NeedsKey what="The map">map</NeedsKey>, { config: { demoKey: true } });
    expect(screen.queryByText('map')).toBeNull();
    expect(screen.getByText(/The map needs/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get a free key' })).toBeInTheDocument();
  });

  test('NeedsKey default text', () => {
    renderWithStore(<NeedsKey>map</NeedsKey>, { config: { demoKey: true } });
    expect(screen.getByText(/This chart needs/)).toBeInTheDocument();
  });

});

describe('CongressPicker', () => {
  const at = (path: string, query = '') => {
    jest.mocked(usePathname).mockReturnValue(path);
    jest.mocked(useSearchParams).mockReturnValue(new URLSearchParams(query) as ReadonlyURLSearchParams);
  };
  afterEach(() => at('/'));
  const picker = () => screen.getByRole('button', { name: /Congress$/ });
  const options = () => screen.getAllByRole('option').map((o) => o.textContent);
  const option = (c: number) => screen.getByRole('option', { name: new RegExp(`^${c}(st|nd|rd|th) `) });

  test('a change keeps the other filters, drops the paging and keeps the scroll', async () => {
    const user = userEvent.setup();
    const now = currentCongress();
    at('/members', `state=OR&party=D&offset=50&page=2&congress=${now}`);
    const { navigator } = renderWithStore(<CongressPicker congress={now} />);
    await user.click(picker());
    await user.click(option(now - 1));
    expect(navigator.push).toHaveBeenCalledWith(`/members?state=OR&party=D&congress=${now - 1}`, { scroll: false });
  });

  test('the current Congress leaves the address', async () => {
    const user = userEvent.setup();
    const now = currentCongress();
    at('/votes', `session=2&congress=${now - 1}&offset=25`);
    const { navigator } = renderWithStore(<CongressPicker congress={now - 1} />);
    await user.click(picker());
    await user.click(option(now));
    expect(navigator.push).toHaveBeenCalledWith('/votes?session=2', { scroll: false });
  });

  test('can be chosen with the keyboard, and is at least 48px tall', async () => {
    const user = userEvent.setup();
    const now = currentCongress();
    const { navigator } = renderWithStore(<CongressPicker congress={now} />);
    await user.tab();
    expect(picker()).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.keyboard('{ArrowDown}{Enter}');
    expect(navigator.push).toHaveBeenCalledWith(`/?congress=${now - 1}`, { scroll: false });
    // jsdom lays nothing out: the height is the class on the trigger.
    expect(picker()).toHaveClass('min-h-12');
  });

  test('offers the first Congress onwards, newest first, with their years', async () => {
    const user = userEvent.setup();
    const now = currentCongress();
    renderWithStore(<CongressPicker congress={now} first={now - 2} />);
    await user.click(picker());
    expect(options()).toHaveLength(3);
    expect(options()[0]).toMatch(new RegExp(`^${now}\\D+ \\(\\d{4}–\\d{4}\\)`));
  });

  test('a Congress before the range or after the current one joins the options', async () => {
    const user = userEvent.setup();
    const now = currentCongress();
    const { unmount } = renderWithStore(<CongressPicker congress={82} />);
    expect(picker()).toHaveTextContent('82nd (1951–1953)');
    await user.click(picker());
    expect(options()).toHaveLength(now - 93 + 2);
    expect(options().at(-1)).toContain('82nd');
    await user.keyboard('{Escape}');
    unmount();
    renderWithStore(<CongressPicker congress={now + 1} />);
    await user.click(picker());
    expect(options()[0]).toMatch(new RegExp(`^${now + 1}`));
  });
});
