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

  test('renders nothing outside a section, on a detail page or for a one-tab section', () => {
    at('/nowhere');
    const { container, rerender } = renderWithStore(<SectionTabs />);
    expect(container).toBeEmptyDOMElement();
    at('/bill/119/hr/1');
    rerender(<SectionTabs />);
    expect(container).toBeEmptyDOMElement();
    at('/members');
    rerender(<SectionTabs />);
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
  });

  test('announces a rate limit with the retry time, only once the clock has started', () => {
    renderWithStore(<DemoBanner />, { config: { demoKey: false, rateLimitedUntil: NOW + 10 * MIN } });
    expect(screen.queryByRole('alert')).toBeNull();
    tick(1);
    expect(screen.getByRole('alert')).toHaveTextContent('Rate limit reached.');
    expect(screen.queryByRole('link', { name: 'Get a free key' })).toBeNull();
  });

  test('a limit that has passed shows the demo notice again', () => {
    renderWithStore(<DemoBanner />, { config: { demoKey: true, rateLimitedUntil: NOW - MIN } });
    tick(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });
});

describe('Footer', () => {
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
