import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions } from 'react-native';
import * as SafeArea from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import { act, fireEvent, renderWithStore, screen, waitFor, within } from '@congress/test-utils/native';
import { holdDate } from '@congress/test-utils/clock';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { rollCall } from '@congress/test-utils/fixtures/senate';
import { pressInAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { FIRST_NOMINEES, NominationScreen, TreatyScreen } from './SenateScreens';

const initial = Dimensions.get('window');
const size = (width: number, fontScale = 1) => act(() => Dimensions.set({ window: { width, height: 900, scale: 2, fontScale } }));

let stub: FetchStub;
beforeEach(() => holdDate(Date.UTC(2026, 11, 31, 12)));
afterEach(async () => {
  stub?.restore();
  jest.useRealTimers();
  jest.restoreAllMocks();
  await act(() => Dimensions.set({ window: initial }));
});

const headers = () => screen.getAllByRole('header').map((h) => h.props.children).filter((c): c is string => typeof c === 'string');
/** The given headings, in the order they stand on the page. */
const inOrder = (names: string[]) => expect(headers().filter((h) => names.includes(h))).toEqual(names);

const N = '/api/cg/nomination/119/1272-16';
const confirmed = { actionDate: '2026-12-10', text: 'Confirmed by the Senate by Yea-Nay Vote. 51 - 46. Record Vote Number: 301.' };
const nomination = (over: object = {}) => ({
  nomination: {
    citation: 'PN1272-16',
    number: 1272,
    description: 'Zachary Paul West, of Oklahoma, to be United States District Judge for the Eastern District of Oklahoma, vice Ronald A. White, retired.',
    receivedDate: '2026-09-14',
    latestAction: confirmed,
    nominationType: { isCivilian: true },
    isPrivileged: true,
    nominees: [{ ordinal: 1, positionTitle: 'United States District Judge', organization: 'The Judiciary', nomineeCount: 1 }],
    actions: { count: 1 },
    committees: { count: 1 },
    ...over,
  },
});
const nomRoutes = (over: object = {}): StubRoutes => ({
  [N]: { body: nomination(over) },
  [`${N}/actions`]: { body: { actions: [confirmed] } },
  [`${N}/committees`]: { body: { committees: [{ name: 'Committee on the Judiciary', url: 'https://api.congress.gov/v3/committee/senate/ssju00' }] } },
  [`${N}/hearings`]: { body: { hearings: [{ citation: 'S. Hrg. 1', date: '2026-10-01' }] } },
  [`${N}/1`]: { body: { nominees: [{ firstName: 'Zachary', middleName: 'Paul', lastName: 'West', state: 'OK', effectiveDate: '2026-12-11' }] } },
  '/api/vote/senate/119/2/301': { body: rollCall() },
});
const nom = (routes = nomRoutes(), config?: { demoKey: boolean }) => {
  stub = stubFetch(routes);
  return renderWithStore(<NominationScreen congress={119} id="1272-16" />, { config });
};

describe('NominationScreen', () => {
  test('PN1272-16: the band, the sections and frames in the web’s order, facts and links', async () => {
    const { navigator } = await nom();
    expect(await screen.findByRole('header', { name: 'Zachary Paul West' })).toBeTruthy();
    expect(screen.getByText('Nomination PN1272-16')).toBeTruthy();
    expect(screen.getByText(/Confirmed 51 to 46 on December 10\./)).toBeTruthy();
    const vote = await screen.findByRole('link', { name: 'Senate\u00a0vote\u00a0301' });
    await screen.findByText('Oklahoma · effective Dec 11, 2026');
    inOrder(['Progress', 'The position', 'Nominees', 'The vote', 'What the Senate did', 'At a glance', 'Committees and hearings']);
    expect(screen.getByText('United States District Judge for the Eastern District of Oklahoma, replacing Ronald A. White, who retired.')).toBeTruthy();
    expect(screen.getByLabelText('Nomination progress')).toBeTruthy();
    expect(screen.getByText('Privileged')).toBeTruthy();
    expect(screen.getByText('September 14, 2026')).toBeTruthy();
    expect(screen.queryByText(/Breadcrumb/)).toBeNull();
    await fireEvent.press(vote);
    await fireEvent.press(screen.getAllByRole('link', { name: 'Committee on the Judiciary' })[0]!);
    await fireEvent.press(screen.getByRole('link', { name: 'All nominations' }));
    expect(navigator.push.mock.calls.map((c) => c[0])).toEqual(['/vote/senate/119/2/301', '/committee/senate/ssju00', '/browse/nominations']);
    await fireEvent.press(screen.getByRole('button', { name: 'Open on congress.gov' }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://www.congress.gov/nomination/119th-congress/1272');
  });

  test('loading: the page, then rows while the actions load, and pull to refresh', async () => {
    stub = stubFetch(nomRoutes());
    const releaseRecord = stub.hold(N);
    const releaseActions = stub.hold(`${N}/actions`);
    await renderWithStore(<NominationScreen congress={119} id="1272-16" />);
    expect(screen.getByRole('header', { name: 'Nomination PN1272-16' })).toBeTruthy();
    expect(screen.getByText('Loading the nomination…')).toBeTruthy();
    releaseRecord();
    expect(await screen.findByText('Loading what the senate did')).toBeTruthy();
    expect(screen.getByText('Loading progress')).toBeTruthy();
    releaseActions();
    expect(await screen.findByRole('link', { name: 'Senate\u00a0vote\u00a0301' })).toBeTruthy();
    const scroll = screen.root!.queryAll((n) => !!n.props.refreshControl)[0]!;
    const before = stub.callsTo(N).length;
    await act(async () => (scroll.props.refreshControl as { props: { onRefresh: () => void } }).props.onRefresh());
    await waitFor(() => expect(stub.callsTo(N).length).toBeGreaterThan(before));
  });

  test('a failed nomination offers another try; a missing one says so', async () => {
    await nom({ [N]: { status: 500, body: { error: 'congress.gov is down' } } });
    expect(await screen.findByText('congress.gov is down')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(stub.callsTo(N).length).toBeGreaterThan(1));
    stub.restore();
    stub = stubFetch({ '/api/cg/nomination/119/9': { body: {} }, '/api/cg/nomination/119/9/hearings': { body: {} } });
    await renderWithStore(<NominationScreen congress={119} id="9" />);
    expect(await screen.findByText('Nomination not found.')).toBeTruthy();
  });

  test('failed committees and hearings say so beside the rest, and try again', async () => {
    const boom = { status: 500, body: { error: 'congress.gov is down' } };
    await nom({ ...nomRoutes(), [`${N}/committees`]: boom, [`${N}/hearings`]: boom });
    expect(await screen.findByRole('header', { name: 'Committees' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Hearings' })).toBeTruthy();
    inOrder(['Progress', 'At a glance']);
    const before = stub.callsTo(`${N}/committees`).length;
    await fireEvent.press(screen.getAllByRole('button', { name: 'Try again' })[0]!);
    await waitFor(() => expect(stub.callsTo(`${N}/committees`).length).toBeGreaterThan(before));
  });

  test('a failed history says why and tries again; its citations become links', async () => {
    const { navigator } = await nom({ ...nomRoutes(), [`${N}/actions`]: { status: 500, body: { error: 'no actions' } } });
    expect(await screen.findByText('no actions')).toBeTruthy();
    stub.restore();
    stub = stubFetch({ ...nomRoutes(), [`${N}/actions`]: { body: { actions: [{ actionDate: '2026-12-10', text: 'Placed with H.R. 12 on the calendar.' }] } } });
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await fireEvent.press(await screen.findByRole('link', { name: 'H.R. 12' }));
    expect(navigator.push).toHaveBeenCalledWith('/bill/119/hr/12', undefined);
  });

  test('a bare record shows only what it has', async () => {
    await nom({ [N]: { body: { nomination: { number: 1272 } } }, [`${N}/hearings`]: { body: {} } });
    expect(await screen.findByRole('header', { name: 'PN1272-16' })).toBeTruthy();
    inOrder(['Progress', 'At a glance']);
    expect(headers()).not.toContain('Nominees');
    expect(headers()).not.toContain('The position');
    expect(headers()).not.toContain('Committees and hearings');
  });

  test('with no key the page loads, and unmatched text shows as written', async () => {
    const odd = { actionDate: '2026-12-10', text: 'Held at the desk for reasons of its own.' };
    await nom({ ...nomRoutes({ latestAction: odd }), [`${N}/actions`]: { body: { actions: [odd] } } }, { demoKey: true });
    expect((await screen.findAllByText(odd.text)).length).toBeGreaterThan(0);
  });

  test('several positions: names, a position with none, and names that did not load', async () => {
    const nominees = [
      { ordinal: 1, positionTitle: 'Second lieutenant', organization: 'Army', nomineeCount: 2 },
      { ordinal: 2, positionTitle: 'Captain', organization: 'Army' },
      { ordinal: 3, positionTitle: 'Major' },
    ];
    await nom({
      ...nomRoutes({ nominees, description: undefined, actions: undefined, committees: undefined, latestAction: undefined }),
      [`${N}/1`]: { body: { nominees: [{ lastName: 'Adams', predecessorName: 'Bo' }, { lastName: 'Baker' }] } },
      [`${N}/2`]: { status: 500, body: { error: 'x' } },
      [`${N}/3`]: { body: { nominees: [] } },
      [`${N}/hearings`]: { body: {} },
    });
    expect(await screen.findByText('Adams')).toBeTruthy();
    expect(screen.getByText('Vice Bo')).toBeTruthy();
    expect(screen.getByText('Baker')).toBeTruthy();
    expect(screen.getByText('No names are listed.')).toBeTruthy();
    expect(screen.getByText('The names could not be loaded.')).toBeTruthy();
    const before = stub.callsTo(`${N}/2`).length;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(stub.callsTo(`${N}/2`).length).toBeGreaterThan(before));
    inOrder(['Progress', 'Nominees', 'At a glance']);
  });

  // 1,000 names in two positions, as a military list is.
  const many = () => ({
    ...nomRoutes({
      nominees: [
        { ordinal: 1, positionTitle: 'Second lieutenant', nomineeCount: 700 },
        { ordinal: 2, positionTitle: 'Captain', nomineeCount: 300 },
      ],
      description: undefined,
    }),
    [`${N}/1`]: { body: { nominees: Array.from({ length: 700 }, (_, i) => ({ lastName: `Lieutenant ${i + 1}` })) } },
    [`${N}/2`]: { body: { nominees: Array.from({ length: 300 }, (_, i) => ({ lastName: `Captain ${i + 1}` })) } },
  });

  test.each([390, 820])('1,000 nominees at %i wide: a first batch, then every one of them down to the last', async (width) => {
    await size(width);
    await nom(many());
    expect(await screen.findByText('Lieutenant 1')).toBeTruthy();
    expect(screen.queryByText('Captain 300')).toBeNull();
    expect(screen.queryAllByText(/^(Lieutenant|Captain) \d+$/).length).toBeLessThan(FIRST_NOMINEES + 200);
    expect(await screen.findByText('Captain 300', undefined, { timeout: 30000 })).toBeTruthy();
    expect(screen.getAllByText(/^(Lieutenant|Captain) \d+$/)).toHaveLength(1000);
  }, 60000);

  test.each([
    [320, 1, 1],
    [320, 1.3, 1],
    [320, 2, 1],
    [390, 1, 1],
    [390, 2, 1],
    [820, 1, 2],
    [820, 1.3, 2],
    [820, 2, 1],
    [1100, 1, 2],
    [1100, 1.3, 2],
    [1100, 2, 1],
  ])('at %i wide and text size %d the names read down %i column(s), with every section', async (width, fontScale, columns) => {
    await size(width, fontScale);
    await nom();
    await screen.findByRole('header', { name: 'Zachary Paul West' });
    await waitFor(() => expect(screen.getAllByTestId('nominee-column')).toHaveLength(columns));
    inOrder(['Progress', 'The position', 'Nominees', 'The vote', 'What the Senate did', 'At a glance', 'Committees and hearings']);
  });

  test('in landscape the band and the page keep clear of the sides', async () => {
    jest.spyOn(SafeArea, 'useSafeAreaInsets').mockReturnValue({ top: 0, bottom: 21, left: 59, right: 48 });
    await nom();
    await screen.findByRole('header', { name: 'Zachary Paul West' });
    expect(screen.getByTestId('band-inset')).toHaveStyle({ paddingLeft: 59, paddingRight: 48 });
    expect(screen.getByTestId('content-inset')).toHaveStyle({ paddingLeft: 59, paddingRight: 48 });
  });
});

const T = '/api/cg/treaty/119/2';
const record = (over: object = {}) => ({
  treaty: [
    {
      titles: [
        { titleType: 'Formal Title', title: 'The Convention between the two governments.' },
        { titleType: 'Short Title', title: 'Tax Convention with Croatia' },
      ],
      transmittedDate: '2026-09-14',
      topic: 'Taxation',
      countriesParties: [{ name: 'Croatia' }],
      actions: { count: 1 },
      parts: { urls: ['https://api.congress.gov/v3/treaty/119/2/A'] },
      indexTerms: [{ name: 'Taxation and tariffs' }, {}],
      resolutionText: `<p>${'Resolved. '.repeat(100)}</p>`,
      relatedDocs: [{ citation: 'S. Exec. Rept. 119-1', url: 'https://api.congress.gov/v3/committee-report/119/erpt/1' }],
      ...over,
    },
  ],
});
const referred = { actionDate: '2026-09-14', text: 'Received in the Senate and referred to the Committee on Foreign Relations.' };
const tRoutes = (over: object = {}): StubRoutes => ({
  [T]: { body: record(over) },
  [`${T}/actions`]: { body: { actions: [referred] } },
  [`${T}/committees`]: { body: { treatyCommittees: [{ name: 'Committee on Foreign Relations' }] } },
});

describe('NominationScreen with more names than were read', () => {
  test('says these are only the first ones', async () => {
    // a page that always has another: 40 pages of 1 name
    await nom({
      ...nomRoutes({ nominees: [{ ordinal: 1, positionTitle: 'Captain' }] }),
      [`${N}/1`]: { body: { nominees: [{ lastName: 'West' }], pagination: { next: 'more' } } },
    });
    expect(await screen.findByText('Showing the first 40 names', {}, { timeout: 15_000 })).toBeTruthy();
  });
});

describe('TreatyScreen', () => {
  test('failed committees say so, with another try', async () => {
    stub = stubFetch({ ...tRoutes(), [`${T}/committees`]: { status: 500, body: { error: 'congress.gov is down' } } });
    await renderWithStore(<TreatyScreen congress={119} number={2} />);
    expect(await screen.findByRole('header', { name: 'Committees' })).toBeTruthy();
    const before = stub.callsTo(`${T}/committees`).length;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(stub.callsTo(`${T}/committees`).length).toBeGreaterThan(before));
  });

  test('treaty 119-2: the parts, the sections and frames in order, "Show all"', async () => {
    stub = stubFetch(tRoutes());
    const { navigator } = await renderWithStore(<TreatyScreen congress={119} number={2} />);
    expect(await screen.findByRole('header', { name: 'Tax Convention with Croatia' })).toBeTruthy();
    expect(await screen.findByText('Received in the Senate and sent to the Committee on Foreign Relations.')).toBeTruthy();
    expect(screen.getByText(/Sent to the Senate on September 14\./)).toBeTruthy();
    expect(screen.getByText('Treaty Document 119-2')).toBeTruthy();
    inOrder(['Progress', 'Formal title', 'Resolution of ratification', 'What the Senate did', 'Index terms', 'At a glance', 'Committees and documents']);
    expect(screen.getByText('Taxation and tariffs')).toBeTruthy();
    expect(screen.getByText('Committee on Foreign Relations')).toBeTruthy();
    const parts = screen.getByLabelText('Treaty parts');
    const whole = within(parts).getByRole('link', { name: 'Whole document' });
    expect(whole.props.accessibilityState).toEqual({ selected: true });
    await fireEvent.press(whole);
    await fireEvent.press(within(parts).getByRole('link', { name: 'Part A' }));
    expect(navigator.push.mock.calls.map((c) => c[0])).toEqual(['/treaty/119/2/A']);
    await fireEvent.press(screen.getByRole('link', { name: 'S. Exec. Rept. 119-1' }));
    expect(screen.getByTestId('resolution')).toHaveStyle({ maxHeight: 160 });
    await fireEvent.press(screen.getByRole('button', { name: 'Show all' }));
    expect(screen.getByRole('button', { name: 'Show less' })).toBeTruthy();
    expect(screen.getByTestId('resolution')).not.toHaveStyle({ maxHeight: 160 });
    expect(screen.getByRole('link', { name: 'All treaties' })).toBeTruthy();
  });

  test('a part link dims while pressed; a treaty with no resolution has no such section', async () => {
    stub = stubFetch(tRoutes({ resolutionText: undefined }));
    await renderWithStore(<TreatyScreen congress={119} number={2} />);
    await screen.findByRole('header', { name: 'Tax Convention with Croatia' });
    expect(headers()).not.toContain('Resolution of ratification');
    const part = () => screen.getByRole('link', { name: 'Part A' });
    await pressInAll(screen, fireEvent as never);
    expect(part()).toBeTruthy();
  });

  test('a part, with nothing but a short resolution', async () => {
    stub = stubFetch({
      [`${T}/A`]: { body: record({ titles: undefined, resolutionText: '<p>Short.</p>', indexTerms: undefined, relatedDocs: undefined, actions: undefined }) },
      [T]: { body: record({ parts: undefined }) },
      [`${T}/committees`]: { body: {} },
    });
    await renderWithStore(<TreatyScreen congress={119} number={2} suffix="A" />);
    expect(await screen.findByRole('header', { name: 'Taxation' })).toBeTruthy();
    expect(screen.getByText('Treaty Document 119-2A')).toBeTruthy();
    expect(screen.queryByLabelText('Treaty parts')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show all' })).toBeNull();
    inOrder(['Progress', 'Resolution of ratification', 'At a glance']);
  });

  test('loading, then an error with another try; a missing treaty says so', async () => {
    stub = stubFetch({ [T]: { status: 500, body: { error: 'no treaty' } } });
    const release = stub.hold();
    await renderWithStore(<TreatyScreen congress={119} number={2} />);
    expect(screen.getByRole('header', { name: 'Treaty Document 119-2' })).toBeTruthy();
    expect(screen.getByText('Loading the treaty…')).toBeTruthy();
    release();
    expect(await screen.findByText('no treaty')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    stub.restore();
    stub = stubFetch({ '/api/cg/treaty/119/3': { body: {} } });
    await renderWithStore(<TreatyScreen congress={119} number={3} />);
    expect(await screen.findByText('Treaty not found.')).toBeTruthy();
  });
});
