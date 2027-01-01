import { afterEach, describe, expect, jest, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { act, fireEvent, renderWithStore, screen, waitFor, within } from '@congress/test-utils/render';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { actionsEnvelope, billAction, billActionFull, billDetail, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { hr11270Committees, hr11270Detail } from '@congress/test-utils/fixtures/billRecords';
import type { BillDetail } from '@congress/api/types';
import { parseBillRoute } from '@congress/core/routeParams';
import { rollCall } from '@congress/test-utils/fixtures/senate';
import { houseVoteEnvelope, houseVoteMembersEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { useMemo, useState, type ComponentProps } from 'react';
import { NavigatorProvider, useNavigator } from '@congress/core/nav';
import { BillView as Page } from './BillView';

// The tab is in the address: this puts what the view pushes back into its props.
function BillView(props: ComponentProps<typeof Page>) {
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
      <Page {...props} tab={tab} />
    </NavigatorProvider>
  );
}

let stub: FetchStub;
afterEach(() => stub?.restore());

const props = { congress: 119, type: 'hr' as const, number: 1 };
const B = '/api/cg/bill/119/hr/1';

const cosponsor = (over = {}) => ({
  bioguideId: 'C000001',
  firstName: 'Casey',
  lastName: 'Co',
  fullName: 'Rep. Co, Casey [D-OR-3]',
  party: 'D',
  state: 'OR',
  district: 3,
  sponsorshipDate: '2025-02-01',
  isOriginalCosponsor: false,
  ...over,
});

const routes = (over: StubRoutes = {}): StubRoutes => ({
  [B]: { body: billEnvelope() },
  [`${B}/actions`]: { body: actionsEnvelope([billActionFull(), billAction(), billAction({ actionDate: '2025-07-04', text: 'Became Public Law No: 119-21.', type: 'BecameLaw', actionCode: '36000' })]) },
  [`${B}/cosponsors`]: {
    body: {
      cosponsors: [cosponsor(), cosponsor({ bioguideId: 'C000002', fullName: 'Rep. Ex, Ray [R-TX-1]', firstName: 'Ray', lastName: 'Ex', party: 'R', state: 'TX', district: 1, isOriginalCosponsor: true }), cosponsor({ bioguideId: 'C000003', party: 'I', sponsorshipWithdrawnDate: '2025-03-01' })],
      pagination: { count: 3 },
    },
  },
  [`${B}/amendments`]: {
    body: {
      amendments: [
        { congress: 119, type: 'SAMDT', number: '10', purpose: 'To amend things', latestAction: { actionDate: '2025-06-20', text: 'Amendment SA 10 agreed to in Senate by Yea-Nay Vote.' } },
        { congress: 119, type: 'HAMDT', number: '5', description: 'A description', latestAction: { actionDate: '2025-06-10', text: 'Amendment not agreed to.' } },
        { congress: 119, type: 'SAMDT', number: '11' },
      ],
      pagination: { count: 3 },
    },
  },
  [`${B}/committees`]: { body: { committees: [{ name: 'Ways and Means Committee', systemCode: 'hswm00', chamber: 'House', url: 'https://api.congress.gov/v3/committee/house/hswm00?format=json' }] } },
  [`${B}/relatedbills`]: {
    body: {
      relatedBills: [
        { congress: 119, type: 'S', number: 5, title: 'Companion', latestAction: { actionDate: '2025-02-02', text: 'Referred.' }, relationshipDetails: [{ type: 'Identical bill', identifiedBy: 'CRS' }, { type: 'Related bill', identifiedBy: 'CRS' }] },
        { congress: 118, type: 'HR', number: 77, lastestAction: { actionDate: '2024-02-02', text: 'Old.' } },
      ],
    },
  },
  [`${B}/summaries`]: {
    body: {
      summaries: [
        { actionDate: '2025-07-01', actionDesc: 'Passed House', updateDate: '2025-07-02T00:00:00Z', text: '<p>The <b>latest</b> summary</p>' },
        { actionDate: '2025-01-05', actionDesc: 'Introduced', updateDate: '2025-01-06T00:00:00Z', text: '<p>An older summary</p>' },
      ],
    },
  },
  [`${B}/text`]: {
    body: { textVersions: [{ type: 'Enrolled Bill', date: '2025-07-04T00:00:00Z', formats: [{ type: 'PDF', url: 'https://www.congress.gov/x.pdf' }, { type: 'Bad', url: 'javascript:x' }] }, { formats: [] }] },
  },
  '/api/cg/house-vote/119/1/190/members': { body: houseVoteMembersEnvelope() },
  ...over,
});

const cloture = () =>
  billAction({
    actionDate: '2025-06-28',
    text: 'Cloture on the motion to proceed invoked in Senate by Yea-Nay Vote. 51 - 49.',
    recordedVotes: [{ chamber: 'Senate', congress: 119, sessionNumber: 1, rollNumber: 5, date: '2025-06-28', url: 'https://www.senate.gov/roll5.xml' }],
  });
const twoVotes = () => [billActionFull(), cloture()];

describe('BillView', () => {
  test('loading, then the page: the title band, the three sections, the tabs and the source', async () => {
    stub = stubFetch(routes());
    const release = stub.hold();
    await renderWithStore(<BillView {...props} />);
    expect(screen.getByRole('heading', { level: 1, name: 'H.R. 1' })).toBeInTheDocument();
    expect(screen.getByText('Loading H.R. 1')).toBeInTheDocument();
    release();
    expect(await screen.findByRole('heading', { level: 1, name: 'One Big Beautiful Bill Act' })).toBeInTheDocument();
    expect(document.title).toBe('H.R. 1, 119th Congress: One Big Beautiful Bill Act | Congress');
    expect(screen.queryByRole('navigation', { name: 'Breadcrumb' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open on congress.gov' })).toHaveAttribute('href', 'https://www.congress.gov/bill/119th-congress/house-bill/1');
    expect(await screen.findByText('It became law.')).toBeInTheDocument();
    expect(await screen.findByRole('list', { name: 'Progress of H.R. 1' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).slice(0, 3).map((h) => h.textContent)).toEqual(['What it would do', 'The vote', 'How it got here']);
    expect(screen.getAllByRole('link', { name: /Arrington/ })[0]).toHaveAttribute('href', '/member/A000375');
    expect(screen.getByRole('heading', { level: 2, name: 'At a glance' })).toBeInTheDocument();
    expect(screen.getByText('January 3, 2025')).toBeInTheDocument();
    expect(screen.getByText('Economics and Public Finance')).toBeInTheDocument();
    expect((await screen.findAllByRole('link', { name: 'Ways and Means Committee' })).length).toBeGreaterThan(0);
    expect(screen.getByText('api.congress.gov/v3/bill/119/hr/1')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Cosponsors/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('tab', { name: /Actions|Votes/ })).toBeNull();
    expect(screen.getAllByText(/Became Public Law/).length).toBeGreaterThan(0);
  });

  test('opens on the tab of its address, and a tab click puts the tab in the address', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<Page {...props} tab="text" />);
    expect(await screen.findByRole('tab', { name: /Text/ })).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByRole('tab', { name: /Related/ }));
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/119/hr/1?tab=related', { scroll: false });
    await userEvent.click(screen.getByRole('tab', { name: /Cosponsors/ }));
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/119/hr/1', { scroll: false });
  });

  test('every tab shows its content', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    renderWithStore(<BillView {...props} />);
    await screen.findByRole('tablist');

    await user.click(screen.getByRole('tab', { name: /Cosponsors/ }));
    expect(await screen.findByText('2 active cosponsors')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Co, Casey/ })).toHaveAttribute('href', '/member/C000001');
    await user.click(screen.getByRole('radio', { name: 'Republicans' }));
    expect(screen.queryByText(/Co, Casey/)).toBeNull();
    await user.click(screen.getByRole('radio', { name: /Withdrawn/ }));
    expect(screen.getByText(/withdrew/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Amendments/ }));
    expect(await screen.findByRole('link', { name: 'S.Amdt. 10' })).toBeInTheDocument();
    expect(screen.getAllByText('Adopted').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rejected').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('tab', { name: /Summaries/ }));
    expect(await screen.findByText('latest')).toBeInTheDocument();
    expect(screen.getAllByText(/Congressional Research Service/).length).toBeGreaterThan(0);
    expect(screen.getByText('Introduced, Jan 5, 2025')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Text/ }));
    expect(await screen.findByRole('link', { name: 'PDF' })).toHaveAttribute('href', 'https://www.congress.gov/x.pdf');

    await user.click(screen.getByRole('tab', { name: /Related/ }));
    expect(await screen.findByRole('link', { name: 'S. 5' })).toHaveAttribute('href', '/bill/119/s/5');
    expect(screen.getByText('118th Congress')).toBeInTheDocument();
    expect(screen.getByText('Identical bill, Related bill')).toBeInTheDocument();
  }, 20_000);

  test('a failed bill shows the error', async () => {
    stub = stubFetch({ [B]: { status: 404, body: { error: 'Bill not found' } }, [`${B}/actions`]: { body: actionsEnvelope([]) } });
    renderWithStore(<BillView {...props} />);
    expect(await screen.findByText(/not found|404/i)).toBeInTheDocument();
  });

  test('a sparse bill (no sponsor, committee or actions content) and the refresh button', async () => {
    const user = userEvent.setup();
    stub = stubFetch({
      [B]: { body: billEnvelope(billDetail({ sponsors: undefined, policyArea: undefined, laws: undefined, introducedDate: undefined, cosponsors: { count: 0 }, amendments: { count: 0 }, relatedBills: { count: 0 }, title: 'T'.repeat(100) })) },
      [`${B}/actions`]: { body: actionsEnvelope([billAction()]) },
      [`${B}/committees`]: { body: { committees: [] } },
      [`${B}/summaries`]: { body: { summaries: [] } },
      [`${B}/text`]: { body: { textVersions: [] } },
    });
    renderWithStore(<BillView {...props} />, { config: { demoKey: false } });
    await screen.findByRole('tablist');
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('text-display-sm');
    expect(screen.queryByText(/Sponsor/)).toBeNull();
    const before = stub.callsTo(B).length;
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(stub.callsTo(B).length).toBeGreaterThan(before));
    await user.click(screen.getByRole('tab', { name: /Cosponsors/ }));
    expect(await screen.findByText('No cosponsors.')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Amendments/ }));
    expect(screen.getByText('No amendments.')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Summaries/ }));
    expect(await screen.findByText(/No CRS summary yet/)).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Text/ }));
    expect(await screen.findByText('No text published yet.')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Related/ }));
    expect(screen.getByText('No related bills.')).toBeInTheDocument();
  }, 20_000);

  test('a bill with no title, no sponsor but an introduced date, and a committee with no link', async () => {
    stub = stubFetch(
      routes({
        [B]: { body: billEnvelope(billDetail({ title: undefined, sponsors: undefined })) },
        [`${B}/committees`]: { body: { committees: [{ name: 'Unlinked Committee', chamber: 'House' }] } },
      }),
    );
    renderWithStore(<BillView {...props} />);
    await screen.findByRole('tablist');
    expect(screen.getByText('January 3, 2025')).toBeInTheDocument();
    expect((await screen.findAllByText(/Unlinked Committee/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'Unlinked Committee' })).toBeNull();
  });

  test('a House vote before the 115th links only to the Clerk’s official roll call', async () => {
    const old = billActionFull({ recordedVotes: [{ chamber: 'House', congress: 114, sessionNumber: 2, rollNumber: 564, url: 'https://clerk.house.gov/evs/2016/roll564.xml' }] });
    stub = stubFetch(routes({ [`${B}/actions`]: { body: actionsEnvelope([old]) } }));
    await renderWithStore(<BillView {...props} />);
    await screen.findByRole('heading', { level: 2, name: 'The vote' });
    expect(screen.queryByRole('link', { name: 'See how each member voted' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open the official roll call' })).toHaveAttribute('href', 'https://clerk.house.gov/Votes/2016564');
  });

  test('demo mode: no "What it would do", the vote and the other votes are links, charts need a key', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes({ [`${B}/actions`]: { body: actionsEnvelope(twoVotes()) } }));
    await renderWithStore(<BillView {...props} />, { config: { demoKey: true } });
    await screen.findByRole('heading', { level: 2, name: 'The vote' });
    expect(screen.queryByRole('heading', { name: 'What it would do' })).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('link', { name: 'See how each member voted' })).toHaveAttribute('href', '/house-vote/119/1/190');
    await user.click(screen.getByRole('button', { name: 'Show the other vote' }));
    expect(screen.getByText('Needs an API key')).toBeInTheDocument();
    expect(screen.getByText(/^The vote count needs/)).toBeInTheDocument();
    expect(screen.getAllByText(/needs a congress.gov API key/).length).toBeGreaterThan(0);
    expect(screen.queryByText('Yes share by party')).toBeNull();
    expect(stub.calls.filter((c) => c.path.includes('vote'))).toHaveLength(0);
  });
});

describe('BillView: the three sections', () => {
  const house = '/api/cg/house-vote/119/1/190';
  const senate = '/api/vote/senate/119/1/5';
  const voteRoutes = (over: StubRoutes = {}) =>
    routes({
      [`${B}/actions`]: { body: actionsEnvelope(twoVotes()) },
      [house]: { body: houseVoteEnvelope() },
      [senate]: { body: rollCall() },
      ...over,
    });

  test('what it would do: the summary, its source and the way to the Summaries tab', async () => {
    stub = stubFetch(voteRoutes());
    const scroll = jest.fn();
    Element.prototype.scrollIntoView = scroll;
    const { navigator } = await renderWithStore(<BillView {...props} />);
    expect(await screen.findByText('The latest summary')).toBeInTheDocument();
    expect(screen.getByText('From the Congressional Research Service summary.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Read more under Summaries' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/119/hr/1?tab=summaries', { scroll: false });
    expect(scroll).toHaveBeenCalled();
    expect(screen.getByRole('tab', { name: /Summaries/ })).toHaveAttribute('aria-selected', 'true');
  });

  test('"Read more" moves focus to the Summaries tab; a new-tab click is the browser\u2019s', async () => {
    const user = userEvent.setup();
    stub = stubFetch(voteRoutes());
    Element.prototype.scrollIntoView = jest.fn();
    const { navigator } = await renderWithStore(<BillView {...props} />);
    const link = await screen.findByRole('link', { name: 'Read more under Summaries' });
    for (const how of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { button: 1 }]) fireEvent.click(link, how);
    // the page stayed as it was: the new tab or window is the browser's
    expect(screen.getByRole('tab', { name: /Summaries/ })).toHaveAttribute('aria-selected', 'false');
    expect(navigator.push).not.toHaveBeenCalled();
    link.focus();
    await user.keyboard('{Enter}');
    const tab = screen.getByRole('tab', { name: /Summaries/ });
    expect(tab).toHaveAttribute('aria-selected', 'true');
    expect(tab).toHaveFocus();
  });

  test('a summary that fails is that section\u2019s alone, and can be tried again', async () => {
    stub = stubFetch(voteRoutes({ [`${B}/summaries`]: { status: 500, body: { error: 'No summaries today' } } }));
    await renderWithStore(<BillView {...props} />);
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText('The summary could not be loaded')).toBeInTheDocument();
    expect(await screen.findByRole('list', { name: 'Progress of H.R. 1' })).toBeInTheDocument();
    const before = stub.callsTo(`${B}/summaries`).length;
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(stub.callsTo(`${B}/summaries`).length).toBeGreaterThan(before));
  });

  test('the vote: the deciding one in full, the others only when asked for', async () => {
    stub = stubFetch(voteRoutes());
    const scroll = jest.fn();
    Element.prototype.scrollIntoView = scroll;
    await renderWithStore(<BillView {...props} />);
    expect(await screen.findByText(/House vote 190, .*On passage/i)).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See how each member voted' })).toHaveAttribute('href', '/house-vote/119/1/190');
    expect(stub.callsTo(senate)).toHaveLength(0);
    const button = screen.getByRole('button', { name: 'Show the other vote' });
    expect(button).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(button);
    expect(await screen.findByRole('heading', { level: 3, name: 'Yes share by party' })).toBeInTheDocument();
    expect(screen.getByTestId('bill-vote-Senate-119-1-5')).toBeInTheDocument();
    // a mark of the chart goes to its vote, chosen or listed
    const marks = screen.getAllByRole('img').flatMap((e) => [...e.querySelectorAll('[style*="cursor"]')]);
    marks.forEach((m) => fireEvent.click(m));
    expect(scroll).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Hide the other votes' }));
    expect(screen.queryByTestId('bill-vote-Senate-119-1-5')).toBeNull();
  });

  test('?tab=votes: the other votes stay open whatever tab is chosen', async () => {
    stub = stubFetch(voteRoutes());
    Element.prototype.scrollIntoView = jest.fn();
    await renderWithStore(<BillView {...props} tab="votes" />);
    expect(await screen.findByTestId('bill-vote-Senate-119-1-5')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /Text/ }));
    expect(screen.getByTestId('bill-vote-Senate-119-1-5')).toBeInTheDocument();
  });

  test('while the other votes load, the chart says so', async () => {
    stub = stubFetch(voteRoutes());
    await renderWithStore(<BillView {...props} />);
    const button = await screen.findByRole('button', { name: 'Show the other vote' });
    await screen.findByRole('table');
    const release = stub.hold(senate);
    await userEvent.click(button);
    expect(screen.getByText('Loading roll calls…')).toBeInTheDocument();
    release();
    expect(await screen.findByRole('heading', { level: 3, name: 'Yes share by party' })).toBeInTheDocument();
  });

  test('a House roll call that fails: an explanation, the link and the official record; no chart for one vote', async () => {
    stub = stubFetch(voteRoutes({ [house]: { status: 500, body: { error: 'x' } } }));
    await renderWithStore(<BillView {...props} />);
    expect(await screen.findByText('The roll call could not be loaded.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See how each member voted' })).toHaveAttribute('href', '/house-vote/119/1/190');
    expect(screen.getByRole('link', { name: 'Open the official roll call' })).toHaveAttribute('href', expect.stringMatching(/^https:/));
    await userEvent.click(screen.getByRole('button', { name: 'Show the other vote' }));
    expect(await screen.findByTestId('bill-vote-Senate-119-1-5')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Loading roll calls…')).toBeNull());
    expect(screen.queryByRole('heading', { name: 'Yes share by party' })).toBeNull();
  });

  test('a quorum call has no party table', async () => {
    const empty = houseVoteEnvelope();
    empty.houseRollCallVote!.votePartyTotal = [];
    stub = stubFetch(voteRoutes({ [house]: { body: empty } }));
    await renderWithStore(<BillView {...props} />);
    await screen.findByText(/House vote 190, .*On passage/i);
    expect(screen.queryByRole('table')).toBeNull();
  });

  test('passed by voice vote: said instead of a vote; neither passed nor voted on: no section', async () => {
    stub = stubFetch(routes({ [`${B}/actions`]: { body: actionsEnvelope([billAction({ actionDate: '2025-02-01', text: 'On motion to suspend the rules and pass the bill Agreed to by voice vote.' })]) } }));
    await renderWithStore(<BillView {...props} />);
    expect(await screen.findByText('The House passed it without a recorded vote, so there is no list of how members voted.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /other vote/ })).toBeNull();
  });

  test('one action only: no vote section', async () => {
    stub = stubFetch(routes({ [B]: { body: billEnvelope(billDetail({ laws: undefined })) }, [`${B}/actions`]: { body: actionsEnvelope([billAction()]) } }));
    await renderWithStore(<BillView {...props} />);
    await screen.findByRole('list', { name: 'Progress of H.R. 1' });
    expect(screen.queryByRole('heading', { name: 'The vote' })).toBeNull();
  });

  test('how it got here: sentences with their official text, citation and committee links, and all actions on request', async () => {
    const many = Array.from({ length: 30 }, (_, i) => billAction({ actionDate: `2025-01-${String(i + 1).padStart(2, '0')}`, text: `Action ${i}` }));
    const named = billActionFull({ committees: [{ name: 'Linked', url: 'https://api.congress.gov/v3/committee/house/hswm00?format=json' }, { name: 'Plain' }] });
    stub = stubFetch(routes({ [`${B}/actions`]: { body: actionsEnvelope([named, ...many]) } }));
    await renderWithStore(<BillView {...props} />);
    expect(await screen.findByRole('link', { name: 'Linked' })).toHaveAttribute('href', '/committee/house/hswm00');
    expect(screen.getByText(/Plain/)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Roll no\. 190/ }).length).toBeGreaterThan(0);
    expect(screen.queryByText('Action 0')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'All actions (31)' }));
    expect(screen.getByText('Action 0')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Fewer actions' }));
    expect(screen.queryByText('Action 0')).toBeNull();
  });

  test('no actions recorded', async () => {
    stub = stubFetch(routes({ [`${B}/actions`]: { body: actionsEnvelope([]) } }));
    await renderWithStore(<BillView {...props} />);
    expect(await screen.findByText('No actions recorded yet.')).toBeInTheDocument();
  });

  test('actions that fail leave the band and what it would do, and can be tried again', async () => {
    stub = stubFetch(routes({ [`${B}/actions`]: { status: 500, body: { error: 'Actions are down' } } }));
    await renderWithStore(<BillView {...props} />);
    expect(await screen.findByText('The actions could not be loaded')).toBeInTheDocument();
    expect(screen.getByText('The votes could not be loaded')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'One Big Beautiful Bill Act' })).toBeInTheDocument();
    expect(await screen.findByText('The latest summary')).toBeInTheDocument();
    const before = stub.callsTo(`${B}/actions`).length;
    await userEvent.click(screen.getAllByRole('button', { name: 'Try again' })[0]);
    await waitFor(() => expect(stub.callsTo(`${B}/actions`).length).toBeGreaterThan(before));
  });

  test.each([
    ['votes', 'The vote'],
    ['actions', 'How it got here'],
  ] as const)('?tab=%s goes to its section and focuses the heading, keeping the address', async (tab, heading) => {
    stub = stubFetch(voteRoutes());
    const scroll = jest.fn();
    Element.prototype.scrollIntoView = scroll;
    const { navigator } = await renderWithStore(<BillView {...props} tab={tab} />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: heading })).toHaveFocus());
    expect(scroll).toHaveBeenCalledTimes(1);
    expect(navigator.push).not.toHaveBeenCalled();
    expect(screen.getByRole('tab', { name: /Cosponsors/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('button', { name: 'Hide the other votes' }) !== null).toBe(tab === 'votes');
  });

  test('?tab=votes with nothing to vote on goes nowhere', async () => {
    stub = stubFetch(routes({ [B]: { body: billEnvelope(billDetail({ laws: undefined })) }, [`${B}/actions`]: { body: actionsEnvelope([billAction()]) } }));
    const scroll = jest.fn();
    Element.prototype.scrollIntoView = scroll;
    await renderWithStore(<BillView {...props} tab="votes" />);
    await screen.findByRole('list', { name: 'Progress of H.R. 1' });
    await screen.findByText('The latest summary');
    expect(scroll).not.toHaveBeenCalled();
  });

  test.each([
    [48, 'text-display'],
    [49, 'text-display-md'],
    [95, 'text-display-md'],
    [96, 'text-display-sm'],
  ])('a title of %i characters is %s', async (n, cls) => {
    stub = stubFetch(routes({ [B]: { body: billEnvelope(billDetail({ title: 'x'.repeat(n) })) } }));
    await renderWithStore(<BillView {...props} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'x'.repeat(n) })).toHaveClass(cls, { exact: false });
  });

  test('an earlier Congress is named beside the number', async () => {
    stub = stubFetch({ '/api/cg/bill/117/hr/1': { body: billEnvelope(billDetail({ congress: 117 })) }, '/api/cg/bill/117/hr/1/actions': { body: actionsEnvelope([]) } });
    await renderWithStore(<BillView {...props} congress={117} />);
    expect(await screen.findByText('H.R. 1, 117th Congress')).toBeInTheDocument();
  });
});

describe('BillView: the frames', () => {
  const at = '/api/cg/bill/119/hr/11270';
  const hr11270 = { congress: 119, type: 'hr' as const, number: 11270 };
  const recorded = (): StubRoutes => ({
    [at]: {
      body: billEnvelope({
        ...hr11270Detail,
        committeeReports: [{ citation: 'H. Rept. 119-1', url: 'https://api.congress.gov/v3/committee-report/119/HRPT/1' }, { citation: '' }],
        cboCostEstimates: [{ title: 'An estimate', url: 'https://www.cbo.gov/x' }],
      } as unknown as BillDetail),
    },
    [`${at}/actions`]: { body: actionsEnvelope([billAction()]) },
    [`${at}/committees`]: { body: { committees: [...hr11270Committees, { name: 'Unlinked Committee' }] } },
    [`${at}/relatedbills`]: { body: { relatedBills: [{ congress: 119, type: 'HRES', number: 1693 }] } },
    [`${at}/cosponsors`]: { body: { cosponsors: [cosponsor()], pagination: { count: 1 } } },
    [`${at}/amendments`]: { body: { amendments: [] } },
    [`${at}/summaries`]: { body: { summaries: [] } },
    [`${at}/text`]: { body: { textVersions: [] } },
  });
  const frame = (name: string) => within(screen.getByRole('heading', { level: 2, name }).closest('section')!);

  test('the facts, then the related records, each link to its place', async () => {
    stub = stubFetch(recorded());
    renderWithStore(<BillView {...hr11270} />);
    await screen.findByRole('tablist');
    await frame('At a glance').findByText('Agriculture Committee');
    const facts = frame('At a glance');
    expect(facts.getByTestId('sponsor-link')).toHaveAttribute('href', '/member/T000467');
    expect(facts.getByTestId('sponsor-link')).toHaveTextContent('Glenn Thompson');
    expect(facts.getByText('(R-PA)')).toHaveClass('whitespace-nowrap');
    expect(facts.getByText('(R-PA)').previousSibling?.textContent).toBe(' ');
    expect(facts.getByText('December 9, 2026')).toBeInTheDocument();
    expect(facts.getByRole('link', { name: 'Agriculture Committee' })).toHaveAttribute('href', '/committee/house/hsag00');
    expect(facts.getByText('Agriculture and Food')).toBeInTheDocument();
    expect(facts.getByRole('link', { name: '1 cosponsor' })).toHaveAttribute('href', '/bill/119/hr/11270');
    expect(facts.getByRole('link', { name: '7 bills related to this one' })).toHaveAttribute('href', '/bill/119/hr/11270?tab=related');
    expect(facts.getByRole('link', { name: '2 versions of the text' })).toHaveAttribute('href', '/bill/119/hr/11270?tab=text');
    const records = frame('Related records');
    await records.findByRole('link', { name: 'H.Res. 1693' });
    expect(records.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Committees', 'Committee reports', 'Related bills', 'CBO cost estimates']);
    expect(records.getByRole('link', { name: 'H. Rept. 119-1' })).toHaveAttribute('href', '/committee-report/119/HRPT/1');
    expect(records.getByText('Unlinked Committee').closest('a')).toBeNull();
    expect(records.getByRole('link', { name: 'An estimate' })).toHaveAttribute('target', '_blank');
  });

  test('a count opens its tab and moves focus to it, by mouse and by keyboard', async () => {
    const user = userEvent.setup();
    stub = stubFetch(recorded());
    const { navigator } = await renderWithStore(<BillView {...hr11270} />);
    await screen.findByRole('tablist');
    const facts = frame('At a glance');

    await user.click(facts.getByRole('link', { name: '7 bills related to this one' }));
    const related = screen.getByRole('tab', { name: /Related/ });
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/119/hr/11270?tab=related', { scroll: false });
    expect(related).toHaveAttribute('aria-selected', 'true');
    expect(related).toHaveFocus();

    facts.getByRole('link', { name: '2 versions of the text' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('tab', { name: /Text/ })).toHaveFocus();

    // the tab already open: focus only, no new step in the history
    const pushed = (navigator.push as jest.Mock).mock.calls.length;
    await user.click(facts.getByRole('link', { name: '2 versions of the text' }));
    expect(screen.getByRole('tab', { name: /Text/ })).toHaveFocus();
    expect(navigator.push).toHaveBeenCalledTimes(pushed);

    // a tab chosen later from the strip keeps its own focus
    await user.click(screen.getByRole('tab', { name: /Related/ }));
    expect(screen.getByRole('tab', { name: /Related/ })).toHaveFocus();

    // a modified click is the browser's: a new tab or window
    fireEvent.click(facts.getByRole('link', { name: '2 versions of the text' }), { metaKey: true });
    fireEvent.click(facts.getByRole('link', { name: '2 versions of the text' }), { ctrlKey: true });
    fireEvent.click(facts.getByRole('link', { name: '2 versions of the text' }), { shiftKey: true });
    fireEvent.click(facts.getByRole('link', { name: '2 versions of the text' }), { altKey: true });
    expect(screen.getByRole('tab', { name: /Related/ })).toHaveAttribute('aria-selected', 'true');
  });

  test('nothing to say: no frames', async () => {
    stub = stubFetch({
      [at]: { body: billEnvelope({ congress: 119, type: 'HR', number: '11270', title: 'A bare bill' } as unknown as BillDetail) },
      [`${at}/actions`]: { body: actionsEnvelope([]) },
      [`${at}/committees`]: { body: { committees: [] } },
    });
    renderWithStore(<BillView {...hr11270} />);
    await screen.findByRole('tablist');
    expect(screen.queryByRole('heading', { name: 'At a glance' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Related records' })).toBeNull();
  });
});

describe('BillView: "More about this bill"', () => {
  test('a heading over the tabs; arrow keys, Home and End move between them', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    renderWithStore(<BillView {...props} />);
    await screen.findByRole('tablist');
    expect(screen.getByRole('heading', { level: 2, name: 'More about this bill' })).toBeInTheDocument();
    const tab = (name: RegExp) => screen.getByRole('tab', { name });
    act(() => tab(/Cosponsors/).focus());
    await user.keyboard('{ArrowRight}');
    expect(tab(/Amendments/)).toHaveFocus();
    expect(tab(/Amendments/)).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{End}');
    expect(tab(/Related/)).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Home}');
    expect(tab(/Cosponsors/)).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{ArrowLeft}');
    expect(tab(/Related/)).toHaveFocus();
  });
});

describe('BillView after a failed request', () => {
  test('a refresh that fails keeps the bill, says so, and trying again clears it', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    renderWithStore(<BillView {...props} />);
    await user.click(await screen.findByRole('button', { name: 'Refresh' }));
    const title = screen.getByRole('heading', { level: 1 }).textContent;
    await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled());
    stub.set({ [B]: { status: 500, body: { error: 'Upstream is down' } } });
    const release = stub.hold(B);
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    // no second refresh while one is under way
    expect(screen.getByRole('button', { name: 'Refreshing…' })).toHaveAttribute('aria-disabled', 'true');
    release();
    expect(await screen.findByText('Couldn’t refresh')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(title!);
    stub.set(routes());
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('Couldn’t refresh')).toBeNull());
  });

  test('a refresh whose actions fail says so beside the history, not over the page', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    renderWithStore(<BillView {...props} />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled());
    stub.set({ [`${B}/actions`]: { status: 500, body: { error: 'Actions are down' } } });
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByText('Couldn’t refresh')).toBeInTheDocument();
    expect(screen.getByText('Actions are down')).toBeInTheDocument();
  });

  test('a bill that never loaded offers to try again', async () => {
    stub = stubFetch(routes({ [B]: { status: 500, body: { error: 'Upstream is down' } } }));
    renderWithStore(<BillView {...props} />);
    const button = await screen.findByRole('button', { name: 'Try again' });
    stub.set(routes());
    await userEvent.setup().click(button);
    expect(await screen.findByRole('button', { name: 'Refresh' })).toBeInTheDocument();
  });
});

describe('BillView after one part could not be read again', () => {
  test.each([
    ['cosponsors', 'cosponsors', /Rep\. Co, Casey|Casey Co/],
    ['amendments', 'amendments', 'To amend things'],
    ['summaries', 'summaries', 'Latest words'],
    ['text', 'text', 'Enrolled Bill'],
    ['relatedbills', 'related', 'A related bill'],
    ['actions', undefined, /Became Public Law/],
  ] as const)('%s: its rows stay and it alone says so, with its own Try again', async (path, tab, row) => {
    const user = userEvent.setup();
    const all = routes({
      [B]: { body: billEnvelope(billDetail({ relatedBills: { count: 1, url: '' } })) },
      [`${B}/summaries`]: { body: { summaries: [{ updateDate: '2025-03-01', actionDate: '2025-03-01', actionDesc: 'Passed', text: '<p>Latest words</p>' }] } },
      [`${B}/text`]: { body: { textVersions: [{ type: 'Enrolled Bill', date: '2025-07-01', formats: [{ type: 'PDF', url: 'https://www.congress.gov/x.pdf' }] }] } },
      [`${B}/relatedbills`]: { body: { relatedBills: [{ congress: 119, type: 'S', number: 3, title: 'A related bill' }] } },
    });
    stub = stubFetch(all);
    renderWithStore(<BillView {...props} tab={tab} />);
    await screen.findAllByText(row);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled());
    stub.set({ [`${B}/${path}`]: { status: 500, body: { error: 'Part is down' } } });
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(screen.getAllByText('Part is down').length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Refresh' })).toBeEnabled());
    expect(screen.getAllByText('Couldn’t refresh')).toHaveLength(1);
    expect(screen.getAllByText(row).length).toBeGreaterThan(0);
    stub.set({ [`${B}/${path}`]: all[`${B}/${path}`]! });
    const before = stub.callsTo(B).length;
    // one place holds the keyboard for the button, not one inside another
    const held = screen.getByRole('button', { name: 'Try again' }).closest('[tabindex="-1"]') as HTMLElement;
    expect(held.parentElement!.closest('[tabindex="-1"]')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('Couldn’t refresh')).toBeNull());
    expect(held).toHaveFocus();
    // only the part was read again
    expect(stub.callsTo(B).length).toBe(before);
  });
});
