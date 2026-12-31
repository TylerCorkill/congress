import { afterEach, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { renderHookWithStore, renderWithStore, screen, within } from '@congress/test-utils/render';
import { currentCongress } from '@congress/core/format';
import { Masthead, Seal, useCongressParam } from './Masthead';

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
  const trigger = screen.getAllByRole('button', { name: /Congress/ })[0];
  await user.click(trigger);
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

describe('Masthead', () => {
  test('links the sections and marks the current one', () => {
    at('/votes');
    renderWithStore(<Masthead />);
    const nav = screen.getAllByRole('navigation', { name: 'Sections' })[0];
    expect(within(nav).getAllByRole('link')).toHaveLength(6);
    expect(within(nav).getByRole('link', { name: 'Votes' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Bills' })).not.toHaveAttribute('aria-current');
  });

  test('masthead controls ring in on-masthead; the menu lists button in accent', async () => {
    at('/votes');
    const user = userEvent.setup();
    renderWithStore(<Masthead />);
    const onMasthead = 'focus-visible:outline-on-masthead';
    for (const link of within(screen.getByRole('navigation', { name: 'Sections' })).getAllByRole('link')) expect(link).toHaveClass(onMasthead);
    expect(screen.getByRole('link', { name: 'Search' })).toHaveClass(onMasthead);
    expect(screen.getByRole('button', { name: 'Open menu' })).toHaveClass(onMasthead);
    await user.click(screen.getByRole('button', { name: 'Open menu' }));
    const dialog = await screen.findByRole('dialog', { name: 'Menu' });
    expect(within(dialog).getByRole('button', { name: 'Close menu' })).toHaveClass(onMasthead);
    expect(within(dialog).getByRole('link', { name: 'Search' })).toHaveClass(onMasthead);
    const lists = within(dialog).getByRole('button', { name: 'Votes lists' });
    expect(lists).toHaveClass('focus-visible:outline-accent');
    expect(lists).not.toHaveClass(onMasthead);
  });

  test('the search form carries the Congress along', () => {
    at('/members', 'congress=118');
    renderWithStore(<Masthead />);
    const form = screen.getByRole('search');
    expect(form).toHaveAttribute('action', '/search');
    expect(form.querySelector('input[name=congress]')).toHaveValue('118');
  });

  test('without ?congress= there is no hidden congress field; /search has no masthead search box', () => {
    at('/members');
    const { rerender } = renderWithStore(<Masthead />);
    expect(screen.getByRole('search').querySelector('input[name=congress]')).toBeNull();
    at('/search');
    rerender(<Masthead />);
    expect(screen.queryByRole('search')).toBeNull();
  });

  test('shows a Demo pill with the demo key only', () => {
    const { unmount } = renderWithStore(<Masthead />, { config: { demoKey: true } });
    expect(screen.getByText('Demo')).toBeInTheDocument();
    unmount();
    renderWithStore(<Masthead />);
    expect(screen.queryByText('Demo')).toBeNull();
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
      await user.click(screen.getByRole('button', { name: 'Open menu' }));
      const dialog = await screen.findByRole('dialog', { name: 'Menu' });
      expect(within(dialog).getByRole('button', { name: 'Votes lists' })).toHaveAttribute('aria-expanded', 'true');
      expect(within(dialog).getByRole('link', { name: 'All collections' })).toHaveAttribute('href', '/browse');
      await user.click(within(dialog).getByRole('link', { name: 'All collections' }));
      expect(screen.queryByRole('dialog')).toBeNull();

      await user.click(screen.getByRole('button', { name: 'Open menu' }));
      await screen.findByRole('dialog');
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    test('expands and collapses sections; single-tab sections have no toggle', async () => {
      at('/nowhere');
      const user = userEvent.setup();
      renderWithStore(<Masthead />);
      await user.click(screen.getByRole('button', { name: 'Open menu' }));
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
      await user.click(screen.getByRole('button', { name: 'Open menu' }));
      await user.click(await screen.findByRole('button', { name: 'Close menu' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Open menu' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('link', { name: 'Search' }));
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });
});
