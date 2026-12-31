import { afterEach, describe, expect, test } from '@jest/globals';
import userEvent from '@testing-library/user-event';
import { renderWithStore, screen, waitFor, within } from '@congress/test-utils/render';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { actionsEnvelope, billAction, billActionFull, billDetail, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { parseBillRoute } from '@congress/core/routeParams';
import { houseVoteMembersEnvelope } from '@congress/test-utils/fixtures/houseVotes';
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

describe('BillView', () => {
  test('loading, then the page: header, progress, tabs and rail', async () => {
    stub = stubFetch(routes());
    const release = stub.hold();
    renderWithStore(<BillView {...props} />);
    expect(screen.getByText('Loading H.R. 1…')).toBeInTheDocument();
    release();
    expect(await screen.findByRole('heading', { level: 1, name: 'One Big Beautiful Bill Act' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open on congress.gov' })).toHaveAttribute('href', 'https://www.congress.gov/bill/119th-congress/house-bill/1');
    expect(screen.getByRole('list', { name: 'Progress of H.R. 1' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Arrington/ })).toHaveAttribute('href', '/member/A000375');
    expect(screen.getByText(/Introduced Jan 3, 2025/)).toBeInTheDocument();
    expect(screen.getByText('· Economics and Public Finance')).toBeInTheDocument();
    expect((await screen.findAllByRole('link', { name: 'Ways and Means Committee' })).length).toBeGreaterThan(0);
    expect(screen.getByText('api.congress.gov/v3/bill/119/hr/1')).toBeInTheDocument();
    // actions tab is first
    expect(screen.getByRole('tab', { name: /Actions/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getAllByText(/Became Public Law/).length).toBeGreaterThan(0);
  });

  test('the header says what happened in words, above the sponsor, with no pill', async () => {
    stub = stubFetch(routes());
    renderWithStore(<BillView {...props} />);
    const sentence = await screen.findByText('It became law on July 4, 2025.');
    expect(sentence.className).toBe('text-ink');
    expect(sentence.nextElementSibling).toHaveTextContent(/^Sponsor/);
    expect(screen.queryByText('Became law', { exact: true, selector: 'span.rounded-tag' })).toBeNull();
  });

  test('official wording in the header is cut; with nothing to say there is no line', async () => {
    stub = stubFetch(routes({ [B]: { body: billEnvelope(billDetail({ laws: undefined })) }, [`${B}/actions`]: { body: actionsEnvelope([billAction({ text: 'Something nobody has worded before.' })]) } }));
    const { unmount } = renderWithStore(<BillView {...props} />);
    const header = () => screen.getByRole('heading', { level: 1 }).parentElement!;
    await screen.findByRole('heading', { level: 1 });
    expect(header().querySelector('.line-clamp-2')).toHaveClass('md:line-clamp-3', 'text-ink');
    unmount();
    stub.restore();
    stub = stubFetch(routes({ [B]: { body: billEnvelope(billDetail({ laws: undefined, introducedDate: undefined })) }, [`${B}/actions`]: { body: actionsEnvelope([]) } }));
    renderWithStore(<BillView {...props} />);
    await screen.findByRole('heading', { level: 1 });
    expect(header().querySelector('.text-ink')).toBeNull();
  });

  test('opens on the tab of its address, and a tab click puts the tab in the address', async () => {
    stub = stubFetch(routes());
    const { navigator } = await renderWithStore(<Page {...props} tab="text" />);
    expect(await screen.findByRole('tab', { name: /Text/ })).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByRole('tab', { name: /Votes/ }));
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/119/hr/1?tab=votes', { scroll: false });
    await userEvent.click(screen.getByRole('tab', { name: /Actions/ }));
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/119/hr/1', { scroll: false });
  });

  test('every tab shows its content', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    renderWithStore(<BillView {...props} />);
    await screen.findByRole('heading', { level: 1 });

    await user.click(screen.getByRole('tab', { name: /Cosponsors/ }));
    expect(await screen.findByText('2 active cosponsors')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Co, Casey/ })).toHaveAttribute('href', '/member/C000001');
    await user.click(screen.getByRole('radio', { name: 'Rep' }));
    expect(screen.queryByText(/Co, Casey/)).toBeNull();
    await user.click(screen.getByRole('radio', { name: /Withdrawn/ }));
    expect(screen.getByText(/withdrew/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Votes/ }));
    expect(await screen.findByText('House · Roll no. 190')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Amendments/ }));
    expect(await screen.findByRole('link', { name: 'S.Amdt. 10' })).toBeInTheDocument();
    expect(screen.getAllByText('Adopted').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Rejected').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('tab', { name: /Summaries/ }));
    expect(await screen.findByText('latest')).toBeInTheDocument();
    expect(screen.getByText(/Congressional Research Service/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Text/ }));
    expect(await screen.findByRole('link', { name: 'PDF ↗' })).toHaveAttribute('href', 'https://www.congress.gov/x.pdf');

    await user.click(screen.getByRole('tab', { name: /Related/ }));
    expect(await screen.findByRole('link', { name: 'S. 5' })).toHaveAttribute('href', '/bill/119/s/5');
    expect(screen.getByText('118th Congress')).toBeInTheDocument();
    expect(screen.getByText('Identical bill')).toBeInTheDocument();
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
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('text-title');
    expect(screen.queryByText(/Sponsor/)).toBeNull();
    const before = stub.callsTo(B).length;
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(stub.callsTo(B).length).toBeGreaterThan(before));
    await user.click(screen.getByRole('tab', { name: /Cosponsors/ }));
    expect(await screen.findByText('No cosponsors.')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /Votes/ }));
    expect(screen.getByText(/No recorded roll-call votes/)).toBeInTheDocument();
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
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByText(/Introduced Jan 3, 2025/)).toBeInTheDocument();
    expect((await screen.findAllByText(/Unlinked Committee/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'Unlinked Committee' })).toBeNull();
  });

  test('demo mode: charts and votes need a key', async () => {
    const user = userEvent.setup();
    stub = stubFetch(routes());
    renderWithStore(<BillView {...props} />, { config: { demoKey: true } });
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getAllByText(/needs a congress.gov API key/).length).toBeGreaterThan(0);
    await user.click(screen.getByRole('tab', { name: /Votes/ }));
    expect(await screen.findByRole('link', { name: 'House · Roll no. 190' })).toHaveAttribute('href', '/house-vote/119/1/190');
    expect(within(screen.getByRole('tabpanel')).queryByText(/Yes share/)).toBeNull();
  });
});
