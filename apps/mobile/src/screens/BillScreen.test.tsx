import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, ScrollView, StyleSheet, type ScaledSize } from 'react-native';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { holdDate } from '@congress/test-utils/clock';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { actionsEnvelope, billAction, billActionFull, billDetail, billDetailSparse, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { houseVoteEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { hr1Actions } from '@congress/test-utils/fixtures/billRecords';
import { rollCall } from '@congress/test-utils/fixtures/senate';
import { useMemo, useState, type ComponentProps } from 'react';
import { NavigatorProvider, useNavigator } from '@congress/core/nav';
import { parseBillRoute } from '@congress/core/routeParams';
import { BillScreen as Screen_ } from './BillScreen';
import * as kit from './kit';
import * as WebBrowser from 'expo-web-browser';

// The tab is in the address: this puts what the screen pushes back into its props.
function BillScreen(props: ComponentProps<typeof Screen_>) {
  const [tab, setTab] = useState(props.tab);
  const outer = useNavigator();
  const nav = useMemo(
    () => ({
      ...outer,
      push: (href: string, opts?: { scroll?: boolean }) => {
        outer.push(href, opts);
        const [path, query] = href.split('?');
        if (path.startsWith('/bill/')) setTab(parseBillRoute({ congress: '1', type: 'hr', number: '1' }, Object.fromEntries(new URLSearchParams(query)))?.tab);
      },
    }),
    [outer],
  );
  return (
    <NavigatorProvider navigator={nav}>
      <Screen_ {...props} tab={tab} />
    </NavigatorProvider>
  );
}

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

let stub: FetchStub;
// The fixtures are the 119th Congress's: today is held there.
beforeEach(() => holdDate());
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const P = '/api/cg/bill/119/hr/1';
const at = (width: number) => jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 900, scale: 2, fontScale: 1 } as ScaledSize);
const props = { congress: 119, type: 'hr' as const, number: 1 };
// Lets the screen's scroll timer and the store's replies run.
const wait = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)));

const many = Array.from({ length: 30 }, (_, i) => billAction({ actionDate: `2025-02-${String(i + 1).padStart(2, '0')}`, text: `Action ${i} H.R. 5`, committees: i === 0 ? [{ name: 'Judiciary', url: 'https://api.congress.gov/v3/committee/house/hsju00?format=json' }, { name: 'Plain' } as never] : undefined }));
const actions = [
  billActionFull(),
  billActionFull({ actionDate: '2025-07-05', text: 'Senate vote', recordedVotes: [{ chamber: 'Senate', congress: 119, rollNumber: 5, sessionNumber: 1, url: 'https://senate.gov/x' }] }),
  billActionFull({ actionDate: '2025-07-06', text: 'Old House vote', recordedVotes: [{ chamber: 'House', congress: 119, rollNumber: 9, sessionNumber: 1, url: 'https://clerk.house.gov/evs/2025/roll009.xml' }] }),
  billAction({ actionDate: '2025-07-10', text: 'Became Public Law No: 119-21.', type: 'BecameLaw', actionCode: '36000' }),
  ...many,
];
const cosponsors = [
  { bioguideId: 'A1', fullName: 'Rep. A [D-CA-1]', party: 'D', state: 'CA', district: 1, sponsorshipDate: '2025-01-10', isOriginalCosponsor: true },
  { bioguideId: 'B1', fullName: 'Rep. B [R-TX-2]', party: 'R', state: 'TX', sponsorshipDate: '2025-01-11', isOriginalCosponsor: false },
  { bioguideId: 'C1', fullName: 'Sen. C [I-VT]', party: 'I', state: 'VT', sponsorshipDate: '2025-02-11' },
  { bioguideId: 'D1', fullName: 'Rep. D [D-NY-3]', party: 'D', state: 'NY', sponsorshipDate: '2025-01-12', sponsorshipWithdrawnDate: '2025-03-01' },
];
const routes = () => ({
  [P]: { delay: 20, body: billEnvelope(billDetail({ relatedBills: { count: 2, url: '' } })) },
  [`${P}/actions`]: { body: actionsEnvelope(actions, { pagination: { count: actions.length } }) },
  [`${P}/cosponsors`]: { body: { cosponsors, pagination: { count: 4 } } },
  [`${P}/amendments`]: {
    body: {
      amendments: [
        { congress: 119, type: 'HAMDT', number: '1', purpose: 'Adds a thing', latestAction: { actionDate: '2025-03-01', text: 'Amendment agreed to by voice vote.' } },
        { congress: 119, type: 'SAMDT', number: '2', description: 'desc', latestAction: { actionDate: '2025-03-02', text: 'Amendment rejected.' } },
        { congress: 119, type: 'SAMDT', number: '3' },
      ],
      pagination: { count: 3 },
    },
  },
  [`${P}/committees`]: { body: { committees: [{ chamber: 'House', name: 'Ways and Means', url: 'https://api.congress.gov/v3/committee/house/hswm00?format=json' }] } },
  [`${P}/relatedbills`]: {
    body: {
      relatedBills: [
        { congress: 119, type: 'S', number: 3, relationshipDetails: [{ type: 'Identical bill', identifiedBy: 'CRS' }], title: 't', latestAction: { actionDate: '2025-02-02', text: 'Introduced' } },
        { congress: 118, type: 'HR', number: 4, relationshipDetails: [], lastestAction: { actionDate: '2025-02-02', text: 'x' } },
      ],
    },
  },
  [`${P}/summaries`]: { body: { summaries: [{ updateDate: '2025-03-01', actionDate: '2025-03-01', actionDesc: 'Passed', text: '<p>Latest</p>' }, { updateDate: '2025-01-01', actionDate: '2025-01-01', text: '<p>Older</p>' }] } },
  [`${P}/text`]: { body: { textVersions: [{ type: 'Enrolled', date: '2025-07-01', formats: [{ type: 'PDF', url: 'https://www.congress.gov/x.pdf' }, { type: 'Bad', url: 'javascript:alert(1)' }] }, {}] } },
  '/api/cg/house-vote/119/1/190': { body: houseVoteEnvelope() },
  '/api/cg/house-vote/119/1/9': { status: 500, body: { error: 'x' } },
  '/api/vote/senate/119/1/5': { body: rollCall({ roll: 5, session: 1 }) },
});

type Spoken = { accessibilityRole?: string; role?: string; accessibilityLabel?: string; accessibilityElementsHidden?: boolean; accessibilityState?: Record<string, unknown>; accessibilityValue?: { text?: string }; editable?: boolean; testID?: string };
// What a screen reader meets, in reading order: each element with a role, as
// "role name (states)". `within` is the testID to read under.
function spoken(within?: string) {
  const out: string[] = [];
  const words = (n: unknown): string => {
    if (typeof n === 'string') return n;
    const node = n as { children?: unknown[] } | null;
    return (node?.children ?? []).map(words).join(' ');
  };
  const walk = (n: unknown, on: boolean) => {
    if (!n || typeof n === 'string') return;
    if (Array.isArray(n)) return n.forEach((c) => walk(c, on));
    const { type, props, children } = n as { type: string; props: Spoken; children?: unknown[] };
    const inside = on || props.testID === within;
    const role = props.accessibilityRole ?? props.role ?? (type === 'TextInput' ? 'textbox' : undefined);
    if (inside && role && !props.accessibilityElementsHidden) {
      // a group is named by its label alone, not by everything in it
      const name = (props.accessibilityLabel ?? (['list', 'radiogroup', 'tablist'].includes(role) ? '' : words(n))).replace(/\s+/g, ' ').trim();
      const state = props.accessibilityState ?? {};
      const states = ['checked', 'selected', 'expanded', 'disabled'].filter((k) => state[k] !== undefined && !(k === 'disabled' && !state[k])).map((k) => `${k}=${state[k]}`);
      if (props.editable === false && !state.disabled) states.push('disabled=true');
      if (props.accessibilityValue?.text) states.push(`value=${props.accessibilityValue.text}`);
      out.push([role, name, states.length ? `(${states.join(', ')})` : ''].filter(Boolean).join(' '));
    }
    walk(children ?? [], inside);
  };
  walk(screen.toJSON(), !within);
  return out;
}

describe('BillScreen', () => {
  test('the band gives the number, title and status sentence; the sections and frames are headings', async () => {
    at(390);
    stub = stubFetch(routes());
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText(/^It became law on .*\.$/)).toBeTruthy();
    for (const name of ['One Big Beautiful Bill Act', 'What it would do', 'The vote', 'How it got here', 'At a glance', 'Related records']) expect(await screen.findByRole('header', { name })).toBeTruthy();
    // the web's breadcrumbs, pill and header block are gone
    expect(screen.queryByTestId('sponsor')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Bills' })).toBeNull();
  });

  test('a House vote before the 115th offers only the Clerk’s official roll call', async () => {
    at(390);
    const old = billActionFull({ recordedVotes: [{ chamber: 'House', congress: 114, sessionNumber: 2, rollNumber: 564, url: 'https://clerk.house.gov/evs/2016/roll564.xml' }] });
    stub = stubFetch({ ...routes(), [`${P}/actions`]: { body: actionsEnvelope([old]) } });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText('Open the official roll call')).toBeTruthy();
    expect(screen.queryByText('See how each member voted')).toBeNull();
  });

  test.each([320, 390, 820, 1180])('at %i points every section, fact and control is there and works', async (width) => {
    at(width);
    stub = stubFetch(routes());
    const release = stub.hold();
    const { navigator } = await renderWithStore(<BillScreen {...props} />);
    expect(screen.getByText('Loading H.R. 1')).toBeTruthy();
    release();
    expect(await screen.findByRole('header', { name: 'How it got here' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Loading amendments…')).toBeNull());
    await waitFor(() => expect(screen.getByTestId('sponsor-link')).toBeTruthy());
    expect(await screen.findByText('From the Congressional Research Service summary.')).toBeTruthy();

    // the chosen vote is the latest final one, in full
    await fireEvent.press(await screen.findByText('See how each member voted'));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringMatching(/^\/(vote|house-vote)\//), undefined);

    await fireEvent.press(screen.getByTestId('sponsor-link'));
    expect(navigator.push).toHaveBeenLastCalledWith('/member/A000375', undefined);
    await fireEvent.press(screen.getByTestId('chart:ProgressChart'));
    await pressInAll(screen, fireEvent as never);
    await scrollAndRefresh(screen, act);
    for (const tab of ['Cosponsors', 'Amendments', 'Summaries', 'Text', 'Related']) {
      await fireEvent.press(screen.getByRole('tab', { name: new RegExp(`^${tab}`) }));
      await waitFor(() => expect(screen.queryByText(/^Loading/)).toBeNull(), { timeout: 3000 });
      if (tab === 'Summaries') await fireEvent.press(await screen.findByRole('button', { name: /, Show$/ }));
      if (tab === 'Text') await fireEvent.press(await screen.findByText(/PDF/));
      await tapAll(screen, fireEvent as never, { skip: /refresh/i });
    }
    expect(navigator.push).toHaveBeenCalled();
    // Presses every control on the screen: about 5 s alone, far more on a busy machine.
  }, 120_000);

  test('while the actions first load there is no pull spinner over the title', async () => {
    stub = stubFetch(routes());
    const release = stub.hold(`${P}/actions`);
    await renderWithStore(<BillScreen {...props} />);
    const spinning = () => screen.container.queryAll((i) => !!(i.props.refreshControl as { props?: { refreshing?: boolean } } | undefined)?.props?.refreshing).length;
    expect(await screen.findByTestId('sponsor-link')).toBeTruthy();
    expect(spinning()).toBe(0);
    release();
    expect(await screen.findByRole('header', { name: 'How it got here' })).toBeTruthy();
  });

  test('a change of width keeps the chosen tab and goes back to the block on screen', async () => {
    const native = require('@react-native/jest-preset/jest/MockNativeMethods').default as { measureLayout: jest.Mock<(inner: unknown, cb: (x: number, y: number, w: number, h: number) => void) => void> };
    native.measureLayout.mockImplementation((_inner, cb) => cb(0, 120, 0, 100));
    const proto = ScrollView.prototype as unknown as Record<string, jest.Mock>;
    proto.getInnerViewRef.mockReturnValue({});
    const window = Dimensions.get('window');
    const sized = (width: number) => act(() => Dimensions.set({ window: { width, height: 900, scale: 2, fontScale: 1 } }));
    await sized(390);
    stub = stubFetch(routes());
    await renderWithStore(<BillScreen {...props} />);
    await fireEvent.press(await screen.findByRole('tab', { name: /^Summaries/ }));
    await wait(100);
    await fireEvent.scroll(screen.getByTestId('bill-screen'), { nativeEvent: { contentOffset: { x: 0, y: 200 }, layoutMeasurement: { width: 390, height: 800 } } });
    for (const width of [820, 1180]) {
      proto.scrollTo.mockClear();
      await sized(width);
      await wait(200);
      expect(proto.scrollTo).toHaveBeenLastCalledWith({ y: 200, animated: false });
      expect(screen.getByRole('tab', { name: /^Summaries/ }).props.accessibilityState.selected).toBe(true);
    }
    await act(() => Dimensions.set({ window }));
  });

  test('the screen reads in order: headings and controls, each with its role, name and state', async () => {
    at(390);
    const two = [billAction({ actionDate: '2025-05-20', text: 'Introduced in House', actionCode: 'Intro-H' }), billAction({ actionDate: '2025-07-03', text: 'On passage Passed by the Yeas and Nays: 218 - 214 (Roll no. 190).', type: 'Floor', recordedVotes: [{ chamber: 'House', congress: 119, sessionNumber: 1, rollNumber: 190, date: '2025-07-03T00:00:00Z', url: 'https://clerk.house.gov/evs/2025/roll190.xml' }] })];
    stub = stubFetch({ ...routes(), [`${P}/actions`]: { body: actionsEnvelope(two) } });
    await renderWithStore(<BillScreen {...props} />);
    await screen.findByRole('header', { name: 'How it got here' });
    await screen.findByText('From the Congressional Research Service summary.');
    await waitFor(() => expect(screen.queryByText(/^Loading/)).toBeNull(), { timeout: 3000 });
    expect(spoken('bill-screen')).toEqual([
      'header One Big Beautiful Bill Act',
      'header What it would do',
      'link Read more under Summaries',
      'header The vote',
      'link See how each member voted',
      'header How it got here',
      'list Progress of H.R. 1',
      'listitem Introduced, done, May 20, 2025',
      'listitem Committee, done, Date not recorded',
      'listitem Passed House, done, Jul 3, 2025',
      // The law number alone doesn't count: these two actions don't bear it out.
      'listitem Passed Senate, Not yet',
      'listitem To President, Not yet',
      'listitem Became law, Not yet',
      'list',
      'listitem Jul 3, 2025 The House passed it. It now goes to the Senate. On passage Passed by the Yeas and Nays: 218 - 214 ( Roll no. 190 ). House',
      'link Roll no. 190',
      'listitem May 20, 2025 It was introduced. Introduced in House House',
      'header Progress and amendments',
      'button Hide chart (expanded=true)',
      'header At a glance',
      'link Jodey C. Arrington',
      'link Ways and Means',
      'link 4 cosponsors',
      'link 2 bills related to this one',
      'link 2 versions of the text',
      'header Related records',
      'header Committees',
      'link House · Ways and Means',
      'header Committee reports',
      'link H. Rept. 119-106',
      'header Related bills',
      'link S. 3 · Identical bill',
      'link H.R. 4 (118th)',
      'header CBO cost estimates',
      'link Estimate for H.R. 1 · May 1, 2025',
      'header More about this bill',
      'tablist H.R. 1 sections',
      'tab Cosponsors, 4 (selected=true)',
      'tab Amendments, 2 (selected=false)',
      'tab Summaries, 1 (selected=false)',
      'tab Text, 2 (selected=false)',
      'tab Related bills, 2 (selected=false)',
      'header Cosponsor support',
      'header Support by party',
      'header Support over time',
      'radiogroup Show cosponsors',
      'radio All (checked=true)',
      'radio Democrats (checked=false)',
      'radio Republicans (checked=false)',
      'radio Independents (checked=false)',
      'radio Withdrawn 1 (checked=false)',
      'header 3 active cosponsors',
      'link Rep. A, Democrat, California, district 1, original cosponsor, joined Jan 10, 2025',
      'link Rep. B, Republican, Texas, joined Jan 11, 2025',
      'link Sen. C, Independent, Vermont, joined Feb 11, 2025',
      'button Open on congress.gov',
      'button Refresh',
    ]);
  });

  test('every action: the first 25, then all of them, with their committees', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<BillScreen {...props} />);
    const all = await screen.findByRole('button', { name: /^All \d+ actions|All actions/ });
    expect(screen.queryByText(/Action 0 /)).toBeNull();
    expect(all.props.accessibilityState.expanded).toBe(false);
    await fireEvent.press(all);
    expect(screen.getByTestId('all-actions').props.accessibilityState.expanded).toBe(true);
    expect(screen.getByText(/Action 0 /)).toBeTruthy();
    await fireEvent.press(screen.getByText('Judiciary'));
    expect(navigator.push).toHaveBeenLastCalledWith('/committee/house/hsju00', undefined);
    await fireEvent.press(screen.getByText(/, Plain/));
    // Closing it goes back to where the list starts; opening it did not move the screen.
    const native = require('@react-native/jest-preset/jest/MockNativeMethods').default as { measureLayout: jest.Mock<(inner: unknown, cb: (x: number, y: number) => void) => void> };
    native.measureLayout.mockImplementation((_inner, cb) => cb(0, 640));
    const proto = ScrollView.prototype as unknown as Record<string, jest.Mock>;
    proto.getInnerViewRef.mockReturnValue({});
    proto.scrollTo.mockClear();
    await fireEvent.press(screen.getByTestId('all-actions'));
    expect(screen.queryByText(/Action 0 /)).toBeNull();
    expect(proto.scrollTo).toHaveBeenCalledWith({ y: 632, animated: false });
  });

  test('the other votes load their totals only when opened; the chart jumps to one', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillScreen {...props} />);
    const more = await screen.findByTestId('other-votes');
    await wait(2000);
    const calls = () => ['/api/cg/house-vote/119/1/190', '/api/cg/house-vote/119/1/9', '/api/vote/senate/119/1/5'].reduce((n, p) => n + stub.callsTo(p).length, 0);
    expect(calls()).toBe(1);
    expect(more.props.accessibilityState.expanded).toBe(false);
    await fireEvent.press(more);
    expect(screen.getByTestId('other-votes').props.accessibilityState.expanded).toBe(true);
    await waitFor(() => expect(calls()).toBe(3));
    await fireEvent.press(await screen.findByTestId('chart:VoteChart'));
    await wait(100);
    // one link for the chosen vote, one a row
    expect(screen.getAllByTestId('vote-link')).toHaveLength(3);
    await fireEvent.press(screen.getByTestId('other-votes'));
    expect(screen.getAllByTestId('vote-link')).toHaveLength(1);
  });

  test('?tab=votes opens the other votes and scrolls there once loaded; ?tab=actions scrolls to the actions', async () => {
    const to = jest.fn();
    jest.spyOn(kit, 'useScrollTo').mockReturnValue(to);
    stub = stubFetch(routes());
    const release = stub.hold();
    await renderWithStore(<BillScreen {...props} tab="votes" />);
    await wait(100);
    expect(to).not.toHaveBeenCalled();
    release();
    expect(await screen.findByText('Hide the other votes')).toBeTruthy();
    await wait(1000);
    expect(to).toHaveBeenCalledTimes(1);
    expect(to).toHaveBeenLastCalledWith(expect.anything(), false);
    await screen.unmount();
    to.mockClear();
    await renderWithStore(<BillScreen {...props} tab="actions" />);
    await screen.findByRole('header', { name: 'How it got here' });
    await wait(1000);
    expect(to).toHaveBeenCalledTimes(1);
  });

  test('?tab=votes: the other votes stay open whatever tab is chosen', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillScreen {...props} tab="votes" />);
    expect(await screen.findByText('Hide the other votes')).toBeTruthy();
    await wait(500);
    await fireEvent.press(screen.getByRole('tab', { name: /Amendments/ }));
    await wait(100);
    expect(screen.getAllByTestId('vote-link')).toHaveLength(3);
  });

  test('a count in "At a glance" and "Read more" open their tab', async () => {
    stub = stubFetch({ ...routes(), [`${P}/summaries`]: { body: { summaries: [{ updateDate: '2025-03-01', actionDate: '2025-03-01', text: `<p>${'A long summary sentence. '.repeat(60)}</p>` }] } } });
    await renderWithStore(<BillScreen {...props} />);
    await fireEvent.press(await screen.findByText('Read more under Summaries'));
    await wait(100);
    expect(screen.getByRole('tab', { name: /^Summaries/ }).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByText('2 bills'));
    await wait(100);
    expect(screen.getByRole('tab', { name: /^Related/ }).props.accessibilityState.selected).toBe(true);
  });

  test('cosponsors of one party: an empty group; one amendment of two', async () => {
    stub = stubFetch({
      ...routes(),
      [`${P}/cosponsors`]: { body: { cosponsors: [{ bioguideId: 'A1', fullName: 'Rep. A [D-CA-1]', party: 'D', state: 'CA', sponsorshipDate: '2025-01-10' }], pagination: { count: 1 } } },
      [`${P}/amendments`]: { body: { amendments: [{ congress: 119, type: 'HAMDT', number: '1' }], pagination: { count: 1 } } },
    });
    await renderWithStore(<BillScreen {...props} />);
    await screen.findAllByText(/active cosponsor/);
    for (const f of ['Democrats', 'All', 'Republicans']) await fireEvent.press(screen.getByRole('radio', { name: f }));
    expect(await screen.findByText('No cosponsors in this group.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: /Amendments/ }));
    expect(await screen.findByText(/Amdt\. 1/)).toBeTruthy();
    expect(screen.getByText('Showing the first 1 of 2.')).toBeTruthy();
  });

  test('a chosen vote that failed to load says so and keeps its link', async () => {
    stub = stubFetch({ ...routes(), [`${P}/actions`]: { body: actionsEnvelope([actions[1]]) }, '/api/vote/senate/119/1/5': { status: 500, body: { error: 'x' } } });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText('The roll call could not be loaded.')).toBeTruthy();
    expect(screen.getByTestId('vote-link')).toBeTruthy();
    await fireEvent.press(screen.getByText('Open the official roll call'));
    expect(screen.queryByTestId('other-votes')).toBeNull();
  });

  test('passed without a recorded vote, it says so; with no summary there is no "What it would do" and a single action draws one row', async () => {
    stub = stubFetch({
      ...routes(),
      [P]: { body: billEnvelope(billDetailSparse({ congress: 119, type: 'HR', number: '1', title: undefined } as never)) },
      [`${P}/actions`]: { body: actionsEnvelope([billAction({ actionDate: '2025-02-01', text: 'On passage Passed without objection.', type: 'Floor', actionCode: '8000' })]) },
      [`${P}/committees`]: { body: { committees: [] } },
      [`${P}/summaries`]: { body: { summaries: [] } },
    });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText('The House passed it without a recorded vote, so there is no list of how members voted.')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'What it would do' })).toBeNull();
    expect(screen.queryByTestId('sponsor-link')).toBeNull();
    expect(screen.queryByTestId('all-actions')).toBeNull();
  });

  test('no vote and nothing recorded: no "The vote" section and no empty frame', async () => {
    stub = stubFetch({
      '/api/cg/bill/119/s/2': { body: billEnvelope(billDetailSparse()) },
      '/api/cg/bill/119/s/2/actions': { body: actionsEnvelope([]) },
      '/api/cg/bill/119/s/2/committees': { body: { committees: [] } },
      '/api/cg/bill/119/s/2/summaries': { body: { summaries: [] } },
      '/api/cg/bill/119/s/2/text': { body: { textVersions: [] } },
    });
    await renderWithStore(<BillScreen congress={119} type="s" number={2} />);
    expect(await screen.findByText('No actions recorded yet.')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'The vote' })).toBeNull();
    expect(screen.queryByRole('header', { name: 'Related records' })).toBeNull();
    for (const [tab, empty] of [['Cosponsors', 'No cosponsors.'], ['Amendments', 'No amendments.'], ['Summaries', /No CRS summary/], ['Text', 'No text published yet.'], ['Related', 'No related bills.']] as const) {
      await fireEvent.press(screen.getByRole('tab', { name: new RegExp(`^${tab}`) }));
      expect(await screen.findByText(empty)).toBeTruthy();
    }
  });

  test('the five tabs sit under "More about this bill", with roles and counts; an address opens its tab', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillScreen {...props} tab="text" />);
    expect(await screen.findByRole('header', { name: 'More about this bill' })).toBeTruthy();
    expect(screen.getByLabelText('H.R. 1 sections').props).toMatchObject({ accessibilityRole: 'tablist', horizontal: true });
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.props.testID)).toEqual(['tab-cosponsors', 'tab-amendments', 'tab-summaries', 'tab-text', 'tab-related']);
    expect(screen.getByTestId('tab-related').props.accessibilityLabel).toBe('Related bills, 2');
    expect(screen.getByTestId('tab-text').props.accessibilityState.selected).toBe(true);
    expect(await screen.findByRole('link', { name: 'PDF' })).toBeTruthy();
  });

  test('with the demo key each tab still loads when chosen', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillScreen {...props} />, { config: { demoKey: true } });
    for (const [id, words] of [['cosponsors', /active cosponsors/], ['amendments', 'H.Amdt. 1'], ['summaries', /From the Congressional Research Service\.$/], ['text', 'Enrolled'], ['related', '118th Congress']] as const) {
      await fireEvent.press(await screen.findByTestId(`tab-${id}`));
      expect((await screen.findAllByText(words)).length).toBeGreaterThan(0);
    }
  });

  test('a long title takes a smaller size', async () => {
    const size = (t: string) => Math.max(...screen.getAllByText(t).map((e) => StyleSheet.flatten(e.props.style).fontSize as number));
    stub = stubFetch(routes());
    await renderWithStore(<BillScreen {...props} />);
    await screen.findByRole('header', { name: 'One Big Beautiful Bill Act' });
    const short = size('One Big Beautiful Bill Act');
    await screen.unmount();
    const long = 'A very long title '.repeat(6).trim();
    stub.restore();
    stub = stubFetch({ ...routes(), [P]: { body: billEnvelope(billDetail({ title: long })) } });
    await renderWithStore(<BillScreen {...props} />);
    await screen.findByRole('header', { name: long });
    expect(size(long)).toBeLessThan(short);
  });

  test('the demo key lists the votes without looking any up, and says the chart needs a key', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillScreen {...props} />, { config: { demoKey: true } });
    await fireEvent.press(await screen.findByTestId('other-votes'));
    expect(screen.getAllByTestId('vote-link').length).toBeGreaterThan(1);
    expect(screen.getByText(/The Yes share by party chart needs/)).toBeTruthy();
    expect(screen.getByText(/^The vote count needs/)).toBeTruthy();
    expect(screen.queryByTestId('chart:VoteChart')).toBeNull();
  });

  test('actions that fail say so in both sections, with a way to try again', async () => {
    stub = stubFetch({ ...routes(), [`${P}/actions`]: { status: 500, body: { error: 'down' } }, [`${P}/summaries`]: { status: 500, body: { error: 'down' } } });
    await renderWithStore(<BillScreen {...props} />);
    for (const title of ['The votes could not be loaded', 'The actions could not be loaded', 'The summary could not be loaded']) expect(await screen.findByText(title)).toBeTruthy();
    const before = stub.callsTo(`${P}/actions`).length;
    await fireEvent.press(screen.getAllByRole('button', { name: 'Try again' })[0]);
    await waitFor(() => expect(stub.callsTo(`${P}/actions`).length).toBeGreaterThan(before));
  });

  test('failing tab data shows errors', async () => {
    const bad = { status: 500, body: { error: 'down' } };
    stub = stubFetch({ ...routes(), [`${P}/cosponsors`]: bad, [`${P}/amendments`]: bad, [`${P}/summaries`]: bad, [`${P}/text`]: bad, [`${P}/relatedbills`]: bad });
    await renderWithStore(<BillScreen {...props} />);
    for (const tab of ['Cosponsors', 'Amendments', 'Summaries', 'Text', 'Related']) {
      await fireEvent.press(await screen.findByRole('tab', { name: new RegExp(`^${tab}`) }));
      await waitFor(() => expect(screen.queryByText(/^Loading/)).toBeNull(), { timeout: 3000 });
    }
  });

  test('the Cosponsors tab opens with the support chart; with none, loading or failed it draws none', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByRole('header', { name: 'Cosponsor support' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Support over time' })).toBeTruthy();
    expect(screen.getByTestId('chart:SupportChart')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: /^Text/ }));
    expect(screen.queryByRole('header', { name: 'Cosponsor support' })).toBeNull();
    await screen.unmount();
    stub.restore();
    stub = stubFetch({ ...routes(), [`${P}/cosponsors`]: { body: { cosponsors: [], pagination: { count: 0 } } } });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByRole('header', { name: 'Support by party' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('header', { name: 'Support over time' })).toBeNull());
    expect(screen.queryByTestId('chart:SupportChart')).toBeNull();
    await screen.unmount();
    stub.restore();
    stub = stubFetch({ ...routes(), [`${P}/cosponsors`]: { status: 500, body: { error: 'cosponsors down' } } });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText('cosponsors down')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Cosponsor support' })).toBeNull();
  });

  test('a sponsor whose cosponsors all withdrew has no bars; no sponsor and no cosponsors, no chart at all', async () => {
    stub = stubFetch({ ...routes(), [P]: { body: billEnvelope(billDetail({ sponsors: undefined })) }, [`${P}/cosponsors`]: { body: { cosponsors: [{ ...cosponsors[3] }], pagination: { count: 1 } } } });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByRole('header', { name: 'Support by party' })).toBeTruthy();
    expect(screen.queryByTestId('chart:PartyBars')).toBeNull();
    await screen.unmount();
    stub.restore();
    stub = stubFetch({ ...routes(), [P]: { body: billEnvelope(billDetail({ sponsors: undefined, cosponsors: undefined })) } });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText('No cosponsors.')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Cosponsor support' })).toBeNull();
  });

  test('the progress steps are a list; a vetoed or failed bill says so in words', async () => {
    stub = stubFetch({ ...routes(), [`${P}/actions`]: { body: actionsEnvelope([billAction({ actionDate: '2025-02-01', text: 'Introduced in House', actionCode: 'Intro-H' }), billAction({ actionDate: '2025-03-01', text: 'Vetoed by President.', type: 'President', actionCode: 'E30000' })]) }, [P]: { body: billEnvelope(billDetail({ laws: undefined, latestAction: { actionDate: '2025-03-01', text: 'Vetoed by President.' } })) } });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByLabelText('Progress of H.R. 1')).toBeTruthy();
    expect(screen.getByText('Vetoed')).toBeTruthy();
    expect(screen.getAllByText('Not yet').length).toBeGreaterThan(0);
  });

  test('"Hide chart" takes the progress chart away and "Show chart" brings it back', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByTestId('chart:ProgressChart')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Hide chart' }));
    expect(screen.queryByTestId('chart:ProgressChart')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Show chart' }));
    expect(await screen.findByTestId('chart:ProgressChart')).toBeTruthy();
  });

  test('the bill failing to load says why and tries again', async () => {
    stub = stubFetch({ [P]: { status: 404, body: { error: 'nope' } }, [`${P}/actions`]: { body: actionsEnvelope() } });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText('nope')).toBeTruthy();
    const before = stub.callsTo(P).length;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(stub.callsTo(P).length).toBeGreaterThan(before));
  });
});

describe('BillScreen at the edges', () => {
  test('H.R. 1 asks for one roll call until "Show the other 22 votes" is pressed', async () => {
    at(390);
    stub = stubFetch({ ...routes(), [`${P}/actions`]: { body: actionsEnvelope(hr1Actions as never) } });
    await renderWithStore(<BillScreen {...props} />);
    const more = await screen.findByRole('button', { name: 'Show the other 22 votes' });
    await wait(500);
    const calls = () => stub.calls.filter((c) => /\/(house-vote|vote\/senate)\//.test(String(c.url))).length;
    expect(calls()).toBe(1);
    await fireEvent.press(more);
    await waitFor(() => expect(calls()).toBeGreaterThan(1));
  });

  test('a bill that says it has no cosponsors asks for none', async () => {
    stub = stubFetch({ ...routes(), [P]: { body: billEnvelope(billDetail({ cosponsors: undefined })) } });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText('No cosponsors.')).toBeTruthy();
    expect(stub.callsTo(`${P}/cosponsors`)).toHaveLength(0);
  });

  test('amendments and cosponsors still loading say so', async () => {
    stub = stubFetch(routes());
    stub.hold(`${P}/amendments`);
    stub.hold(`${P}/cosponsors`);
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText('Loading amendments…')).toBeTruthy();
    expect(screen.getByText('Loading cosponsors…')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: /^Amendments/ }));
    expect(screen.getAllByText('Loading amendments…')).toHaveLength(2);
  });

  test('another Congress is named in the band; a related record can open outside the app or be plain text', async () => {
    const Q = '/api/cg/bill/117/hr/1';
    const open = jest.spyOn(WebBrowser, 'openBrowserAsync').mockResolvedValue({ type: 'opened' } as never);
    stub = stubFetch({
      [Q]: { body: billEnvelope(billDetail({ congress: 117, cboCostEstimates: [{ title: 'Estimate', url: 'https://www.cbo.gov/x' }], committeeReports: [{ citation: 'H. Rept. 117-1' }] } as never)) },
      [`${Q}/actions`]: { body: actionsEnvelope([]) },
    });
    await renderWithStore(<BillScreen congress={117} type="hr" number={1} />);
    expect(await screen.findByText('H.R. 1, 117th Congress')).toBeTruthy();
    expect(screen.getByText('H. Rept. 117-1')).toBeTruthy();
    // no arrow: the hint says where it goes
    expect(screen.getByRole('link', { name: 'Estimate' })).toHaveProp('accessibilityHint', 'Opens outside the app');
    await fireEvent.press(screen.getByText('Estimate'));
    expect(open).toHaveBeenCalledWith('https://www.cbo.gov/x');
  });

  test('a bill with no facts and no records has no frames', async () => {
    stub = stubFetch({
      '/api/cg/bill/119/s/2': { body: billEnvelope(billDetailSparse({ introducedDate: undefined, policyArea: undefined, sponsors: undefined, cosponsors: undefined, relatedBills: undefined, textVersions: undefined, laws: undefined, committeeReports: undefined, cboCostEstimates: undefined } as never)) },
      '/api/cg/bill/119/s/2/actions': { body: actionsEnvelope([]) },
      '/api/cg/bill/119/s/2/committees': { body: { committees: [] } },
    });
    await renderWithStore(<BillScreen congress={119} type="s" number={2} />);
    await screen.findByRole('header', { name: 'How it got here' });
    for (const name of ['At a glance', 'Related records']) expect(screen.queryByRole('header', { name })).toBeNull();
  });
});

describe('BillScreen summaries', () => {
  const cosponsorsOf = (list: object[]) => ({ [`${P}/cosponsors`]: { body: { cosponsors: list, pagination: { count: list.length } } } });
  const co = (party: string, id: string, extra: object = {}) => ({ bioguideId: id, fullName: `Rep. ${id} [${party}-CA-1]`, party, state: 'CA', sponsorshipDate: '2025-01-10', ...extra });

  test.each([
    ['one cosponsor and no sponsor: no party word, no "Sponsor +"', { sponsors: undefined }, [co('R', 'A1')], /^1 active cosponsor$/, null],
    ['a sponsor and one cosponsor of the same party: single-party', {}, [co('R', 'A1')], /^Single-party\. Sponsor \+ 1 active cosponsor$/, 'Single-party'],
    ['cosponsors of both parties: bipartisan, plural', { sponsors: undefined }, [co('R', 'A1'), co('D', 'B1')], /^Bipartisan\. 2 active cosponsors$/, 'Bipartisan'],
  ])('support by party, %s', async (_name, over, cos, summary, pill) => {
    stub = stubFetch({ ...routes(), [P]: { body: billEnvelope(billDetail(over as never)) }, ...cosponsorsOf(cos) });
    await renderWithStore(<BillScreen {...props} />);
    expect((await screen.findAllByText(summary)).length).toBeGreaterThan(0);
    for (const label of ['Single-party', 'Bipartisan']) {
      if (label === pill) expect(screen.getByText(`${label}.`, { exact: false })).toBeTruthy();
      else expect(screen.queryByText(label, { exact: false })).toBeNull();
    }
  });

  test('a bill whose actions span a single day says "1 day"', async () => {
    stub = stubFetch({ ...routes(), [P]: { body: billEnvelope(billDetail({ introducedDate: '2025-02-01', latestAction: { actionDate: '2025-02-02', text: 'Referred to the Committee on Rules.' }, laws: undefined })) }, [`${P}/actions`]: { body: actionsEnvelope([billAction({ actionDate: '2025-02-01', text: 'Introduced in House' }), billAction({ actionDate: '2025-02-02', text: 'Referred to the Committee on Rules.' })]) } });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText(/ · 1 day\. Bars show/)).toBeTruthy();
  });

  test.each([
    [1, 'is'],
    [2, 'are'],
  ])('amendments with no recorded action (%i): they are not shown on the chart', async (n, verb) => {
    const dated = { congress: 119, type: 'HAMDT', number: '1', latestAction: { actionDate: '2025-03-01', text: 'Agreed to' } };
    const undated = Array.from({ length: n }, (_, i) => ({ congress: 119, type: 'SAMDT', number: String(10 + i) }));
    stub = stubFetch({ ...routes(), [P]: { body: billEnvelope(billDetail({ amendments: { count: 1 + n, url: '' } })) }, [`${P}/amendments`]: { body: { amendments: [dated, ...undated], pagination: { count: 1 + n } } } });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText(new RegExp(`${n} with no recorded action ${verb} not shown`))).toBeTruthy();
    expect(screen.queryByText(/Showing the first/)).toBeNull();
  });

  test('when only some amendments are loaded the chart says how many', async () => {
    const dated = { congress: 119, type: 'HAMDT', number: '1', latestAction: { actionDate: '2025-03-01', text: 'Agreed to' } };
    stub = stubFetch({ ...routes(), [P]: { body: billEnvelope(billDetail({ amendments: { count: 9, url: '' } })) }, [`${P}/amendments`]: { body: { amendments: [dated], pagination: { count: 9 } } } });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText(/Showing the first 1 of 9\./)).toBeTruthy();
  });
});

describe('BillScreen after a refresh that failed', () => {
  test.each([['the bill', P]])('keeps the bill when %s cannot be read again, says so, and trying again clears it', async (_, path) => {
    stub = stubFetch(routes());
    await renderWithStore(<BillScreen {...props} />);
    await screen.findByText('At a glance');
    await wait(100);
    stub.set({ [path]: { status: 500, body: { error: 'Upstream is down' } } });
    await scrollAndRefresh(screen, act);
    expect(await screen.findByText('Couldn’t refresh')).toBeTruthy();
    expect(screen.getByText('At a glance')).toBeTruthy();
    stub.set(routes());
    await fireEvent.press(screen.getAllByRole('button', { name: 'Try again' })[0]);
    await waitFor(() => expect(screen.queryByText('Couldn’t refresh')).toBeNull());
  });
});

describe('BillScreen after one part could not be read again', () => {
  test.each([
    ['cosponsors', 'cosponsors', 'Rep. A'],
    ['amendments', 'amendments', 'Adds a thing'],
    ['summaries', 'summaries', 'Latest'],
    ['text', 'text', 'Enrolled'],
    ['relatedbills', 'related', 'Identical bill'],
    ['actions', undefined, /Became Public Law No/],
  ] as const)('%s: its rows stay and it alone says so, with its own Try again', async (path, tab, row) => {
    stub = stubFetch(routes());
    await renderWithStore(<BillScreen {...props} tab={tab} />);
    await waitFor(() => expect(screen.queryAllByText(row, { exact: false }).length).toBeGreaterThan(0));
    await wait(100);
    stub.set({ [`${P}/${path}`]: { status: 500, body: { error: 'Part is down' } } });
    await scrollAndRefresh(screen, act);
    expect(await screen.findByText('Part is down')).toBeTruthy();
    await wait(100);
    expect(screen.getAllByText('Couldn’t refresh')).toHaveLength(1);
    expect(screen.queryAllByText(row, { exact: false }).length).toBeGreaterThan(0);
    stub.set({ [`${P}/${path}`]: routes()[`${P}/${path}`] });
    await wait(50);
    const before = stub.callsTo(P).length;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('Couldn’t refresh')).toBeNull());
    expect(stub.callsTo(P).length).toBe(before);
  });
});
