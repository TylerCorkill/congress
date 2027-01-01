import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { AccessibilityInfo, Dimensions, Platform, ScrollView, StyleSheet, type ScaledSize } from 'react-native';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { memberListItem, memberListItemHouse, memberListItemSparse, membersEnvelope } from '@congress/test-utils/fixtures/members';
import { STATE_GRID, stateName } from '@congress/core/fingerprint';
import { currentCongress, ordinal, STATES } from '@congress/core/format';
import { NO_MATCH } from '@congress/core/memberList';
import { parseMembersParams } from '@congress/core/routeParams';
import { useFocusEffect } from 'expo-router';
import * as kit from './kit';
import { MembersScreen } from './MembersScreen';

const C = currentCongress();
const PATH = `/api/cg/member/congress/${C}`;

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const bioguideInput = () => screen.container.queryAll((i) => i.props.placeholder === 'e.g. P000197')[0]!;
const all = [memberListItem(), memberListItemHouse(), memberListItemSparse()];
const params = (sp: Record<string, string> = {}) => parseMembersParams(sp);
const size = (width: number, fontScale = 1) => jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 800, scale: 2, fontScale } as ScaledSize);
const many = (n: number) => Array.from({ length: n }, (_, i) => memberListItem({ bioguideId: `M${i}`, name: `Name${String(i).padStart(3, '0')}, Ann` }));
// The map draws its tiles once it knows its width.
const layout = async () => {
  for (const view of screen.container.queryAll((n) => typeof n.props.onLayout === 'function'))
    await fireEvent(view, 'layout', { persist: () => {}, nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 400 } } });
};
const names = () => screen.getAllByTestId('member-row').map((r) => r.props.accessibilityLabel as string);

describe('MembersScreen', () => {
  test('loading, then the current members with the map, the party frame and the words', async () => {
    stub = stubFetch({ [PATH]: { body: membersEnvelope(all) } });
    const release = stub.hold();
    const { navigator } = await renderWithStore(<MembersScreen params={params()} />);
    expect(screen.getByText('Loading members…')).toBeTruthy();
    expect(screen.getByText('By state')).toBeTruthy();
    expect(screen.queryByText('By party')).toBeNull();
    expect(screen.queryByText(/serving in/)).toBeNull();
    release();
    const rows = await screen.findAllByTestId('member-row');
    expect(rows).toHaveLength(1);
    expect(screen.getByText(`The one person serving in the ${ordinal(C)} Congress.`)).toBeTruthy();
    expect(screen.getByText('Showing 1 of 1 member')).toBeTruthy();
    expect(screen.getByText('By party')).toBeTruthy();
    // on a line of its own, so it is a control of the full height
    expect(screen.getByTestId('fingerprint-link')).toHaveStyle({ minHeight: 44 });
    expect(rows[0].props.accessibilityRole).toBe('link');
    expect(rows[0].props.accessibilityLabel).toBe('Ron Wyden, Democratic, Oregon, Senator');
    // The word joiner: the tag doesn't break at its hyphen.
    expect(screen.getByText('(D-\u2060OR)')).toBeTruthy();
    await fireEvent.press(rows[0]);
    expect(navigator.push).toHaveBeenCalledWith('/member/W000779', undefined);
    await pressInAll(screen, fireEvent as never);
    await scrollAndRefresh(screen, act);
  });

  test('everyone: seats in words, former members, and a row with little on record', async () => {
    stub = stubFetch({
      [PATH]: {
        body: membersEnvelope([
          ...all,
          memberListItem({ bioguideId: undefined, name: 'Nobody, No', state: 'Atlantis', partyName: undefined } as never),
          memberListItem({ bioguideId: undefined, name: 'Stateless, Sam', state: undefined, partyName: undefined } as never),
        ]),
      },
    });
    await renderWithStore(<MembersScreen params={params({ current: 'all' })} />);
    await screen.findAllByTestId('member-row');
    expect(names()).toContain('Jodey C. Arrington, Republican, Texas, Representative, district 19. Former member');
    expect(names()).toContain('No Nobody, Independents, Atlantis, Senator');
    expect(names()).toContain('Sam Stateless, Independents, Senator');
    expect(screen.getByText(/who have served in .* including those who left early/)).toBeTruthy();
  });

  test('all 56 tiles are links named with their state and count', async () => {
    const places = Object.keys(STATE_GRID);
    expect(places).toHaveLength(56);
    // two in Texas, none in Guam, one everywhere else
    const everywhere = [...places.filter((c) => c !== 'GU'), 'TX'].map((c, i) => memberListItem({ bioguideId: `S${i}`, state: c === 'VI' ? 'Virgin Islands' : STATES[c] }));
    stub = stubFetch({ [PATH]: { body: membersEnvelope(everywhere) } });
    await renderWithStore(<MembersScreen params={params()} />);
    await screen.findAllByTestId('member-row');
    await layout();
    for (const c of places) {
      const [n, words] = c === 'GU' ? [0, 'no members'] : c === 'TX' ? [2, '2 members'] : [1, '1 member'];
      expect(screen.getByRole('link', { name: `${c} ${n}. ${stateName(c)}: ${words}` })).toBeTruthy();
    }
  });

  test('the map opens a state with the filters and search of the moment', async () => {
    stub = stubFetch({ [PATH]: { body: membersEnvelope(all) } });
    const { navigator } = await renderWithStore(<MembersScreen params={params({ q: 'wy', party: 'D' })} />);
    await screen.findAllByTestId('member-row');
    await layout();
    await fireEvent.press(screen.getByRole('link', { name: /Texas: no members/ }));
    expect(navigator.push).toHaveBeenCalledWith('/members?state=TX&party=D&q=wy', { scroll: false });
  });

  test('50 a page: one column on a phone, two on a tablet, read down', async () => {
    size(390);
    stub = stubFetch({ [PATH]: { body: membersEnvelope(many(53)) } });
    const { navigator } = await renderWithStore(<MembersScreen params={params()} />);
    await screen.findAllByTestId('member-row');
    expect(screen.getAllByTestId('member-column')).toHaveLength(1);
    expect(names()).toHaveLength(50);
    expect(screen.getByText('Showing 1 to 50 of 53 members')).toBeTruthy();
    expect(screen.getByText('Page 1 of 2')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Next page' }));
    expect(navigator.push).toHaveBeenCalledWith('/members?offset=50', { scroll: false });
  });

  test('a new page starts at the top of the list, not before', async () => {
    const scrollTo = jest.fn();
    jest.spyOn(kit, 'useScrollTo').mockReturnValue(scrollTo);
    stub = stubFetch({ [PATH]: { body: membersEnvelope(many(53)) } });
    const view = await renderWithStore(<MembersScreen params={params()} />);
    await screen.findAllByTestId('member-row');
    expect(scrollTo).not.toHaveBeenCalled();
    await view.rerender(<MembersScreen params={params({ offset: '50' })} />);
    expect(screen.getByText('Showing 51 to 53 of 53 members')).toBeTruthy();
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  test('the tablet columns, and one column again at the largest text', async () => {
    stub = stubFetch({ [PATH]: { body: membersEnvelope(many(3)) } });
    size(820);
    await renderWithStore(<MembersScreen params={params()} />);
    await screen.findAllByTestId('member-row');
    const columns = screen.getAllByTestId('member-column');
    expect(columns).toHaveLength(2);
    expect(columns.map((c) => c.queryAll((n) => n.props.testID === 'member-row' && n.props.accessibilityRole === 'link').length)).toEqual([2, 1]);
    expect(StyleSheet.flatten(columns[0].props.style).flex).toBe(1);
    size(820, 2);
    await renderWithStore(<MembersScreen params={params()} />);
    await screen.findAllByTestId('member-row');
    expect(screen.getAllByTestId('member-column')).toHaveLength(1);
  });

  test('one error with "Try again" covers the list and the map', async () => {
    stub = stubFetch({ [PATH]: { status: 500, body: { error: 'down' } } });
    await renderWithStore(<MembersScreen params={params()} />);
    expect(await screen.findByText('down')).toBeTruthy();
    expect(screen.queryByText('By state')).toBeNull();
    expect(screen.queryByText('By party')).toBeNull();
    expect(screen.queryByTestId('member-row')).toBeNull();
    expect(screen.queryByText(NO_MATCH)).toBeNull();
    stub.restore();
    stub = stubFetch({ [PATH]: { body: membersEnvelope(all) } });
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findAllByTestId('member-row')).toHaveLength(1);
    expect(screen.getByText('By state')).toBeTruthy();
  });

  test('no results keeps the map and drops the party frame and the intro', async () => {
    stub = stubFetch({ [PATH]: { body: membersEnvelope(all) } });
    await renderWithStore(<MembersScreen params={params({ state: 'WY' })} />);
    expect(await screen.findByText(NO_MATCH)).toBeTruthy();
    expect(screen.getByText('By state')).toBeTruthy();
    expect(screen.queryByText('By party')).toBeNull();
    expect(screen.queryByText(/serving in/)).toBeNull();
  });

  test('a search dropped because another page had opened is sent again when the screen is shown again', async () => {
    let shown = () => {};
    jest.mocked(useFocusEffect).mockImplementation((effect) => void (shown = effect));
    stub = stubFetch({ [PATH]: { body: membersEnvelope(all) } });
    const { navigator } = await renderWithStore(<MembersScreen params={params()} />);
    await screen.findAllByTestId('member-row');
    await fireEvent.changeText(screen.getByLabelText('Name or state'), 'wyden');
    await waitFor(() => expect(navigator.replace).toHaveBeenCalledTimes(1));
    // the address is unchanged: the replace was dropped
    await act(async () => shown());
    await waitFor(() => expect(navigator.replace).toHaveBeenCalledTimes(2));
    expect(navigator.replace).toHaveBeenLastCalledWith('/members?q=wyden', { scroll: false });
    jest.mocked(useFocusEffect).mockReset();
  });

  test('a rotation goes back to what was on screen', async () => {
    const native = require('@react-native/jest-preset/jest/MockNativeMethods').default as { measureLayout: jest.Mock<(inner: unknown, cb: (x: number, y: number, w: number, h: number) => void) => void> };
    native.measureLayout.mockImplementation((_inner, cb) => cb(0, 120, 0, 100));
    const proto = ScrollView.prototype as unknown as Record<string, jest.Mock>;
    proto.getInnerViewRef.mockReturnValue({});
    const window = Dimensions.get('window');
    const sized = (width: number) => act(() => Dimensions.set({ window: { width, height: 900, scale: 2, fontScale: 1 } }));
    await sized(390);
    stub = stubFetch({ [PATH]: { body: membersEnvelope(many(50)) } });
    await renderWithStore(<MembersScreen params={params({ current: 'all' })} />);
    await screen.findAllByTestId('member-row');
    await fireEvent.scroll(screen.getByTestId('members-screen'), { nativeEvent: { contentOffset: { x: 0, y: 200 }, layoutMeasurement: { width: 390, height: 800 } } });
    proto.scrollTo.mockClear();
    await sized(844);
    await act(() => new Promise<void>((done) => setTimeout(done, 200)));
    expect(proto.scrollTo).toHaveBeenLastCalledWith({ y: 200, animated: false });
    await act(() => Dimensions.set({ window }));
  });

  test('a past Congress is counted on the Filters button', async () => {
    stub = stubFetch({ '/api/cg/member/congress/118': { body: membersEnvelope(all) } });
    await renderWithStore(<MembersScreen params={params({ congress: '118' })} />);
    expect(await screen.findByText('Filters (1)')).toBeTruthy();
  });

  test('the count and "no match" are a live region, and VoiceOver is told when a filter changes them', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios');
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    stub = stubFetch({ [PATH]: { body: membersEnvelope(all) } });
    const view = await renderWithStore(<MembersScreen params={params()} />);
    await screen.findByText('Showing 1 of 1 member');
    expect(screen.getByTestId('member-result').props.accessibilityLiveRegion).toBe('polite');
    say.mockClear();
    await view.rerender(<MembersScreen params={params({ current: 'all' })} />);
    expect(say).toHaveBeenLastCalledWith('Showing 1 to 3 of 3 members');
    await view.rerender(<MembersScreen params={params({ q: 'nobody' })} />);
    expect(say).toHaveBeenLastCalledWith(NO_MATCH);
    say.mockClear();
    await view.rerender(<MembersScreen params={params({ q: 'nobody' })} />);
    expect(say).not.toHaveBeenCalled();
  });

  test('a page past the end offers the way back', async () => {
    stub = stubFetch({ [PATH]: { body: membersEnvelope(all) } });
    await renderWithStore(<MembersScreen params={params({ offset: '50' })} />);
    expect(await screen.findByRole('link', { name: 'Previous page' })).toBeTruthy();
    expect(screen.queryByText(/^Showing/)).toBeNull();
  });

  test('the filter sheet: every control and the Bioguide ID box', async () => {
    stub = stubFetch({ [PATH]: { body: membersEnvelope(all) } });
    const { navigator } = await renderWithStore(<MembersScreen params={params({ state: 'or', chamber: 'senate', party: 'd', current: 'all' })} />);
    await screen.findAllByTestId('member-row');
    expect(screen.getByText('Filters (4)')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('filters-button'));
    await fireEvent.press(screen.getByRole('radio', { name: 'House' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Rep.' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Former' }));
    expect(navigator.push).toHaveBeenCalledTimes(3);
    await fireEvent.changeText(bioguideInput(), 'p000197');
    await fireEvent(bioguideInput(), 'submitEditing');
    await fireEvent.press(screen.getByTestId('filters-button'));
    await fireEvent.press(screen.getByText('Go'));
    await waitFor(() => expect(navigator.push).toHaveBeenCalledWith('/member/P000197'));
    await fireEvent.press(screen.getByTestId('filters-button'));
    await tapAll(screen, fireEvent as never, { text: 'a000375' });
  });
});
