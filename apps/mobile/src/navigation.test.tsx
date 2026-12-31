import { describe, expect, jest, test, beforeEach } from '@jest/globals';
import { router, useGlobalSearchParams, usePathname, useSegments } from 'expo-router';
import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { useNavigator, type Navigator } from '@congress/core/nav';
import { ExpoNavigatorProvider, TABS, TAB_ROOT, deepLinkHref, normalizeHref, openDeepLink, rootTab, splitHref, tabHref, tabOf } from './navigation';

describe('path helpers', () => {
  test('TABS and their roots', () => {
    expect(TABS).toEqual(['bills', 'members', 'votes', 'browse', 'search']);
    expect(TAB_ROOT.bills).toBe('/');
  });

  test('rootTab finds the tab a root path belongs to', () => {
    expect(rootTab('/')).toBe('bills');
    expect(rootTab('/members')).toBe('members');
    expect(rootTab('/votes')).toBe('votes');
    expect(rootTab('/browse')).toBe('browse');
    expect(rootTab('/search')).toBe('search');
    expect(rootTab('/member/X000001')).toBeUndefined();
  });

  test('tabOf: roots, sections, collections and the browse fallback', () => {
    expect(tabOf('/votes')).toBe('votes');
    expect(tabOf('/bill/119/hr/1')).toBe('bills');
    expect(tabOf('/member/P000197')).toBe('members');
    expect(tabOf('/house-vote/118/1/5')).toBe('votes');
    expect(tabOf('/vote/senate/118/1/5')).toBe('votes');
    expect(tabOf('/browse/house-votes')).toBe('votes');
    expect(tabOf('/browse/nominations')).toBe('browse');
    expect(tabOf('/committee/senate/ssju00')).toBe('browse');
    expect(tabOf('/nowhere')).toBe('browse');
  });

  test('tabHref prefixes the tab group and keeps the query', () => {
    expect(tabHref('members', '/member/X?tab=cosponsored')).toBe('/(tabs)/(members)/member/X?tab=cosponsored');
    expect(tabHref('bills', '/')).toBe('/(tabs)/(bills)');
    expect(tabHref('bills', '/?congress=118')).toBe('/(tabs)/(bills)?congress=118');
  });

  test('deepLinkHref applies the web redirects then picks the section tab', () => {
    expect(deepLinkHref('/bill/119/hr/1')).toBe('/(tabs)/(bills)/bill/119/hr/1');
    expect(deepLinkHref('/watchlist')).toBe('/(tabs)/(bills)');
    expect(deepLinkHref('/browse/house-votes')).toBe('/(tabs)/(votes)/votes?chamber=house');
    expect(normalizeHref('/members/')).toBe('/members');
    expect(splitHref('/a?b=1#c')).toEqual({ path: '/a', query: '?b=1' });
  });

  test('openDeepLink navigates with the list anchored beneath', () => {
    openDeepLink('/member/X000001');
    expect(router.navigate).toHaveBeenCalledWith('/(tabs)/(members)/member/X000001', { withAnchor: true });
  });
});

describe('ExpoNavigatorProvider', () => {
  let nav!: Navigator;
  function Grab() {
    nav = useNavigator();
    return <Text>grab</Text>;
  }
  async function mountAt(pathname: string, segments: string[]) {
    jest.mocked(usePathname).mockReturnValue(pathname);
    jest.mocked(useSegments).mockReturnValue(segments as never);
    await render(
      <ExpoNavigatorProvider>
        <Grab />
      </ExpoNavigatorProvider>,
    );
    expect(screen.getByText('grab')).toBeTruthy();
  }
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('push stacks a detail on the current tab', async () => {
    await mountAt('/members', ['(tabs)', '(members)', 'members']);
    nav.push('/bill/119/hr/1');
    expect(router.push).toHaveBeenCalledWith('/(tabs)/(members)/bill/119/hr/1');
  });

  test('push to another tab root switches tabs (navigate)', async () => {
    await mountAt('/members', ['(tabs)', '(members)', 'members']);
    nav.push('/votes?chamber=house');
    expect(router.navigate).toHaveBeenCalledWith('/(tabs)/(votes)/votes?chamber=house');
    expect(router.push).not.toHaveBeenCalled();
  });

  test('push {scroll:false} to the page already shown sets its params in place', async () => {
    jest.mocked(useGlobalSearchParams).mockReturnValue({ party: 'D', q: 'wy' });
    await mountAt('/members', ['(tabs)', '(members)', 'members']);
    nav.push('/members?state=OR&q=wy', { scroll: false });
    expect(router.setParams).toHaveBeenCalledWith({ party: undefined, state: 'OR', q: 'wy' });
    expect(router.push).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
  });

  test('replace to the page already shown sets its params; path params stay', async () => {
    jest.mocked(useGlobalSearchParams).mockReturnValue({ id: 'X', tab: 'cosponsored' });
    await mountAt('/member/X', ['(tabs)', '(members)', 'member', '[id]']);
    nav.replace('/member/X');
    expect(router.setParams).toHaveBeenCalledWith({ tab: undefined });
    expect(router.replace).not.toHaveBeenCalled();
  });

  test('push {scroll:false} to a different path still pushes', async () => {
    await mountAt('/members', ['(tabs)', '(members)', 'members']);
    nav.push('/member/X', { scroll: false });
    expect(router.push).toHaveBeenCalledWith('/(tabs)/(members)/member/X');
  });

  test('push to the current tab root pushes (same tab, not scroll:false)', async () => {
    await mountAt('/members', ['(tabs)', '(members)', 'members']);
    nav.push('/members?state=OR');
    expect(router.push).toHaveBeenCalledWith('/(tabs)/(members)/members?state=OR');
  });

  test('outside any tab the section decides', async () => {
    await mountAt('/', []);
    nav.push('/member/X');
    expect(router.push).toHaveBeenCalledWith('/(tabs)/(members)/member/X');
    // a typed search that comes due after leaving its page
    nav.replace('/members?q=ron', { scroll: false });
    expect(router.replace).not.toHaveBeenCalled();
    nav.replace('/bill/119/hr/1');
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/(bills)/bill/119/hr/1');
  });

  test('an unknown group is no tab; replace stays in the current tab', async () => {
    await mountAt('/votes', ['(tabs)', '(nope)', 'votes']);
    nav.push('/member/X');
    expect(router.push).toHaveBeenCalledWith('/(tabs)/(members)/member/X');
    jest.mocked(router.replace).mockClear();
    await mountAt('/browse', ['(tabs)', '(browse)', 'browse']);
    nav.replace('/member/X');
    expect(router.replace).toHaveBeenCalledWith('/(tabs)/(browse)/member/X');
  });
});
