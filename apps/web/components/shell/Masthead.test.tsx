import { afterEach, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { usePathname, useSearchParams } from 'next/navigation';
import { act, renderWithStore, screen, within } from '@congress/test-utils/render';
import { SECTIONS } from '@congress/core/sections';
import { Masthead, MastheadFallback } from './Masthead';

const at = (path: string, query = '') => {
  jest.mocked(usePathname).mockReturnValue(path);
  jest.mocked(useSearchParams).mockReturnValue(new URLSearchParams(query) as ReturnType<typeof useSearchParams>);
};
afterEach(() => {
  at('/');
});

const header = () => screen.getByRole('banner');
const searchLink = () => within(header()).getByRole('link', { name: 'Search' });
const current = () => [...header().querySelectorAll('[aria-current]')].map((e) => e.textContent);
const onMasthead = ['focus-visible:outline-on-masthead', 'focus-visible:-outline-offset-3', 'focus-visible:outline-3'];

describe('Masthead', () => {
  test('the wordmark links home; there is no search box, picker, icon or demo pill', () => {
    renderWithStore(<Masthead />, { config: { demoKey: true } });
    expect(screen.getByRole('link', { name: 'Congress' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('search')).toBeNull();
    expect(screen.queryByRole('button', { name: /Congress/ })).toBeNull();
    expect(screen.queryByText('Demo')).toBeNull();
    expect(header().querySelector('svg, img')).toBeNull();
  });

  test('seven items in order: the sections, then Search', () => {
    renderWithStore(<Masthead />);
    const items = within(header()).getAllByRole('link').slice(1);
    expect(items.map((l) => l.textContent)).toEqual([...SECTIONS.map((s) => s.name), 'Search']);
    expect(items.map((l) => l.getAttribute('href'))).toEqual([...SECTIONS.map((s) => s.tabs[0].href), '/search']);
    expect(within(screen.getByRole('navigation', { name: 'Sections' })).getAllByRole('link')).toEqual(items.slice(0, 6));
  });

  test.each([
    ['/', ['Bills']],
    ['/bill/119/hr/1', ['Bills']],
    ['/members', ['Members']],
    ['/member/P000197', ['Members']],
    ['/votes', ['Votes']],
    ['/vote/senate/119/1/5', ['Votes']],
    ['/browse/committees', ['Committees']],
    ['/committee/senate/ssju00', ['Committees']],
    ['/browse/nominations', ['Senate']],
    ['/nomination/119/1272-5', ['Senate']],
    ['/browse/daily-record', ['Record']],
    ['/crsreport/R47000', ['Record']],
    ['/search', ['Search']],
    ['/browse', []],
  ])('%s marks %j, and nothing else', (path, marked) => {
    at(path);
    renderWithStore(<Masthead />);
    expect(current()).toEqual(marked);
    for (const link of header().querySelectorAll('[aria-current]')) expect(link).toHaveAttribute('aria-current', 'page');
  });

  test('Search keeps ?congress= when the address has it', () => {
    at('/members', 'congress=118&state=OR');
    const { rerender } = renderWithStore(<Masthead />);
    expect(searchLink()).toHaveAttribute('href', '/search?congress=118');
    at('/members');
    rerender(<Masthead />);
    expect(searchLink()).toHaveAttribute('href', '/search');
  });

  // jsdom has no layout: these check the classes that place the phone row.
  test('under 700px the row is Menu, wordmark and Search, and the sections are hidden', () => {
    renderWithStore(<Masthead />);
    const menu = screen.getByRole('button', { name: 'Menu' });
    expect(menu).toHaveClass('col-start-1', 'row-start-1', 'tablet:hidden');
    expect(screen.getByRole('link', { name: 'Congress' })).toHaveClass('col-start-2', 'row-start-1');
    expect(searchLink()).toHaveClass('col-start-3', 'row-start-1');
    expect(screen.getByRole('navigation', { name: 'Sections' })).toHaveClass('max-tablet:hidden');
  });

  test('links and Menu are padded to 44px, with an inset on-masthead ring', () => {
    renderWithStore(<Masthead />);
    for (const el of [...within(header()).getAllByRole('link'), screen.getByRole('button', { name: 'Menu' })]) expect(el).toHaveClass(...onMasthead);
    for (const link of within(header()).getAllByRole('link').slice(1)) expect(link).toHaveClass('py-3', 'text-small');
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveClass('py-3', 'text-small');
  });

  test('the fallback is hidden from readers and has the same boxes as the masthead', () => {
    const { container } = renderWithStore(<Masthead />);
    const real = container.querySelector('header > div')!;
    const fallback = renderWithStore(<MastheadFallback />).container.firstElementChild!;
    expect(fallback).toHaveAttribute('aria-hidden', 'true');
    expect(fallback).toHaveClass('bg-masthead');
    expect(fallback.firstElementChild).toHaveAttribute('class', real.getAttribute('class'));
    expect(fallback.querySelector('a, button')).toBeNull();
    const [mark, line, search] = fallback.firstElementChild!.children;
    expect(mark).toHaveClass(...screen.getByRole('link', { name: 'Congress' }).className.split(' ').filter((c) => !c.includes('outline')), 'invisible');
    expect(line).toHaveAttribute('class', real.querySelector('.border-double')!.getAttribute('class'));
    expect(search).toHaveClass(...searchLink().className.split(' ').filter((c) => !c.includes('outline')), 'invisible');
  });

});

describe('phone menu', () => {
  const button = () => screen.getByRole('button', { name: /^(Menu|Close)$/ });
  const menu = () => screen.queryByRole('navigation', { name: 'Menu' });
  const menuLink = (name: string) => within(menu()!).getByRole('link', { name });
  async function open() {
    const user = userEvent.setup();
    const view = renderWithStore(<Masthead />);
    await user.click(button());
    return { user, ...view };
  }

  test('the button opens and closes it, changes its word, and controls it', async () => {
    const user = userEvent.setup();
    renderWithStore(<Masthead />);
    const toggle = button();
    const controlled = () => document.getElementById(toggle.getAttribute('aria-controls')!)!;
    expect(toggle).toHaveTextContent('Menu');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(controlled()).not.toBeVisible();
    expect(menu()).toBeNull();
    await user.click(toggle);
    expect(toggle).toHaveTextContent('Close');
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(menu()).toBe(controlled());
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(menu()).toBeNull();
  });

  test.each(['{Enter}', ' '])('the key %j opens and closes it', async (key) => {
    const user = userEvent.setup();
    renderWithStore(<Masthead />);
    button().focus();
    await user.keyboard(key);
    expect(button()).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard(key);
    expect(button()).toHaveAttribute('aria-expanded', 'false');
  });

  test('the six sections, then All collections, under the rule, with inset rings', async () => {
    await open();
    const links = within(menu()!).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([...SECTIONS.map((s) => s.name), 'All collections']);
    expect(links.map((l) => l.getAttribute('href'))).toEqual([...SECTIONS.map((s) => s.tabs[0].href), '/browse']);
    for (const link of links) {
      expect(link).toHaveClass(...onMasthead, 'py-3', 'block');
      expect(link.parentElement).toHaveClass('border-t', 'border-band');
    }
    expect(menu()).toHaveClass('row-start-3', 'tablet:hidden');
    expect(menu()!.querySelector('svg, img')).toBeNull();
  });

  test.each([
    ['/votes', ['Votes']],
    ['/bill/119/hr/1', ['Bills']],
    ['/browse/treaties', ['Senate']],
    ['/browse', ['All collections']],
    ['/search', []],
  ])('on %s it marks %j in bold', async (path, marked) => {
    at(path);
    await open();
    const current = within(menu()!)
      .getAllByRole('link')
      .filter((l) => l.getAttribute('aria-current') === 'page');
    expect(current.map((l) => l.textContent)).toEqual(marked);
    for (const link of current) expect(link).toHaveClass('aria-[current]:font-bold');
  });

  test('Escape closes it and returns focus to the button, also from past the menu', async () => {
    const user = userEvent.setup();
    renderWithStore(
      <>
        <Masthead />
        <button type="button">After</button>
      </>,
    );
    await user.click(button());
    await user.tab();
    await user.keyboard('{Escape}');
    expect(menu()).toBeNull();
    expect(button()).toHaveFocus();
    await user.click(button());
    const after = screen.getByRole('button', { name: 'After' });
    // Nothing traps focus: tabbing runs out of the menu, which stays open.
    for (let i = 0; i < 30 && document.activeElement !== after; i++) await user.tab();
    expect(after).toHaveFocus();
    expect(menu()).not.toBeNull();
    await user.keyboard('a');
    expect(menu()).not.toBeNull();
    await user.keyboard('{Escape}');
    expect(menu()).toBeNull();
    expect(button()).toHaveFocus();
  });

  test('a click outside it leaves it open', async () => {
    const user = userEvent.setup();
    renderWithStore(
      <>
        <Masthead />
        <p>page</p>
      </>,
    );
    await user.click(button());
    await user.click(screen.getByText('page'));
    expect(menu()).not.toBeNull();
  });

  test.each([
    ['a menu link', () => menuLink('Members')],
    ['the link to the current page', () => menuLink('Votes')],
    ['All collections', () => menuLink('All collections')],
    ['the wordmark', () => screen.getByRole('link', { name: 'Congress' })],
    ['Search', () => searchLink()],
  ])('%s closes it', async (_, link) => {
    at('/votes');
    const { user } = await open();
    await user.click(link());
    expect(menu()).toBeNull();
  });

  test.each([
    ['page', '/members', ''],
    ['address', '/', 'chamber=house'],
  ])('a change of %s closes it, and coming back does not reopen it', async (_, path, query) => {
    const { rerender } = await open();
    at(path, query);
    rerender(<Masthead />);
    expect(menu()).toBeNull();
    at('/');
    rerender(<Masthead />);
    expect(menu()).toBeNull();
    expect(button()).toHaveTextContent('Menu');
  });

  test('growing to 700px closes it, and shrinking back leaves it closed', async () => {
    let wide = false;
    const listeners = new Set<() => void>();
    const query = {
      get matches() {
        return wide;
      },
      addEventListener: (_: string, l: () => void) => listeners.add(l),
      removeEventListener: (_: string, l: () => void) => listeners.delete(l),
    };
    const matchMedia = jest.spyOn(window, 'matchMedia').mockReturnValue(query as unknown as MediaQueryList);
    const resize = (to: boolean) => {
      wide = to;
      act(() => listeners.forEach((l) => l()));
    };
    await open();
    expect(matchMedia).toHaveBeenCalledWith('(min-width: 43.75rem)');
    resize(false);
    expect(menu()).not.toBeNull();
    resize(true);
    expect(menu()).toBeNull();
    expect(listeners.size).toBe(0);
    resize(false);
    expect(menu()).toBeNull();
    matchMedia.mockRestore();
  });
});
