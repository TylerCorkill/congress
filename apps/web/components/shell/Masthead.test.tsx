import { afterEach, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { renderHookWithStore, renderWithStore, screen, within } from '@congress/test-utils/render';
import { currentCongress } from '@congress/core/format';
import { SECTIONS } from '@congress/core/sections';
import { Masthead, MastheadFallback, Seal, useCongressParam } from './Masthead';

const at = (path: string, query = '') => {
  jest.mocked(usePathname).mockReturnValue(path);
  jest.mocked(useSearchParams).mockReturnValue(new URLSearchParams(query) as ReturnType<typeof useSearchParams>);
};
const useTestRouter = () => useRouter() as unknown as { push: jest.Mock };

afterEach(() => {
  at('/');
  useTestRouter().push.mockClear();
});

async function pickCongress(user: ReturnType<typeof userEvent.setup>, label: RegExp) {
  await user.click(screen.getByRole('button', { name: 'Menu' }));
  const dialog = await screen.findByRole('dialog', { name: 'Menu' });
  await user.click(within(dialog).getByRole('button', { name: /Congress/ }));
  await user.click(await screen.findByRole('option', { name: label }));
}

describe('Seal / useCongressParam', () => {
  test('the seal is decorative', () => {
    const { container } = renderWithStore(<Seal className="size-9" />);
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('svg')).toHaveClass('size-9');
  });

  test('useCongressParam reads ?congress= or falls back to the current Congress', () => {
    at('/', 'congress=118');
    expect(renderHookWithStore(() => useCongressParam()).result.current).toBe(118);
    at('/');
    expect(renderHookWithStore(() => useCongressParam()).result.current).toBe(currentCongress());
  });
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
    expect(menu.parentElement).toHaveClass('col-start-1', 'row-start-1', 'tablet:hidden');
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

  test('the phone menu rings in on-masthead on its bar and in accent on its surface', async () => {
    at('/votes');
    const user = userEvent.setup();
    renderWithStore(<Masthead />);
    await user.click(screen.getByRole('button', { name: 'Menu' }));
    const dialog = await screen.findByRole('dialog', { name: 'Menu' });
    expect(within(dialog).getByRole('button', { name: 'Close menu' })).toHaveClass(...onMasthead);
    expect(within(dialog).getByRole('link', { name: 'Search' })).toHaveClass(...onMasthead);
    expect(within(dialog).getByRole('button', { name: 'Votes lists' })).toHaveClass('focus-visible:outline-accent');
  });

  test('picking a Congress on a by-Congress list keeps the tab and drops paging', async () => {
    at('/', 'offset=20&chamber=house');
    const user = userEvent.setup();
    renderWithStore(<Masthead />);
    await pickCongress(user, /118th/);
    expect(useTestRouter().push).toHaveBeenCalledWith('/?chamber=house&congress=118');
  });

  test('picking the current Congress clears the param', async () => {
    at('/', 'congress=118');
    const user = userEvent.setup();
    renderWithStore(<Masthead />);
    await pickCongress(user, new RegExp(`^${currentCongress()}`));
    expect(useTestRouter().push).toHaveBeenCalledWith('/');
  });

  test('picking a Congress on /search stays on /search', async () => {
    at('/search', 'q=hr+1');
    const user = userEvent.setup();
    renderWithStore(<Masthead />);
    await pickCongress(user, /117th/);
    expect(useTestRouter().push).toHaveBeenCalledWith('/search?q=hr+1&congress=117');
  });

  test('picking a Congress elsewhere goes to the first by-Congress list of the section', async () => {
    at('/bill/119/hr/1');
    const user = userEvent.setup();
    const first = renderWithStore(<Masthead />);
    await pickCongress(user, /117th/);
    expect(useTestRouter().push).toHaveBeenCalledWith(expect.stringContaining('congress=117'));
    useTestRouter().push.mockClear();
    first.unmount();
    at('/nowhere');
    renderWithStore(<Masthead />);
    await pickCongress(user, /116th/);
    expect(useTestRouter().push).toHaveBeenCalledWith(expect.stringContaining('congress=116'));
  });

  describe('phone menu', () => {
    test('opens with the current section expanded, links close it, Escape closes it', async () => {
      at('/votes');
      const user = userEvent.setup();
      renderWithStore(<Masthead />);
      await user.click(screen.getByRole('button', { name: 'Menu' }));
      const dialog = await screen.findByRole('dialog', { name: 'Menu' });
      expect(within(dialog).getByRole('button', { name: 'Votes lists' })).toHaveAttribute('aria-expanded', 'true');
      expect(within(dialog).getByRole('link', { name: 'All collections' })).toHaveAttribute('href', '/browse');
      await user.click(within(dialog).getByRole('link', { name: 'All collections' }));
      expect(screen.queryByRole('dialog')).toBeNull();

      await user.click(screen.getByRole('button', { name: 'Menu' }));
      await screen.findByRole('dialog');
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    test('expands and collapses sections; single-tab sections have no toggle', async () => {
      at('/nowhere');
      const user = userEvent.setup();
      renderWithStore(<Masthead />);
      await user.click(screen.getByRole('button', { name: 'Menu' }));
      const dialog = await screen.findByRole('dialog');
      const toggle = within(dialog).getByRole('button', { name: 'Bills lists' });
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await user.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(within(dialog).queryByRole('button', { name: 'Members lists' })).toBeNull();
    });

    test('the close and search buttons close the menu', async () => {
      at('/votes');
      const user = userEvent.setup();
      renderWithStore(<Masthead />);
      await user.click(screen.getByRole('button', { name: 'Menu' }));
      await user.click(await screen.findByRole('button', { name: 'Close menu' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Menu' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('link', { name: 'Search' }));
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });
});
