import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { useState } from 'react';
import { Dimensions, Pressable, type ScaledSize } from 'react-native';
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
const wide = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);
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
  test('loading, then the member, fingerprint and sponsored bills; every control', async () => {
    stub = stubFetch(routes());
    const release = stub.hold();
    const { navigator } = await renderWithStore(<MemberScreen {...props()} />);
    expect(screen.getByText('Loading member…')).toBeTruthy();
    release();
    expect(await screen.findByText('Ron Wyden')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Legislative fingerprint')).toBeTruthy());
    await waitFor(() => expect(screen.getAllByTestId('bill-row').length).toBeGreaterThan(0));
    await pressInAll(screen, fireEvent as never);
    await scrollAndRefresh(screen, act);
    await tapAll(screen, fireEvent as never);
    expect(navigator.push).toHaveBeenCalled();
  });

  test('bill rows give the status sentence, not the stage or the official text', async () => {
    const law = sponsoredItem({ congress: 119, number: '1', latestAction: { actionDate: '2025-01-01', text: 'Became Public Law No: 119-1.' } });
    stub = stubFetch({ ...routes(), [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([law], { pagination: { count: 1 } }) } });
    await renderWithStore(<MemberScreen {...props()} />);
    const rows = await screen.findAllByTestId('bill-row');
    expect(rows[0].props.accessibilityLabel).toMatch(/^.+: .+\. It became law\. /);
    expect(screen.queryByText(/Became Public Law/)).toBeNull();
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
      await fireEvent.press(await screen.findByText('Show 5 more'));
      await fireEvent.press(screen.getByTestId('chart:Treemap'));
      await tapAll(screen, fireEvent as never);
    } finally {
      jest.useRealTimers();
    }
  });

  test('cosponsored tab, tablet', async () => {
    wide();
    stub = stubFetch(routes());
    await renderWithStore(<MemberScreen {...props({ tab: 'cosponsored', offset: 50 })} />);
    await screen.findByText('Ron Wyden');
    await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull());
    await tapAll(screen, fireEvent as never);
  });

  test('a sparse former House member without a portrait or sponsored bills', async () => {
    stub = stubFetch({ '/api/cg/member/X000001': { body: memberEnvelope(memberDetailSparse()) }, '/api/cg/member/X000001/sponsored-legislation': { body: sponsoredEnvelope([]) } });
    await renderWithStore(<MemberScreen {...props({ id: 'X000001' })} />);
    expect(await screen.findByText('Jane Doe')).toBeTruthy();
    expect(await screen.findByText('No legislation.')).toBeTruthy();
  });

  test('a House member with a district, address, phone and website; sponsored list failing', async () => {
    stub = stubFetch({
      [M]: {
        body: memberEnvelope(
          memberDetail({
            officialWebsiteUrl: 'https://wyden.senate.gov',
            addressInformation: { officeAddress: '221 Dirksen', phoneNumber: '(202) 224-5244' },
            terms: [{ chamber: 'House of Representatives', startYear: 2001, endYear: 2003, district: 0, congress: 107 }, { chamber: 'House of Representatives', startYear: 2003, district: 3, congress: 108 }],
            sponsoredLegislation: { count: 0 },
          } as never),
        ),
      },
      [`${M}/sponsored-legislation`]: { status: 500, body: { error: 'x' } },
    });
    await renderWithStore(<MemberScreen {...props()} />);
    expect(await screen.findByText(/Official website/)).toBeTruthy();
    expect(screen.getByText(/224-5244/)).toBeTruthy();
    await tapAll(screen, fireEvent as never);
  });

  test('the fingerprint reports a failed sponsored list', async () => {
    stub = stubFetch({ ...routes(), [`${M}/sponsored-legislation`]: { status: 500, body: { error: 'x' } } });
    await renderWithStore(<MemberScreen {...props()} />);
    await screen.findByText('Ron Wyden');
    await waitFor(() => expect(screen.queryByText(/Loading sponsored/)).toBeNull());
  });

  test('the demo key replaces the fingerprint', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<MemberScreen {...props()} />, { config: { demoKey: true } });
    await screen.findByText('Ron Wyden');
    expect(screen.getAllByTestId('key-required').length).toBeGreaterThan(0);
  });

  test('a member that cannot be loaded', async () => {
    stub = stubFetch({ [M]: { status: 404, body: { error: 'nope' } } });
    await renderWithStore(<MemberScreen {...props()} />);
    await waitFor(() => expect(screen.queryByText('Loading member…')).toBeNull());
    expect(screen.queryByText('Ron Wyden')).toBeNull();
  });
});

describe('MemberScreen details', () => {
  test('a former at-large House member: seats merge into a Congress range, a seat with no Congress has none', async () => {
    stub = stubFetch({
      '/api/cg/member/F000001': {
        body: memberEnvelope(
          memberDetail({
            bioguideId: 'F000001',
            directOrderName: 'Fay Former',
            currentMember: false,
            terms: [
              { chamber: 'Senate', startYear: 1999, endYear: 2001, memberType: 'Senator' },
              { chamber: 'House of Representatives', congress: 107, startYear: 2001, endYear: 2003, district: 0 },
              { chamber: 'House of Representatives', congress: 108, startYear: 2003, endYear: 2005, district: 0 },
            ],
          } as never),
        ),
      },
      '/api/cg/member/F000001/sponsored-legislation': { body: sponsoredEnvelope([]) },
    });
    await renderWithStore(<MemberScreen {...props({ id: 'F000001' })} />);
    expect(await screen.findByText('Fay Former')).toBeTruthy();
    expect(screen.getByText('At-large')).toBeTruthy();
    expect(screen.getByText(/Served in the House since/)).toBeTruthy();
    expect(screen.getByText('107th–108th Congress')).toBeTruthy();
    // the Senate seat has no Congress number to show
    expect(screen.getAllByText(/ Congress$/).length).toBe(1);
  });

  test('a current member of a single Congress says "In the House since" and shows one Congress', async () => {
    stub = stubFetch({
      '/api/cg/member/N000001': {
        body: memberEnvelope(
          memberDetail({ bioguideId: 'N000001', directOrderName: 'Newt New', currentMember: true, terms: [{ chamber: 'House of Representatives', congress: 119, startYear: 2025, district: 4 }] } as never),
        ),
      },
      '/api/cg/member/N000001/sponsored-legislation': { body: sponsoredEnvelope([]) },
    });
    await renderWithStore(<MemberScreen {...props({ id: 'N000001' })} />);
    expect(await screen.findByText('Newt New')).toBeTruthy();
    expect(screen.getByText('District 4')).toBeTruthy();
    expect(screen.getByText(/^In the House since/)).toBeTruthy();
    expect(screen.getByText('119th Congress')).toBeTruthy();
  });

  test('the sponsored list says it is loading, with a size-specific message for the fingerprint', async () => {
    stub = stubFetch({ ...routes(), [M]: { body: memberEnvelope(memberDetail({ sponsoredLegislation: { count: 40, url: '' } })) }, [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(items(119, 5), { pagination: { count: 5 } }) } });
    const release = stub.hold(`${M}/sponsored-legislation`);
    await renderWithStore(<MemberScreen {...props()} />);
    expect(await screen.findByText('Loading sponsored bills…')).toBeTruthy();
    expect(screen.getAllByText('Loading…').length).toBeGreaterThan(0);
    release();
    await waitFor(() => expect(screen.getAllByTestId('bill-row').length).toBe(5));
  });

  test('a sponsored list with nothing usable draws no fingerprint', async () => {
    stub = stubFetch({ ...routes(), [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([], { pagination: { count: 0 } }) } });
    await renderWithStore(<MemberScreen {...props()} />);
    await screen.findByText('Ron Wyden');
    expect(await screen.findByText('No legislation.')).toBeTruthy();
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
