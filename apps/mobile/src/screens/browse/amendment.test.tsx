import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { holdDate } from '@congress/test-utils/clock';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { rollCall } from '@congress/test-utils/fixtures/senate';
import { houseVoteMembers } from '@congress/test-utils/fixtures/houseVotes';
import { AmendmentScreen } from './AmendmentScreen';

const initial = Dimensions.get('window');
let stub: FetchStub;
beforeEach(() => holdDate(Date.UTC(2026, 11, 31, 12)));
afterEach(async () => {
  stub?.restore();
  jest.useRealTimers();
  await act(() => Dimensions.set({ window: initial }));
  jest.clearAllMocks();
});

const headers = () => screen.getAllByRole('header').map((h) => h.props.children).filter((c): c is string => typeof c === 'string');
const inOrder = (names: string[]) => expect(headers().filter((h) => names.includes(h))).toEqual(names);
const ALL = ['What it would do', 'The vote', 'Other recorded votes', 'How it got here', 'Cosponsors', 'Amendments to this amendment', 'Text versions', 'At a glance'];

const S = '/api/cg/amendment/119/samdt/2849';
const recorded = (rollNumber: number, chamber = 'Senate', congress = 119) => ({ recordedVotes: [{ chamber, congress, sessionNumber: 1, rollNumber }] });
const rejected = { actionDate: '2025-07-01', actionCode: '97000', text: 'Amendment SA 2849 not agreed to in Senate by Yea-Nay Vote. 45 - 55. Record Vote Number: 369.', ...recorded(369) };
const amendment = (over: object = {}) => ({
  amendment: {
    number: '2849',
    chamber: 'Senate',
    purpose: 'To strike a provision.',
    latestAction: { actionDate: '2025-07-01', text: rejected.text },
    submittedDate: '2025-06-30',
    amendedBill: { congress: 119, type: 'HR', number: '1' },
    actions: { count: 1 },
    ...over,
  },
});
const routes = (over: object = {}, actions: object[] = [rejected], extra: StubRoutes = {}): StubRoutes => ({
  [S]: { body: amendment(over) },
  [`${S}/actions`]: { body: { actions } },
  '/api/vote/senate/119/1/369': { body: rollCall() },
  '/api/vote/senate/119/1/370': { body: rollCall() },
  ...extra,
});
const earlier = { actionDate: '2025-06-30', text: 'Motion to waive the Budget Act rejected by Yea-Nay Vote. 45 - 55. Record Vote Number: 370.', ...recorded(370) };
const full = () =>
  routes({ description: 'Strikes the delay.', cosponsors: { count: 1 }, amendmentsToAmendment: { count: 2 }, textVersions: { count: 2 }, actions: { count: 2 } }, [rejected, earlier], {
    [`${S}/cosponsors`]: { body: { cosponsors: [{ bioguideId: 'C000001', fullName: 'Sen. Co [D-OR]', party: 'D', state: 'OR' }] } },
    [`${S}/amendments`]: { body: { amendments: [{ congress: 119, type: 'SAMDT', number: '2850', purpose: 'A change.', latestAction: { actionDate: '2025-07-01', text: 'Agreed to.' } }, { congress: 119, type: 'SAMDT', number: '2851' }] } },
    [`${S}/text`]: { body: { textVersions: [{ type: 'Submitted', date: '2025-06-30', formats: [{ type: 'PDF', url: 'https://www.congress.gov/a.pdf' }] }, {}] } },
  });
const show = (r = routes(), props = { congress: 119, type: 'samdt', number: '2849' }, config?: { demoKey: boolean }) => {
  stub = stubFetch(r);
  return renderWithStore(<AmendmentScreen {...props} />, { config });
};

describe('AmendmentScreen', () => {
  test('S.Amdt. 2849: the band, the sections in order, the totals and the vote link', async () => {
    const { navigator } = await show();
    expect(await screen.findByRole('header', { name: 'Amendment to H.R. 1' })).toBeTruthy();
    expect(screen.getByText('Senate amendment 2849')).toBeTruthy();
    expect(await screen.findByText(/The Senate rejected it 45 to 55 on July 1, 2025\./)).toBeTruthy();
    await screen.findByLabelText('2 yes, 1 no');
    inOrder(['What it would do', 'The vote', 'How it got here', 'At a glance']);
    await fireEvent.press(screen.getAllByRole('link', { name: 'Senate vote 369' })[0]!);
    await fireEvent.press(screen.getByRole('link', { name: 'The bill’s amendments' }));
    expect(navigator.push.mock.calls.map((c) => c[0])).toEqual(['/vote/senate/119/1/369', '/bill/119/hr/1']);
    expect(screen.queryByText(/motion to table/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Open on congress.gov' }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://www.congress.gov/amendment/119th-congress/senate-amendment/2849');
  });

  test('a description under the purpose, cosponsors, amendments to it, text and another vote', async () => {
    const { navigator } = await show(full());
    expect(await screen.findByText('Strikes the delay.')).toBeTruthy();
    expect(await screen.findByRole('header', { name: 'Other recorded votes' })).toBeTruthy();
    await fireEvent.press(await screen.findByRole('link', { name: 'S.Amdt. 2850' }));
    expect(navigator.push).toHaveBeenCalledWith('/amendment/119/samdt/2850', undefined);
    expect(screen.getByText('A change.')).toBeTruthy();
    expect(screen.getByText('Jul 1, 2025 · Agreed to.')).toBeTruthy();
    expect(await screen.findByRole('link', { name: /^Sen\. Co, Democrat/ })).toBeTruthy();
    await fireEvent.press(await screen.findByRole('button', { name: /PDF/ }));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith('https://www.congress.gov/a.pdf');
    expect(screen.getByText('Text')).toBeTruthy();
    inOrder(ALL);
  });

  test('a tabled one says what was voted on', async () => {
    const tabled = { actionDate: '2025-07-01', text: 'Motion to table amendment SA 2849 agreed to in Senate by Yea-Nay Vote. 60 - 39. Record Vote Number: 369.', ...recorded(369) };
    await show(routes({ latestAction: tabled }, [tabled]));
    expect(await screen.findByText(/The vote was on a motion to table it/)).toBeTruthy();
    expect(screen.queryByText(/rejected it/)).toBeNull();
  });

  test('a withdrawn one with no vote and no purpose leaves those sections out, in the official words', async () => {
    const gone = { actionDate: '2025-07-01', text: 'Amendment SA 2849, under the authority of the order, was withdrawn.' };
    await show(routes({ purpose: undefined, latestAction: gone }, [gone]));
    expect((await screen.findAllByText(/withdrawn/i)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/rejected/)).toBeNull();
    inOrder(['How it got here', 'At a glance']);
    expect(headers()).not.toContain('The vote');
    expect(headers()).not.toContain('What it would do');
  });

  test('an amendment to an amendment, then a treaty amendment', async () => {
    const voice = { actionDate: '2025-07-01', text: 'Amendment SA 2849 agreed to in Senate by Voice Vote.' };
    const view = await show(routes({ amendedAmendment: { congress: 119, type: 'SAMDT', number: '2360' }, latestAction: voice }, [voice]));
    expect(await screen.findByRole('link', { name: 'S.Amdt. 2360' })).toBeTruthy();
    expect(screen.getAllByText(/by voice vote/).length).toBeGreaterThan(0);
    expect(headers()).not.toContain('The vote');
    await act(async () => view.unmount());
    stub.restore();
    await show(routes({ amendedBill: undefined, amendedTreaty: { congress: 119, treatyNumber: 2 }, latestAction: voice }, [voice]));
    expect(await screen.findByRole('header', { name: 'Amendment to Treaty Doc. 119-2' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'All amendments' })).toBeTruthy();
  });

  const H = '/api/cg/amendment/119/hamdt/5';
  const houseAgreed = (roll: number, congress: number) => ({ actionDate: '2025-07-01', text: `On agreeing to the Smith amendment (A001) Agreed to by recorded vote: 220 - 210 (Roll no. ${roll}).`, ...recorded(roll, 'House', congress) });
  const house = (a: object, extra: StubRoutes = {}): StubRoutes => ({
    [H]: { body: { amendment: { number: '5', chamber: 'House', description: 'An amendment to change it.', latestAction: a, actions: { count: 1 }, amendedBill: { congress: 119, type: 'HR', number: '1' } } } },
    [`${H}/actions`]: { body: { actions: [a] } },
    ...extra,
  });
  const hamdt = { congress: 119, type: 'hamdt', number: '5' };
  const members = '/api/cg/house-vote/119/1/12/members';

  test('a House vote has totals; with no key or a failure it is the link alone', async () => {
    const a = houseAgreed(12, 119);
    const view = await show(house(a, { [members]: { body: { houseRollCallVoteMemberVotes: houseVoteMembers() } } }), hamdt);
    await screen.findByLabelText(/yes, .* no/);
    expect(screen.getAllByRole('link', { name: 'House vote 12' }).length).toBeGreaterThan(0);
    await act(async () => view.unmount());
    stub.restore();
    const demo = await show(house(a), hamdt, { demoKey: true });
    await screen.findAllByRole('link', { name: 'House vote 12' });
    expect(screen.queryByLabelText(/yes, .* no/)).toBeNull();
    expect(stub.callsTo(members)).toHaveLength(0);
    await act(async () => demo.unmount());
    stub.restore();
    await show(house(a, { [members]: { status: 500, body: { error: 'x' } } }), hamdt);
    await screen.findAllByRole('link', { name: 'House vote 12' });
    await waitFor(() => expect(screen.queryByText('Loading the roll call…')).toBeNull());
    expect(screen.queryByLabelText(/yes, .* no/)).toBeNull();
    // no congress.gov page for this record would mean no button; this type has one
    expect(screen.getByRole('button', { name: 'Open on congress.gov' })).toBeTruthy();
  });

  test('a type with no congress.gov page has no "Open on" button', async () => {
    const U = '/api/cg/amendment/119/suamdt/12';
    await show({ [U]: { body: amendment({ actions: undefined }) } }, { congress: 119, type: 'suamdt', number: '12' });
    await screen.findByRole('header', { name: 'At a glance' });
    expect(screen.queryByRole('button', { name: 'Open on congress.gov' })).toBeNull();
  });

  test('with no sections, the facts follow the band with one gap', async () => {
    const U = '/api/cg/amendment/119/suamdt/12';
    await show({ [U]: { body: amendment({ purpose: undefined, actions: undefined, latestAction: undefined }) } }, { congress: 119, type: 'suamdt', number: '12' });
    const aside = (await screen.findByRole('header', { name: 'At a glance' })).parent!.parent!.parent!;
    expect(headers()).toEqual(expect.not.arrayContaining(ALL.slice(0, -1)));
    expect(aside.parent!.children).toEqual([aside]);
  });

  test('loading, then a failed history with another try', async () => {
    stub = stubFetch(routes({}, [], { [`${S}/actions`]: { status: 500, body: { error: 'no actions' } } }));
    const releaseRecord = stub.hold(S);
    const releaseActions = stub.hold(`${S}/actions`);
    await renderWithStore(<AmendmentScreen congress={119} type="samdt" number="2849" />);
    expect(screen.getByText('Loading the amendment…')).toBeTruthy();
    releaseRecord();
    expect(await screen.findByText('Loading how it got here')).toBeTruthy();
    releaseActions();
    expect(await screen.findByText('no actions')).toBeTruthy();
    const before = stub.callsTo(`${S}/actions`).length;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(stub.callsTo(`${S}/actions`).length).toBeGreaterThan(before));
  });

  test('failed lists each offer another try', async () => {
    const down = { status: 500, body: { error: 'list down' } };
    await show({ ...full(), [`${S}/cosponsors`]: down, [`${S}/amendments`]: down, [`${S}/text`]: down });
    await waitFor(() => expect(screen.getAllByText('list down')).toHaveLength(3));
    const before = stub.callsTo(`${S}/text`).length;
    await fireEvent.press(screen.getAllByRole('button', { name: 'Try again' }).at(-1)!);
    await waitFor(() => expect(stub.callsTo(`${S}/text`).length).toBeGreaterThan(before));
  });

  test('a failed record offers another try; a missing one says so', async () => {
    const view = await show({ [S]: { status: 500, body: { error: 'down' } } });
    expect(await screen.findByText('down')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    await act(async () => view.unmount());
    stub.restore();
    await show({ [S]: { body: {} } });
    expect(await screen.findByText('Amendment not found.')).toBeTruthy();
  });

  test('sparse lists and a roll call with no votes show no made-up numbers', async () => {
    await show(
      routes({ cosponsors: { count: 1 }, textVersions: { count: 1 } }, [rejected], {
        '/api/vote/senate/119/1/369': { body: { ...rollCall(), members: [] } },
        [`${S}/cosponsors`]: { body: {} },
        [`${S}/text`]: { body: {} },
      }),
    );
    await screen.findByRole('header', { name: 'Text versions' });
    await waitFor(() => expect(stub.callsTo('/api/vote/senate/119/1/369')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByText('Loading the roll call…')).toBeNull());
    expect(screen.queryByLabelText(/yes, .* no/)).toBeNull();
  });

  test.each([320, 390, 820, 1100].flatMap((w) => [1, 1.3, 2].map((f) => [w, f] as const)))('at %i wide and text size %d every section is there', async (width, fontScale) => {
    await act(() => Dimensions.set({ window: { width, height: 900, scale: 2, fontScale } }));
    await show(full());
    await screen.findByRole('button', { name: /PDF/ });
    await screen.findByRole('link', { name: 'S.Amdt. 2850' });
    await screen.findByRole('link', { name: /^Sen\. Co/ });
    inOrder(ALL);
  });
});
