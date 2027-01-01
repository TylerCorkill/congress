import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { useState } from 'react';
import { AccessibilityInfo, Dimensions, Linking, Pressable, ScrollView, StyleSheet, type ScaledSize } from 'react-native';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { memberDetail, memberDetailSparse, memberEnvelope, FOURTEEN_SUBJECTS, sponsoredCareer, sponsoredEnvelope, sponsoredItem } from '@congress/test-utils/fixtures/members';
import { MemberScreen } from './MemberScreen';

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const M = '/api/cg/member/W000779';
const width = (w: number, fontScale = 1) => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: w, height: 800, scale: 2, fontScale } as ScaledSize);
const text = async (t: string | RegExp) => expect(await screen.findByText(t)).toBeTruthy();
const props = (o: Partial<Parameters<typeof MemberScreen>[0]> = {}) => ({ id: 'W000779', tab: 'sponsored' as const, offset: 0, fp: 0, ...o });
const items = (congress: number, n: number) =>
  Array.from({ length: n }, (_, i) =>
    sponsoredItem({ congress, number: String(congress * 1000 + i), policyArea: { name: i % 2 ? 'Health' : 'Taxation' }, latestAction: i === 0 ? { actionDate: '2025-01-01', text: 'Became Public Law No: 1.' } : undefined }),
  );
const routes = () => ({
  [M]: { delay: 20, body: memberEnvelope() },
  [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([...items(119, 12), ...items(118, 12)], { pagination: { count: 24 } }) },
  [`${M}/cosponsored-legislation`]: { body: { cosponsoredLegislation: [sponsoredItem()], pagination: { count: 1 } } },
});

const bar = (subject: string, n: number) => screen.getByRole('togglebutton', { name: `${subject}, ${n}` });
const findBar = (subject: string) => screen.findByRole('togglebutton', { name: new RegExp(`^${subject}, `) });
const rows = () => screen.queryAllByTestId('bill-row').length;
const list = (bills: ReturnType<typeof sponsoredCareer>) => ({ ...routes(), [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(bills, { pagination: { count: bills.length } }) } });
const tick = () => act(async () => void jest.advanceTimersByTime(100));

describe('MemberScreen', () => {
  test('loading, then the title band, frames, sponsored rows and fingerprint', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    stub = stubFetch(routes());
    const release = stub.hold();
    const { navigator } = await renderWithStore(<MemberScreen {...props()} />);
    expect(screen.getByText('Loading member…')).toBeTruthy();
    expect(screen.queryByText('At a glance')).toBeNull();
    await act(async () => release());
    await text('Senator, Oregon');
    await text('Democratic, in the Senate since 2025');
    expect(screen.getByLabelText('Portrait of Ron Wyden')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Legislation' })).toBeTruthy();
    expect(screen.getByTestId('tab-sponsored').props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId('tab-cosponsored')).toBeTruthy();
    await text('At a glance');
    await text('Terms');
    await text('221 Dirksen Senate Office Building');
    await waitFor(() => expect(screen.getAllByTestId('bill-row').length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.getByText('What they work on')).toBeTruthy());

    await fireEvent.press(screen.getByText('Open on congress.gov'));
    expect(open).toHaveBeenLastCalledWith('https://www.congress.gov/member/W000779');
    await fireEvent.press(screen.getByText('(202) 224-5244'));
    expect(open).toHaveBeenLastCalledWith('tel:2022245244');
    await fireEvent.press(screen.getByText('Members from Oregon'));
    expect(navigator.push).toHaveBeenLastCalledWith('/members?state=OR', undefined);

    const before = stub.calls.length;
    await scrollAndRefresh(screen, act);
    await waitFor(() => expect(stub.calls.length).toBeGreaterThan(before));
    await pressInAll(screen, fireEvent as never);
    await tapAll(screen, fireEvent as never);
  });

  test.each([
    [390, 'stacked'],
    [820, 'side by side'],
    [1180, 'beside'],
  ])('at %i points the frames are %s', async (w, where) => {
    width(w);
    stub = stubFetch(routes());
    await renderWithStore(<MemberScreen {...props()} />);
    // the styles of the frames' containers, from the heading up
    const up: Record<string, unknown>[] = [];
    for (let n = (await screen.findByText('At a glance')).parent; n; n = n.parent) up.push(StyleSheet.flatten(n.props.style) ?? {});
    const across = up.some((st) => st.flexDirection === 'row' && st.flexWrap === 'wrap');
    const column = up.some((st) => st.width === 350);
    expect({ across, column }).toEqual({ across: where === 'side by side', column: where === 'beside' });
  });

  test('a portrait that fails leaves the plain band', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<MemberScreen {...props()} />);
    await fireEvent(await screen.findByLabelText('Portrait of Ron Wyden'), 'error');
    expect(screen.queryByLabelText('Portrait of Ron Wyden')).toBeNull();
    expect(screen.getByText('Senator, Oregon')).toBeTruthy();
  });

  test('official wording stops at three lines', async () => {
    const odd = sponsoredItem({ latestAction: { actionDate: '2025-02-01', text: 'Something nobody has worded before.' } });
    stub = stubFetch({ ...routes(), [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([odd], { pagination: { count: 1 } }) } });
    await renderWithStore(<MemberScreen {...props()} />);
    expect((await screen.findByText('Something nobody has worded before.')).props.numberOfLines).toBe(3);
  });

  test('our sentences are never cut, and the official text is not shown', async () => {
    const law = sponsoredItem({ congress: 119, number: '1', latestAction: { actionDate: '2025-01-01', text: 'Became Public Law No: 119-1.' } });
    stub = stubFetch({ ...routes(), [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([law], { pagination: { count: 1 } }) } });
    await renderWithStore(<MemberScreen {...props()} />);
    expect((await screen.findByText('It became law.')).props.numberOfLines).toBeUndefined();
    expect(screen.queryByText(/Became Public Law/)).toBeNull();
  });

  test('a new page changes the params in place', async () => {
    stub = stubFetch({ ...routes(), [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(items(119, 50), { pagination: { count: 120 } }) } });
    function Host() {
      const [offset, setOffset] = useState(0);
      return (
        <>
          <MemberScreen {...props({ offset })} />
          <Pressable testID="next-page" onPress={() => setOffset(50)} />
        </>
      );
    }
    const { navigator } = await renderWithStore(<Host />);
    await fireEvent.press(await screen.findByText('Older'));
    expect(navigator.push).toHaveBeenLastCalledWith('/member/W000779?offset=50', { scroll: false });
    await fireEvent.press(screen.getByTestId('next-page'));
    await text('Newer');
  });

  // 210 bills, half in one policy area: just over the 100 a chosen subject starts with.
  test('choosing a bar lists its bills 100 at a time; again, or Show all, brings the list back', async () => {
    const reader = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => {});
    stub = stubFetch({ ...routes(), [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(items(119, 210), { pagination: { count: 210 } }) } });
    jest.useFakeTimers({ advanceTimers: true });
    try {
      await renderWithStore(<MemberScreen {...props({ fp: 119 })} />);
      await findBar('Health');
      await waitFor(() => expect(rows()).toBeGreaterThan(0));
      await fireEvent.press(bar('Health', 105));
      await tick();
      // the same words as the web's list note, and the screen reader is taken to it
      expect(screen.getByText('105 bills and resolutions on Health in the 119th Congress.')).toBeTruthy();
      expect(reader).toHaveBeenCalledWith(expect.anything(), 'focus');
      expect(bar('Health', 105).props.accessibilityState.checked).toBe(true);
      expect(rows()).toBe(100);
      await fireEvent.press(screen.getByText('Show 5 more'));
      expect(rows()).toBe(105);
      await fireEvent.press(screen.getByTestId('show-all'));
      expect(screen.queryByTestId('show-all')).toBeNull();
      await fireEvent.press(bar('Taxation', 105));
      await fireEvent.press(bar('Taxation', 105));
      await tick();
      expect(screen.queryByTestId('show-all')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  test.each<[string, [string | null, number][], number[]]>([
    ['a House member', [['Taxation', 9], ['Health', 4], [null, 2]], [119]],
    ['a senator', FOURTEEN_SUBJECTS, [119, 117]],
    ['a former member', [['Congress', 11], [null, 6], ['Taxation', 5]], [118]],
  ])('%s: every bar’s number is the number of bills it lists', async (_, spread, congresses) => {
    const bills = congresses.flatMap((c, i) => sponsoredCareer(spread, c, i * 500));
    stub = stubFetch(list(bills));
    await renderWithStore(<MemberScreen {...props()} />);
    await screen.findByText('What they work on');
    await findBar(spread.find(([a]) => a)![0]!);
    const more = screen.queryByText('Show all subjects');
    if (more) await fireEvent.press(more);
    let listed = 0;
    for (const [area, n] of spread) {
      await fireEvent.press(area == null ? screen.getByText('List them') : bar(area, n * congresses.length));
      expect(rows()).toBe(n * congresses.length);
      listed += rows();
    }
    expect(listed).toBe(bills.length);
  }, 60_000);

  test('twelve subjects first; "Show all subjects" opens the rest; "List them" lists those with none', async () => {
    stub = stubFetch(list(sponsoredCareer(FOURTEEN_SUBJECTS)));
    await renderWithStore(<MemberScreen {...props()} />);
    await findBar('Subject A');
    await text(/Showing the twelve largest of 14 policy areas\. 3 have no policy area yet\./);
    expect(screen.queryByRole('togglebutton', { name: /^Subject M, / })).toBeNull();
    await fireEvent.press(screen.getByText('Show all subjects'));
    expect(bar('Subject M', 3)).toBeTruthy();
    expect(screen.queryByText('Show all subjects')).toBeNull();
    expect(screen.queryByText(/Showing the twelve largest/)).toBeNull();
    await fireEvent.press(screen.getByText('List them'));
    await text('3 bills and resolutions with no policy area yet, in the 119th Congress.');
    expect(rows()).toBe(3);
    await fireEvent.press(screen.getByText('List them'));
    expect(screen.queryByTestId('show-all')).toBeNull();
  });

  test('a career past the load limit says so, and its bars match their lists', async () => {
    // full pages of 250, so the cap on pages is what stops the load
    const page = (offset: number) => sponsoredCareer([['Taxation', 3], [null, 247]], 119 - Math.floor(offset / 1000), offset);
    stub = stubFetch({
      ...routes(),
      [M]: { body: memberEnvelope(memberDetail({ sponsoredLegislation: { count: 4000 } } as never)) },
      [`${M}/sponsored-legislation`]: (c) => ({ body: sponsoredEnvelope(page(Number(c.query.get('offset'))), { pagination: { count: 4000, next: 'x' } }) }),
    });
    await renderWithStore(<MemberScreen {...props()} />);
    expect(await screen.findByText(/^The most recent 2,000 bills and resolutions, from the 118th to the 119th Congress, by policy area\. Older ones are not counted\./, {}, { timeout: 30_000 })).toBeTruthy();
    await fireEvent.press(bar('Taxation', 24));
    expect(rows()).toBe(24);
  }, 60_000);

  test('choosing a Congress or a tab clears the chosen subject', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<MemberScreen {...props()} />);
    await findBar('Health');
    await fireEvent.press(await findBar('Health'));
    await fireEvent.press(screen.getByRole('combobox', { name: /Congress/ }));
    await fireEvent.press(screen.getByText('118th Congress'));
    expect(navigator.push).toHaveBeenLastCalledWith('/member/W000779?fp=118', { scroll: false });
    expect(screen.queryByTestId('show-all')).toBeNull();
    await fireEvent.press(await findBar('Health'));
    await fireEvent.press(screen.getByTestId('tab-cosponsored'));
    expect(screen.queryByTestId('show-all')).toBeNull();
  });

  test('the comparison links make one sentence; where they stand and the time chart follow', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<MemberScreen {...props()} />);
    await text(/^In the 119th Congress, compare with Oregon, Oregon Democrats, all Democrats or the whole 119th Congress\.$/);
    await fireEvent.press(screen.getByText('Oregon Democrats'));
    expect(navigator.push).toHaveBeenLastCalledWith('/fingerprint/119?state=OR&party=D', undefined);
    expect(screen.getByRole('header', { name: 'Where they stand' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Introduced per Congress' })).toBeTruthy();
    expect(screen.queryByTestId('chart:Treemap')).toBeNull();
  });

  test('the Cosponsored tab', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<MemberScreen {...props({ tab: 'cosponsored' })} />);
    await waitFor(() => expect(screen.getAllByTestId('bill-row')).toHaveLength(1));
    expect(screen.getByTestId('tab-cosponsored').props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByTestId('tab-sponsored'));
    expect(navigator.push).toHaveBeenLastCalledWith('/member/W000779', { scroll: false });
  });

  test('another page loading dims the old rows', async () => {
    stub = stubFetch(routes());
    const view = await renderWithStore(<MemberScreen {...props()} />);
    const dimmed = () => StyleSheet.flatten(screen.getByTestId('member-list').props.style)?.opacity;
    await waitFor(() => expect(screen.getAllByTestId('bill-row').length).toBeGreaterThan(0));
    expect(dimmed()).toBeUndefined();
    const release = stub.hold();
    await view.rerender(<MemberScreen {...props({ offset: 50 })} />);
    expect(dimmed()).toBe(0.6);
    await act(async () => release());
    await waitFor(() => expect(dimmed()).toBeUndefined());
  });

  test('a rotation goes back to what was on screen', async () => {
    const native = require('@react-native/jest-preset/jest/MockNativeMethods').default as { measureLayout: jest.Mock<(inner: unknown, cb: (x: number, y: number, w: number, h: number) => void) => void> };
    native.measureLayout.mockImplementation((_inner, cb) => cb(0, 120, 0, 100));
    const proto = ScrollView.prototype as unknown as Record<string, jest.Mock>;
    proto.getInnerViewRef.mockReturnValue({});
    const window = Dimensions.get('window');
    const sized = (width: number) => act(() => Dimensions.set({ window: { width, height: 900, scale: 2, fontScale: 1 } }));
    await sized(390);
    stub = stubFetch(routes());
    await renderWithStore(<MemberScreen {...props()} />);
    await screen.findByText('What they work on');
    await fireEvent.scroll(screen.getByTestId('member-screen'), { nativeEvent: { contentOffset: { x: 0, y: 200 }, layoutMeasurement: { width: 390, height: 800 } } });
    proto.scrollTo.mockClear();
    await sized(844);
    await act(() => new Promise<void>((done) => setTimeout(done, 200)));
    expect(proto.scrollTo).toHaveBeenLastCalledWith({ y: 200, animated: false });
    await act(() => Dimensions.set({ window }));
  });

  test('a page with only amendments says so and keeps the pager; the counts say what they count', async () => {
    stub = stubFetch({ ...routes(), [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(Array.from({ length: 50 }, (_, i) => ({ congress: 119, amendmentNumber: String(i) }) as never), { pagination: { count: 200 } }) } });
    await renderWithStore(<MemberScreen {...props({ offset: 50 })} />);
    await text('This page of the list has only amendments.');
    expect(screen.queryByText('No sponsored bills.')).toBeNull();
    await text('Counts and pages include amendments. Only bills and resolutions are listed.');
    await text('Page 2 of 4');
    expect(screen.getByRole('link', { name: 'Older' })).toBeTruthy();
  });

  test('a sparse former member without a portrait, frames or bills', async () => {
    stub = stubFetch({
      '/api/cg/member/X000001': { body: memberEnvelope(memberDetailSparse({ state: undefined })) },
      '/api/cg/member/X000001/sponsored-legislation': { body: sponsoredEnvelope([]) },
      '/api/cg/member/X000001/cosponsored-legislation': { body: { cosponsoredLegislation: [], pagination: { count: 0 } } },
    });
    const view = await renderWithStore(<MemberScreen {...props({ id: 'X000001' })} />);
    await text('Jane Doe');
    await text('No sponsored bills.');
    expect(screen.queryByLabelText(/Portrait of/)).toBeNull();
    expect(screen.queryByText('At a glance')).toBeNull();
    expect(screen.queryByText('Terms')).toBeNull();
    await view.unmount();
    await renderWithStore(<MemberScreen {...props({ id: 'X000001', tab: 'cosponsored' })} />);
    await text('No cosponsored bills.');
  });

  test('a former House member: the seat, the years served and each term', async () => {
    stub = stubFetch({
      '/api/cg/member/A000375': {
        body: memberEnvelope(
          memberDetail({
            bioguideId: 'A000375',
            directOrderName: 'Jodey Arrington',
            currentMember: false,
            state: 'Texas',
            sponsoredLegislation: { count: 0 },
            terms: [
              { chamber: 'House of Representatives', congress: 115, startYear: 2017, endYear: 2019, district: 19, stateCode: 'TX' },
              { chamber: 'House of Representatives', congress: 116, startYear: 2019, endYear: 2025, district: 13, stateCode: 'TX' },
            ],
          }),
        ),
      },
      '/api/cg/member/A000375/sponsored-legislation': { body: sponsoredEnvelope([]) },
    });
    await renderWithStore(<MemberScreen {...props({ id: 'A000375' })} />);
    await text('Former representative, Texas district 13');
    await text(/served in the House from 2017 to 2025/);
    await text('District 19, 115th Congress');
    await text('2019 to 2025');
  });

  test('a failed list says so in the tab and can be tried again', async () => {
    stub = stubFetch({ ...routes(), [`${M}/sponsored-legislation`]: { status: 500, body: { error: 'list down' } } });
    await renderWithStore(<MemberScreen {...props()} />);
    await text('These bills can’t be shown');
    const before = stub.calls.length;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(stub.calls.length).toBeGreaterThan(before));
  });

  test('the fingerprint reports a failed sponsored list', async () => {
    stub = stubFetch({ ...routes(), [`${M}/sponsored-legislation`]: { status: 500, body: { error: 'x' } } });
    await renderWithStore(<MemberScreen {...props()} />);
    await screen.findByText('Senator, Oregon');
    await waitFor(() => expect(screen.queryByText(/Loading sponsored/)).toBeNull());
  });

  test('the demo key replaces the fingerprint', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<MemberScreen {...props()} />, { config: { demoKey: true } });
    await screen.findByText('Senator, Oregon');
    expect(screen.getAllByTestId('key-required').length).toBeGreaterThan(0);
  });

  test('a member the API does not have, with nothing to retry', async () => {
    stub = stubFetch({ [M]: { status: 404, body: { error: 'nope' } } });
    await renderWithStore(<MemberScreen {...props()} />);
    await text('Member not found');
    expect(screen.getByRole('header', { name: 'Member' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  test('an empty answer is a member not found too', async () => {
    stub = stubFetch({ [M]: { body: {} } });
    await renderWithStore(<MemberScreen {...props()} />);
    await text('Member not found');
  });

  test('a failed member can be tried again', async () => {
    stub = stubFetch({ [M]: { status: 500, body: { error: 'member down' } } });
    await renderWithStore(<MemberScreen {...props()} />);
    await text('This member can’t be shown');
    expect(screen.getByRole('header', { name: 'Member' })).toBeTruthy();
    const before = stub.calls.length;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(stub.calls.length).toBeGreaterThan(before));
  });
});

describe('MemberScreen details', () => {
  test('the sponsored list says it is loading, with a size-specific message for the fingerprint', async () => {
    stub = stubFetch({ ...routes(), [M]: { body: memberEnvelope(memberDetail({ sponsoredLegislation: { count: 40, url: '' } })) }, [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(items(119, 5), { pagination: { count: 5 } }) } });
    const release = stub.hold(`${M}/sponsored-legislation`);
    await renderWithStore(<MemberScreen {...props()} />);
    expect(await screen.findByText('Loading sponsored bills…')).toBeTruthy();
    expect(screen.getByText('Loading bills…')).toBeTruthy();
    release();
    await waitFor(() => expect(screen.getAllByTestId('bill-row').length).toBe(5));
  });

  test('a sponsored list with nothing usable draws no fingerprint', async () => {
    stub = stubFetch({ ...routes(), [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([], { pagination: { count: 0 } }) } });
    await renderWithStore(<MemberScreen {...props()} />);
    await screen.findByText('Senator, Oregon');
    expect(await screen.findByText('No sponsored bills.')).toBeTruthy();
    expect(screen.queryByText('What they work on')).toBeNull();
  });

  test('a member with no state has no comparison links', async () => {
    stub = stubFetch({ ...routes(), [M]: { body: memberEnvelope(memberDetail({ state: undefined, terms: [{ chamber: 'Senate', congress: 119, startYear: 2025 }] } as never)) } });
    await renderWithStore(<MemberScreen {...props()} />);
    await screen.findByText('What they work on');
    expect(screen.queryByText(/compare with/i)).toBeNull();
  });

  test('the Congress select narrows the fingerprint to one Congress', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<MemberScreen {...props({ fp: 119 })} />);
    await screen.findByText('What they work on');
    await waitFor(() => expect(screen.getByRole('combobox', { name: /Congress/ })).toBeTruthy());
    expect(screen.getByRole('combobox', { name: /Congress/ }).props.accessibilityValue?.text ?? '').toMatch(/119th/);
    await fireEvent.press(screen.getByRole('combobox', { name: /Congress/ }));
    await fireEvent.press(screen.getByText('118th Congress'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('fp=118'), expect.anything());
  });

  test('choosing "All congresses" goes back to the whole career', async () => {
    stub = stubFetch(routes());
    // The sheet only draws options from the current value on, so open it at "All congresses" and then move the page to the 119th.
    function Host() {
      const [fp, setFp] = useState(0);
      return (
        <>
          <MemberScreen {...props({ fp })} />
          <Pressable testID="to-119" onPress={() => setFp(119)} />
        </>
      );
    }
    const { navigator } = await renderWithStore(<Host />);
    await screen.findByText('What they work on');
    await fireEvent.press(screen.getByRole('combobox', { name: /Congress/ }));
    await fireEvent.press(screen.getByTestId('to-119'));
    await fireEvent.press(await screen.findByText(/All congresses/));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.not.stringContaining('fp='), expect.anything());
  });
});

describe('MemberScreen after a refresh that failed', () => {
  test.each([
    ['the member', M],
    ['the list', `${M}/sponsored-legislation`],
  ])('keeps the page when %s cannot be read again, says so, and trying again clears it', async (_, path) => {
    stub = stubFetch(routes());
    await renderWithStore(<MemberScreen {...props()} />);
    await waitFor(() => expect(screen.getAllByTestId('bill-row').length).toBeGreaterThan(0));
    stub.set({ [path]: { status: 500, body: { error: 'Upstream is down' } } });
    await scrollAndRefresh(screen, act);
    expect(await screen.findByText('Couldn’t refresh')).toBeTruthy();
    expect(screen.getByText('At a glance')).toBeTruthy();
    expect(screen.getAllByTestId('bill-row').length).toBeGreaterThan(0);
    expect(screen.queryByText('These bills can’t be shown')).toBeNull();
    stub.set(routes());
    await fireEvent.press(screen.getAllByRole('button', { name: 'Try again' })[0]);
    await waitFor(() => expect(screen.queryByText('Couldn’t refresh')).toBeNull());
  });
});
