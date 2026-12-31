import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { useState } from 'react';
import { Dimensions, Linking, Pressable, StyleSheet, type ScaledSize } from 'react-native';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { memberDetail, memberDetailSparse, memberEnvelope, sponsoredEnvelope, sponsoredItem } from '@congress/test-utils/fixtures/members';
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
    await waitFor(() => expect(screen.getByText('Legislative fingerprint')).toBeTruthy());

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

  // 210 bills, half in the tile's policy area: just over the 100 a filtered list starts with.
  test('a fingerprint tile filters the bills; show more and show all', async () => {
    stub = stubFetch({ ...routes(), [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(items(119, 210), { pagination: { count: 210 } }) } });
    jest.useFakeTimers({ advanceTimers: true });
    try {
      await renderWithStore(<MemberScreen {...props({ fp: 119 })} />);
      await screen.findByText('Legislative fingerprint');
      await waitFor(() => expect(screen.getAllByTestId('bill-row').length).toBeGreaterThan(0));
      await fireEvent.press(screen.getByTestId('chart:Treemap'));
      await act(async () => {
        jest.advanceTimersByTime(100);
      });
      // the same words as the web's list note
      expect(await screen.findByText(/^105 bills and resolutions on .+ Congress\.$/)).toBeTruthy();
      expect(screen.getAllByTestId('bill-row')).toHaveLength(100);
      await fireEvent.press(screen.getByText('Show 5 more'));
      expect(screen.getAllByTestId('bill-row')).toHaveLength(105);
      await fireEvent.press(screen.getByTestId('show-all'));
      expect(screen.queryByTestId('show-all')).toBeNull();
      // and the tile that was chosen clears it
      await fireEvent.press(screen.getByTestId('chart:Treemap'));
      await fireEvent.press(screen.getByTestId('chart:Treemap'));
      await tapAll(screen, fireEvent as never);
    } finally {
      jest.useRealTimers();
    }
  });

  test('the Cosponsored tab', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<MemberScreen {...props({ tab: 'cosponsored' })} />);
    await waitFor(() => expect(screen.getAllByTestId('bill-row')).toHaveLength(1));
    expect(screen.getByTestId('tab-cosponsored').props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByTestId('tab-sponsored'));
    expect(navigator.push).toHaveBeenLastCalledWith('/member/W000779', { scroll: false });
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
    expect(screen.queryByText('Legislative fingerprint')).toBeNull();
  });

  test('a member with no state has no comparison links', async () => {
    stub = stubFetch({ ...routes(), [M]: { body: memberEnvelope(memberDetail({ state: undefined, terms: [{ chamber: 'Senate', congress: 119, startYear: 2025 }] } as never)) } });
    await renderWithStore(<MemberScreen {...props()} />);
    await screen.findByText('Legislative fingerprint');
    expect(screen.queryByText(/compare with/i)).toBeNull();
  });

  test('the Congress select narrows the fingerprint to one Congress', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<MemberScreen {...props({ fp: 119 })} />);
    await screen.findByText('Legislative fingerprint');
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
    await screen.findByText('Legislative fingerprint');
    await fireEvent.press(screen.getByRole('combobox', { name: /Congress/ }));
    await fireEvent.press(screen.getByTestId('to-119'));
    await fireEvent.press(await screen.findByText(/All congresses/));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.not.stringContaining('fp='), expect.anything());
  });
});
