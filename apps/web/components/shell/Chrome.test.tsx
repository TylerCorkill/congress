import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { usePathname, useSearchParams } from 'next/navigation';
import { act, renderHookWithStore, renderWithStore, screen } from '@congress/test-utils/render';
import { DemoBanner, Footer, SectionTabs, ago, useClock } from './Chrome';

const NOW = new Date('2026-06-01T12:00:00Z').getTime();
const MIN = 60_000;

beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
  });
afterEach(() => {
  jest.useRealTimers();
  jest.mocked(usePathname).mockReturnValue('/');
  jest.mocked(useSearchParams).mockReturnValue(new URLSearchParams() as ReturnType<typeof useSearchParams>);
});

const at = (path: string, query = '') => {
  jest.mocked(usePathname).mockReturnValue(path);
  jest.mocked(useSearchParams).mockReturnValue(new URLSearchParams(query) as ReturnType<typeof useSearchParams>);
};
const tick = (ms: number) => act(() => void jest.advanceTimersByTime(ms));

describe('ago', () => {
  test('describes the age in the largest sensible unit', () => {
    expect(ago(NOW, NOW)).toBe('just now');
    expect(ago(NOW - MIN, NOW)).toBe('1 minute ago');
    expect(ago(NOW - 5 * MIN, NOW)).toBe('5 minutes ago');
    expect(ago(NOW - 60 * MIN, NOW)).toBe('1 hour ago');
    expect(ago(NOW - 5 * 60 * MIN, NOW)).toBe('5 hours ago');
    expect(ago(NOW - 72 * 60 * MIN, NOW)).toBe('3 days ago');
  });
});

describe('useClock', () => {
  test('is null until mounted, then ticks', () => {
    const { result, unmount } = renderHookWithStore(() => useClock(1000));
    expect(result.current).toBeNull();
    tick(1);
    expect(result.current).toBe(NOW);
    tick(1000);
    expect(result.current).toBe(NOW + 1001 - 1);
    unmount();
  });
});

describe('SectionTabs', () => {
  test('lists the section tabs with the current one marked', () => {
    at('/votes');
    renderWithStore(<SectionTabs />);
    expect(screen.getByRole('navigation', { name: 'Votes' })).toBeInTheDocument();
    const links = screen.getAllByRole('link');
    expect(links.length).toBeGreaterThan(1);
    expect(links.filter((l) => l.getAttribute('aria-current') === 'page')).toHaveLength(1);
  });

  test('keeps ?congress= on by-Congress tabs only', () => {
    at('/votes', 'congress=118');
    renderWithStore(<SectionTabs />);
    const hrefs = screen.getAllByRole('link').map((l) => l.getAttribute('href'));
    expect(hrefs.some((h) => h?.includes('congress=118'))).toBe(true);
  });

  test('a section with non-Congress tabs drops ?congress= from them', () => {
    at('/browse/daily-record', 'congress=118');
    renderWithStore(<SectionTabs />);
    const hrefs = screen.getAllByRole('link').map((l) => l.getAttribute('href'));
    expect(hrefs.length).toBeGreaterThan(1);
    expect(screen.getByRole('link', { name: /Daily Record/ }).getAttribute('href')).not.toContain('congress=118');
  });

  test('without ?congress= the by-Congress tabs carry no congress', () => {
    at('/votes');
    renderWithStore(<SectionTabs />);
    expect(screen.getAllByRole('link').every((l) => !l.getAttribute('href')?.includes('congress='))).toBe(true);
  });

  test('renders nothing outside a section or for a one-tab section', () => {
    at('/nowhere');
    const { container, rerender } = renderWithStore(<SectionTabs />);
    expect(container).toBeEmptyDOMElement();
    for (const path of ['/members', '/member/W000817', '/fingerprint/119']) {
      at(path);
      rerender(<SectionTabs />);
      expect(container).toBeEmptyDOMElement();
    }
  });

  const marked = () => screen.getAllByRole('link').filter((l) => l.getAttribute('aria-current') === 'page').map((l) => l.textContent);

  test.each([
    ['/bill/119/hr/1', 'Bills'], ['/amendment/119/samdt/1', 'Amendments'],
    ['/house-vote/119/1/1', 'All roll calls'], ['/vote/senate/119/1/1', 'All roll calls'],
    ['/committee/senate/ssju00', 'Committees'], ['/committee-report/119/hrpt/1', 'Reports'], ['/committee-print/119/house/1', 'Prints'],
    ['/committee-meeting/119/house/1', 'Meetings'], ['/hearing/119/house/1', 'Hearings'],
    ['/nomination/119/1', 'Nominations'], ['/treaty/119/1', 'Treaties'], ['/senate-communication/119/ec/1', 'Communications'],
    ['/daily-congressional-record/171/1', 'Daily Record'], ['/bound-congressional-record/1990/1/23', 'Bound Record'],
    ['/crsreport/R1', 'CRS reports'], ['/house-communication/119/ec/1', 'House comms'], ['/house-requirement/1', 'Requirements'],
  ])('the record page %s marks %s', (path, label) => {
    at(path);
    renderWithStore(<SectionTabs />);
    expect(marked()).toEqual([label]);
  });

  test.each([
    ['/house-communication/119/ec/1', 'Record'], ['/senate-communication/119/ec/1', 'Senate'],
  ])('the communication page %s shows the %s section', (path, section) => {
    at(path);
    renderWithStore(<SectionTabs />);
    expect(screen.getByRole('navigation', { name: section })).toBeInTheDocument();
  });

  test.each([
    ['/', '', 'Bills'], ['/votes', '', 'All roll calls'], ['/votes', 'chamber=house', 'House'], ['/votes', 'chamber=senate', 'Senate'],
    ['/browse/amendments', '', 'Amendments'], ['/browse/congresses', '', 'Congresses'],
  ])('the list %s?%s marks %s', (path, query, label) => {
    at(path, query);
    renderWithStore(<SectionTabs />);
    expect(marked()).toEqual([label]);
  });

  // jsdom has no layout: give the row (0 to 100) and the tabs their boxes.
  function boxes(current: { left: number; width: number }) {
    return jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const { left, width } = this.tagName === 'NAV' ? { left: 0, width: 100 } : current;
      return { left, width, right: left + width } as DOMRect;
    });
  }

  test.each([
    ['past the right edge', 150, 40, 120],
    ['past the left edge', -60, 40, -90],
    ['in view', 20, 40, 0],
  ])('a current tab %s is scrolled into view', (_name, left, width, scroll) => {
    const spy = boxes({ left, width });
    at('/browse/congresses');
    renderWithStore(<SectionTabs />);
    expect(screen.getByRole('navigation').scrollLeft).toBe(scroll);
    spy.mockRestore();
  });

  test('scrolls again when the page changes, without scrolling the page', () => {
    const spy = boxes({ left: 150, width: 40 });
    at('/browse/congresses');
    const { rerender } = renderWithStore(<SectionTabs />);
    const nav = screen.getByRole('navigation');
    nav.scrollLeft = 0;
    at('/browse/requirements');
    rerender(<SectionTabs />);
    expect(nav.scrollLeft).toBe(120);
    expect(window.scrollY).toBe(0);
    spy.mockRestore();
  });

  test('nothing breaks when there is no current tab', () => {
    at('/nowhere');
    const { container } = renderWithStore(<SectionTabs />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('DemoBanner', () => {
  test('is hidden with a real key and no rate limit', () => {
    const { container } = renderWithStore(<DemoBanner />);
    tick(1);
    expect(container).toBeEmptyDOMElement();
  });

  test('says the key is the demo key, with a link to get one', () => {
    renderWithStore(<DemoBanner />, { config: { demoKey: true } });
    expect(screen.getByRole('status')).toHaveTextContent('Demo key.');
    expect(screen.getByRole('link', { name: 'Get a free key' })).toHaveAttribute('href', 'https://api.congress.gov/sign-up/');
    // alone under the words, so a full target below 700
    expect(screen.getByRole('link', { name: 'Get a free key' })).toHaveClass('max-tablet:min-h-11');
  });

  test('announces a rate limit with the retry time, only once the clock has started', () => {
    renderWithStore(<DemoBanner />, { config: { demoKey: false, rateLimitedUntil: NOW + 10 * MIN } });
    expect(screen.queryByRole('alert')).toBeNull();
    tick(1);
    expect(screen.getByRole('alert')).toHaveTextContent('Rate limit reached.');
    expect(screen.queryByRole('link', { name: 'Get a free key' })).toBeNull();
  });

  test('a rate limit replaces the demo notice, as an alert with the retry time', () => {
    renderWithStore(<DemoBanner />, { config: { demoKey: true, rateLimitedUntil: NOW + 10 * MIN } });
    tick(1);
    const retry = new Date(NOW + 10 * MIN).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    expect(screen.getByRole('alert')).toHaveTextContent(`until about ${retry}; pages show what is cached.`);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByText('Demo key.')).toBeNull();
    expect(screen.getByRole('link', { name: 'Get a free key' })).toBeInTheDocument();
  });

  test('a limit that has passed shows the demo notice again', () => {
    renderWithStore(<DemoBanner />, { config: { demoKey: true, rateLimitedUntil: NOW - MIN } });
    tick(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });
});

describe('Footer', () => {
  test('says where records come from and that it is not a government website', () => {
    renderWithStore(<Footer />);
    expect(screen.getByRole('contentinfo')).toHaveTextContent('Records come from congress.gov, senate.gov and the Clerk of the House. This is not a government website.');
  });

  test('links to the collections, the privacy page and the API docs', () => {
    renderWithStore(<Footer />);
    expect(screen.getByRole('link', { name: 'All collections' })).toHaveAttribute('href', '/browse');
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
    expect(screen.getByRole('link', { name: 'API documentation' })).toHaveAttribute('href', 'https://api.congress.gov/');
    expect(screen.queryByText(/Fetched/)).toBeNull();
  });

  test('shows how long ago the newest data was fetched', () => {
    renderWithStore(<Footer />, { config: { demoKey: false, lastFetchedAt: NOW - 5 * MIN } });
    expect(screen.queryByText(/Fetched/)).toBeNull();
    tick(1);
    expect(screen.getByText('Fetched 5 minutes ago')).toBeInTheDocument();
  });
});
