import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { act, render, renderWithStore, screen, within } from '@congress/test-utils/render';
import { usePathname, useSearchParams, type ReadonlyURLSearchParams } from 'next/navigation';
import { currentCongress } from '@congress/core/format';
import {
  AsideCard,
  Breadcrumbs,
  CapsHead,
  ChartCard,
  ChartFigure,
  CongressPicker,
  CopyLink,
  DetailHeader,
  DetailLayout,
  Eyebrow,
  FactList,
  FilterChips,
  MoreFilters,
  KeyRequired,
  LegendItems,
  LinkedRecords,
  LoadingRow,
  NeedsKey,
  OpenOn,
  ListHeader,
  ListPage,
  PageHeader,
  Panel,
  PanelHead,
  ProgressStrip,
  RefreshButton,
  ResultRow,
  ResultsTable,
  RowNum,
  SourceCard,
  StatTiles,
} from './page';
import { fetchedAt } from '@congress/core/store/configSlice';

describe('headers', () => {
  test('Eyebrow and PageHeader render the optional parts only when given', () => {
    const { rerender } = render(<PageHeader title="Bills" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Bills' })).toBeInTheDocument();
    rerender(<PageHeader eyebrow="119th Congress" title="Bills" blurb="All the bills" actions={<button>Act</button>} />);
    expect(screen.getByText('119th Congress')).toBeInTheDocument();
    expect(screen.getByText('All the bills')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Act' })).toBeInTheDocument();
    rerender(<Eyebrow className="extra">x</Eyebrow>);
    expect(screen.getByText('x')).toHaveClass('extra');
  });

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

  test('Breadcrumbs link everything but the last item', () => {
    render(<Breadcrumbs items={[['Bills', '/'], ['117th', null], ['H.R. 1', '/bill/117/hr/1']]} />);
    expect(screen.getByRole('link', { name: 'Bills' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('link', { name: '117th' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'H.R. 1' })).toBeNull();
    expect(screen.getByText('H.R. 1')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('117th')).not.toHaveAttribute('aria-current');
  });

  test('DetailHeader with everything, and with nothing optional', () => {
    const { rerender, container } = render(
      <DetailHeader eyebrow="E" status={<b>S</b>} title="T" sub="sub line" actions={<i>act</i>} lead={<u>lead</u>} size="md" />,
    );
    expect(screen.getByRole('heading', { name: 'T' })).toHaveClass('text-title');
    for (const t of ['E', 'S', 'sub line', 'act', 'lead']) expect(screen.getByText(t)).toBeInTheDocument();
    expect(screen.getByText('sub line')).toHaveClass('[&_a]:underline');
    rerender(<DetailHeader title="Plain" />);
    expect(screen.getByRole('heading', { name: 'Plain' })).not.toHaveClass('text-title');
    expect(container.querySelector('.text-muted')).toBeNull();
    rerender(<DetailHeader status={<b>only status</b>} title="x" />);
    expect(screen.getByText('only status')).toBeInTheDocument();
  });
});

describe('header actions', () => {
  test('OpenOn links safe URLs only', () => {
    const { rerender, container } = render(<OpenOn url="https://www.congress.gov/x" />);
    expect(screen.getByRole('link', { name: 'Open on congress.gov' })).toHaveAttribute('href', 'https://www.congress.gov/x');
    rerender(<OpenOn url="https://x.test" label="Elsewhere" />);
    expect(screen.getByRole('link', { name: 'Elsewhere' })).toBeInTheDocument();
    rerender(<OpenOn url="javascript:alert(1)" />);
    expect(container).toBeEmptyDOMElement();
    rerender(<OpenOn />);
    expect(container).toBeEmptyDOMElement();
  });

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

describe('layout', () => {
  test('DetailLayout renders the rail only with aside', () => {
    const { rerender } = render(<DetailLayout>main</DetailLayout>);
    expect(screen.queryByRole('complementary')).toBeNull();
    rerender(<DetailLayout aside={<p>rail</p>}>main</DetailLayout>);
    expect(screen.getByRole('complementary')).toHaveTextContent('rail');
  });

  test('Panel, PanelHead, CapsHead, AsideCard', () => {
    const { rerender, container } = render(
      <Panel id="p1" label="L" className="extra" padded={false} as="div">
        in
      </Panel>,
    );
    expect(container.firstChild).toHaveAttribute('id', 'p1');
    expect(container.firstChild).toHaveClass('extra');
    expect(container.firstChild).not.toHaveClass('px-5');
    rerender(<Panel>padded</Panel>);
    expect(container.firstChild).toHaveClass('px-5');

    rerender(<PanelHead title="T" />);
    expect(screen.getByRole('heading', { level: 2, name: 'T' })).toBeInTheDocument();
    rerender(<PanelHead as="h3" title="T3" blurb="b" aside={<i>a</i>} />);
    expect(screen.getByRole('heading', { level: 3 })).toBeInTheDocument();
    expect(screen.getByText('b')).toBeInTheDocument();
    expect(screen.getByText('a')).toBeInTheDocument();

    rerender(<CapsHead as="div">caps</CapsHead>);
    expect(screen.getByText('caps').tagName).toBe('DIV');
    rerender(<CapsHead>h2</CapsHead>);
    expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();

    rerender(<AsideCard title="About">body</AsideCard>);
    expect(screen.getByText('About')).toBeInTheDocument();
    expect(screen.getByText('body')).toBeInTheDocument();
  });
});

describe('LinkedRecords', () => {
  test('groups links, external links and plain items; drops empty ones', () => {
    render(
      <LinkedRecords
        groups={[
          {
            section: 'Bills',
            items: [{ label: 'H.R. 1', href: '/bill/119/hr/1' }, { label: 'Ext', href: 'https://x.test', external: true }, { label: 'Plain' }, { label: '' }],
          },
          { section: 'Empty', items: [{ label: '' }] },
        ]}
        title="Cited"
      />,
    );
    expect(screen.getByText('Cited')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'H.R. 1' })).toHaveAttribute('href', '/bill/119/hr/1');
    const ext = screen.getByRole('link', { name: 'Ext ↗' });
    expect(ext).toHaveAttribute('target', '_blank');
    expect(screen.getByText('Plain')).toBeInTheDocument();
    expect(screen.queryByText('Empty')).toBeNull();
  });

  test('renders nothing without items', () => {
    const { container } = render(<LinkedRecords groups={[{ section: 'x', items: [] }]} />);
    expect(container).toBeEmptyDOMElement();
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

describe('results', () => {
  test('ResultsTable heads: the last column is right aligned when there are three or more', () => {
    const { rerender } = render(
      <ResultsTable head={['A', 'B', 'C']} cols="grid-cols-3">
        <ResultRow cols="grid-cols-3">row</ResultRow>
      </ResultsTable>,
    );
    expect(screen.getByText('C')).toHaveClass('text-right');
    expect(screen.getByText('A')).not.toHaveClass('text-right');
    rerender(
      <ResultsTable head={['A', 'B']} cols="grid-cols-2" className="extra">
        <ResultRow cols="grid-cols-2">row</ResultRow>
      </ResultsTable>,
    );
    expect(screen.getByText('B')).not.toHaveClass('text-right');
  });

  test('ResultRow is a link with an href and a div without', () => {
    const { rerender } = render(<ResultRow href="/x" cols="c" className="extra">row</ResultRow>);
    expect(screen.getByRole('link')).toHaveClass('extra');
    rerender(<ResultRow cols="c">row</ResultRow>);
    expect(screen.queryByRole('link')).toBeNull();
    rerender(<RowNum>12</RowNum>);
    expect(screen.getByText('12')).toBeInTheDocument();
  });

  test('LoadingRow is busy, with or without a number', () => {
    const { container, rerender } = render(<LoadingRow cols="c" num="H.R. 1" />);
    expect(container.firstChild).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('H.R. 1')).toBeInTheDocument();
    rerender(<LoadingRow cols="c" />);
    expect(screen.queryByText('H.R. 1')).toBeNull();
    expect(screen.getByText(/Loading details/)).toBeInTheDocument();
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
    rerender(<FilterChips chips={[{ label: 'House bills', href: '/?chamber=' }]} aside={<span>aside</span>} className="x" />);
    expect(screen.getByText('Filtered by')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Remove filter House bills' })).toHaveAttribute('href', '/?chamber=');
    expect(screen.getByText('aside')).toBeInTheDocument();
    rerender(<FilterChips chips={[]} aside={<span>just aside</span>} />);
    expect(screen.queryByText('Filtered by')).toBeNull();
    expect(screen.getByText('just aside')).toBeInTheDocument();
  });
});

describe('charts and figures', () => {
  test('ChartCard hides its content and legend on request', async () => {
    const user = userEvent.setup();
    render(
      <ChartCard title="Chart" blurb="b" legend={<span>legend</span>} hideable className="c">
        <p>content</p>
      </ChartCard>,
    );
    expect(screen.getByText('content')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Hide chart' }));
    expect(screen.queryByText('content')).toBeNull();
    expect(screen.queryByText('legend')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Show chart' }));
    expect(screen.getByText('legend')).toBeInTheDocument();
  });

  test('ChartCard without legend or hideable has no aside; legend alone has no button', () => {
    const { rerender } = render(<ChartCard title="Plain">content</ChartCard>);
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<ChartCard title="L" legend={<span>leg</span>}>content</ChartCard>);
    expect(screen.getByText('leg')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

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
    expect(marks[2]).toHaveClass('rounded-[2px]');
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

  test('StatTiles: tones, and links for tiles with an href', () => {
    render(
      <StatTiles
        tiles={[
          { n: 1, label: 'yes', tone: 'yes' },
          { n: 2, label: 'no', tone: 'no' },
          { n: 3, label: 'muted', tone: 'muted' },
          { n: 4, label: 'ink', tone: 'ink' },
          { n: 5, label: 'default' },
          { n: 6, label: 'linked', href: '/x' },
        ]}
      />,
    );
    expect(screen.getByText('1')).toHaveClass('text-yes');
    expect(screen.getByText('2')).toHaveClass('text-no');
    expect(screen.getByText('3')).toHaveClass('text-muted');
    expect(screen.getByText('4')).toHaveClass('text-ink');
    expect(screen.getByText('5')).toHaveClass('text-ink');
    expect(within(screen.getByRole('link')).getByText('6')).toBeInTheDocument();
  });

  test('FactList keeps truthy values and zero; renders nothing if none', () => {
    const { container, rerender } = render(<FactList facts={[{ k: 'A', v: 'x' }, { k: 'B', v: 0 }, { k: 'C', v: '' }, { k: 'D', v: null }]} />);
    expect(screen.getAllByRole('term').map((t) => t.textContent)).toEqual(['A', 'B']);
    rerender(<FactList facts={[{ k: 'C', v: '' }]} />);
    expect(container).toBeEmptyDOMElement();
  });

  test('ProgressStrip marks done, final and halted steps', () => {
    const { container } = render(
      <ProgressStrip
        label="Bill progress"
        steps={[
          { label: 'Introduced', date: 'Jan 1', done: true },
          { label: 'Passed', done: true, halted: true },
          { label: 'Law', done: true, final: true },
          { label: 'Later', done: false },
        ]}
      />,
    );
    expect(screen.getByRole('list', { name: 'Bill progress' }).style.getPropertyValue('--strip')).toBe('repeat(4, minmax(0, 1fr))');
    const dots = container.querySelectorAll('li > span[aria-hidden=true]');
    expect(dots[0]).toHaveClass('bg-accent');
    expect(dots[1]).toHaveClass('bg-danger');
    expect(dots[2]).toHaveClass('bg-success');
    expect(dots[3]).toHaveClass('bg-surface');
    expect(screen.getByText('Jan 1')).toBeInTheDocument();
    expect(screen.getByText('(not yet)')).toBeInTheDocument();
  });

  test('ProgressStrip default label', () => {
    render(<ProgressStrip steps={[{ label: 'x', done: false }]} />);
    expect(screen.getByRole('list', { name: 'Progress' })).toBeInTheDocument();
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
