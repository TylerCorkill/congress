import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, StyleSheet, type ScaledSize } from 'react-native';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { actionsEnvelope, billAction, billActionFull, billDetail, billDetailSparse, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { houseVoteMembersEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { rollCall } from '@congress/test-utils/fixtures/senate';
import { useMemo, useState, type ComponentProps } from 'react';
import { NavigatorProvider, useNavigator } from '@congress/core/nav';
import { parseBillRoute } from '@congress/core/routeParams';
import { BillScreen as Screen_ } from './BillScreen';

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
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const P = '/api/cg/bill/119/hr/1';
const wide = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);
const props = { congress: 119, type: 'hr' as const, number: 1 };

const many = Array.from({ length: 30 }, (_, i) => billAction({ actionDate: `2025-02-${String(i + 1).padStart(2, '0')}`, text: `Action ${i} H.R. 5`, committees: i === 0 ? [{ name: 'Judiciary', url: 'https://api.congress.gov/v3/committee/house/hsju00?format=json' }, { name: 'Plain' } as never] : undefined }));
const actions = [
  billActionFull(),
  billActionFull({ actionDate: '2025-07-05', text: 'Senate vote', recordedVotes: [{ chamber: 'Senate', congress: 119, rollNumber: 5, sessionNumber: 1, url: 'https://senate.gov/x' }] }),
  billActionFull({ actionDate: '2025-07-06', text: 'Old House vote', recordedVotes: [{ chamber: 'House', congress: 119, rollNumber: 9, sessionNumber: 1 }] }),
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
  '/api/cg/house-vote/119/1/190/members': { body: houseVoteMembersEnvelope() },
  '/api/cg/house-vote/119/1/9/members': { status: 500, body: { error: 'x' } },
  '/api/vote/senate/119/1/5': { body: rollCall({ roll: 5, session: 1 }) },
});

describe('BillScreen', () => {
  test('the header gives the status sentence, dated, on its own line; no pill', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillScreen {...props} />);
    const line = await screen.findByText(/^It became law on .*\.$/);
    expect(line).toHaveStyle({ width: '100%' });
    expect(line.props.numberOfLines).toBeUndefined();
    // the progress strip's last step, and no pill beside the eyebrow
    expect(screen.getAllByText('Became law')).toHaveLength(1);
  });

  test('a bill with no action and no introduced date has no status line', async () => {
    stub = stubFetch({
      ...routes(),
      [P]: { body: billEnvelope(billDetail({ introducedDate: undefined, latestAction: undefined, laws: undefined } as never)) },
      [`${P}/actions`]: { body: actionsEnvelope([]) },
    });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText('One Big Beautiful Bill Act')).toBeTruthy();
    expect(screen.queryByText(/^It /)).toBeNull();
  });

  test('loads the bill; every tab and control', async () => {
    stub = stubFetch(routes());
    const release = stub.hold();
    const { navigator } = await renderWithStore(<BillScreen {...props} />);
    expect(screen.getByText('Loading H.R. 1…')).toBeTruthy();
    release();
    expect(await screen.findByText('One Big Beautiful Bill Act')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Loading amendments…')).toBeNull());
    // at large text sizes the Sponsor line wraps, and a long name wraps inside it
    expect(screen.getByTestId('sponsor')).toHaveStyle({ flexWrap: 'wrap', flexShrink: 1 });
    expect(screen.getAllByTestId('sponsor-link')[0].parent).toHaveStyle({ flexShrink: 1 });
    await fireEvent.press(screen.getByTestId('chart:ProgressChart'));
    await pressInAll(screen, fireEvent as never);
    await scrollAndRefresh(screen, act);
    for (const tab of ['Actions', 'Cosponsors', 'Votes', 'Amendments', 'Summaries', 'Text', 'Related']) {
      const t = screen.getAllByRole('tab').find((x) => new RegExp(tab).test(String(x.props.accessibilityLabel ?? '')) || screen.queryAllByText(new RegExp(`^${tab}`)).includes(x));
      const el = t ?? screen.getAllByText(new RegExp(`^${tab}`))[0];
      await fireEvent.press(el);
      await waitFor(() => expect(screen.queryByText(/^Loading/)).toBeNull(), { timeout: 3000 });
      if (tab === 'Summaries') await fireEvent.press(await screen.findByText(/▸/));
      if (tab === 'Text') await fireEvent.press(await screen.findByText(/PDF/));
      await tapAll(screen, fireEvent as never, { skip: /refresh/i });
    }
    expect(navigator.push).toHaveBeenCalled();
  });

  test('tablet layout with actions, cosponsor filters and votes', async () => {
    wide();
    stub = stubFetch(routes());
    await renderWithStore(<BillScreen {...props} />);
    await screen.findByText('One Big Beautiful Bill Act');
    await fireEvent.press(screen.getByTestId('all-actions'));
    await fireEvent.press(screen.getByText(/Judiciary/));
    await fireEvent.press(screen.getByTestId('all-actions'));
    await fireEvent.press(screen.getAllByText(/^Cosponsors/)[0]);
    await screen.findAllByText(/active cosponsors/);
    for (const f of ['Dem', 'Rep', 'Ind', 'Withdrawn (1)', 'All']) await fireEvent.press(screen.getByRole('radio', { name: f }));
    await fireEvent.press(screen.getAllByText(/^Votes/)[0]);
    await waitFor(() => expect(screen.getAllByText(/Roll no. 190/).length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.queryByText('Loading how members voted…')).toBeNull(), { timeout: 3000 });
    await fireEvent.press(screen.getByTestId('chart:VoteChart'));
    await fireEvent.press(screen.getAllByText(/^Related/)[0]);
    await screen.findByText(/Identified by CRS/);
  });

  test('cosponsors of one party: an empty group; one amendment of two; a roll call that failed to load', async () => {
    stub = stubFetch({
      ...routes(),
      [`${P}/cosponsors`]: { body: { cosponsors: [{ bioguideId: 'A1', fullName: 'Rep. A [D-CA-1]', party: 'D', state: 'CA', sponsorshipDate: '2025-01-10' }], pagination: { count: 1 } } },
      [`${P}/amendments`]: { body: { amendments: [{ congress: 119, type: 'HAMDT', number: '1' }], pagination: { count: 1 } } },
      '/api/vote/senate/119/1/5': { status: 500, body: { error: 'x' } },
    });
    await renderWithStore(<BillScreen {...props} />);
    await screen.findByText('One Big Beautiful Bill Act');
    await fireEvent.press(screen.getAllByText(/^Cosponsors/)[0]);
    await screen.findAllByText(/active cosponsor/);
    await fireEvent.press(screen.getByRole('radio', { name: 'Rep' }));
    expect(await screen.findByText('No cosponsors in this group.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: /Amendments/ }));
    expect(await screen.findByText(/Amdt\. 1/)).toBeTruthy();
    expect(screen.getByText('Showing the first 1 of 2.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: /Votes/ }));
    expect(await screen.findByText(/Roll call not available|Open the official roll call/)).toBeTruthy();
  });

  test('a bill with no title or date shows its name; a committee with no page is plain text; a long title shrinks the heading', async () => {
    stub = stubFetch({
      ...routes(),
      [P]: { body: billEnvelope(billDetailSparse({ congress: 119, type: 'HR', number: '1', title: undefined, introducedDate: undefined } as never)) },
      [`${P}/committees`]: { body: { committees: [{ chamber: 'House', name: 'Ways and Means' }] } },
    });
    await renderWithStore(<BillScreen {...props} />);
    expect((await screen.findAllByText('H.R. 1')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^Introduced /)).toBeNull();
    expect((await screen.findAllByText(/Ways and Means/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'Ways and Means' })).toBeNull();
    // the page title is the largest text carrying the name
    const heading = (t: string) => Math.max(...screen.getAllByText(t).map((e) => StyleSheet.flatten(e.props.style).fontSize as number));
    const short = heading('H.R. 1');
    await screen.unmount();
    const long = 'A very long title '.repeat(6).trim();
    stub.restore();
    stub = stubFetch({ ...routes(), [P]: { body: billEnvelope(billDetail({ title: long })) } });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText(long)).toBeTruthy();
    expect(heading(long)).toBeLessThan(short);
  });

  test('a bill with a sponsor but no cosponsors yet', async () => {
    stub = stubFetch({ ...routes(), [`${P}/cosponsors`]: { body: { cosponsors: [], pagination: { count: 0 } } } });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText('No cosponsors yet.')).toBeTruthy();
  });

  test('the demo key lists votes as links and skips lookups', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<BillScreen {...props} />, { config: { demoKey: true } });
    await screen.findByText('One Big Beautiful Bill Act');
    await fireEvent.press(screen.getAllByText(/^Votes/)[0]);
    expect(screen.getAllByTestId('vote-link').length).toBeGreaterThan(1);
    await fireEvent.press(screen.getAllByText(/^Cosponsors/)[0]);
    await tapAll(screen, fireEvent as never);
  });

  test('a sparse bill: no actions, cosponsors, amendments, summaries, text or related', async () => {
    stub = stubFetch({
      '/api/cg/bill/119/s/2': { body: billEnvelope(billDetailSparse()) },
      '/api/cg/bill/119/s/2/actions': { body: actionsEnvelope([]) },
      '/api/cg/bill/119/s/2/committees': { body: { committees: [] } },
      '/api/cg/bill/119/s/2/summaries': { body: { summaries: [] } },
      '/api/cg/bill/119/s/2/text': { body: { textVersions: [] } },
    });
    await renderWithStore(<BillScreen congress={119} type="s" number={2} />);
    await screen.findByText('A bill with little data');
    for (const [tab, empty] of [['Actions', 'No actions recorded yet.'], ['Cosponsors', 'No cosponsors.'], ['Votes', /No recorded roll-call/], ['Amendments', 'No amendments.'], ['Summaries', /No CRS summary/], ['Text', 'No text published yet.'], ['Related', 'No related bills.']] as const) {
      await fireEvent.press(screen.getAllByText(new RegExp(`^${tab}`))[0]);
      expect(await screen.findByText(empty)).toBeTruthy();
    }
  });

  test('failing tab data shows errors', async () => {
    const bad = { status: 500, body: { error: 'down' } };
    stub = stubFetch({ ...routes(), [`${P}/cosponsors`]: bad, [`${P}/amendments`]: bad, [`${P}/summaries`]: bad, [`${P}/text`]: bad, [`${P}/relatedbills`]: bad });
    await renderWithStore(<BillScreen {...props} />);
    await screen.findByText('One Big Beautiful Bill Act');
    for (const tab of ['Cosponsors', 'Amendments', 'Summaries', 'Text', 'Related']) {
      await fireEvent.press(screen.getAllByText(new RegExp(`^${tab}`))[0]);
      await waitFor(() => expect(screen.queryByText(/^Loading/)).toBeNull(), { timeout: 3000 });
    }
  });

  test('the bill failing to load', async () => {
    stub = stubFetch({ [P]: { status: 404, body: { error: 'nope' } }, [`${P}/actions`]: { body: actionsEnvelope() } });
    await renderWithStore(<BillScreen {...props} />);
    await waitFor(() => expect(screen.queryByText('Loading H.R. 1…')).toBeNull());
    expect(screen.queryByText('One Big Beautiful Bill Act')).toBeNull();
  });
});

describe('BillScreen summaries', () => {
  const cosponsorsOf = (list: object[]) => ({ [`${P}/cosponsors`]: { body: { cosponsors: list, pagination: { count: list.length } } } });
  const co = (party: string, id: string, extra: object = {}) => ({ bioguideId: id, fullName: `Rep. ${id} [${party}-CA-1]`, party, state: 'CA', sponsorshipDate: '2025-01-10', ...extra });

  test.each([
    ['one cosponsor and no sponsor: no party badge, no "Sponsor +"', { sponsors: undefined }, [co('R', 'A1')], /^1 active cosponsor$/, null],
    ['a sponsor and one cosponsor of the same party: single-party', {}, [co('R', 'A1')], /^Sponsor \+ 1 active cosponsor$/, 'Single-party'],
    ['cosponsors of both parties: bipartisan, plural', { sponsors: undefined }, [co('R', 'A1'), co('D', 'B1')], /^2 active cosponsors$/, 'Bipartisan'],
  ])('support by party, %s', async (_name, over, cos, summary, pill) => {
    stub = stubFetch({ ...routes(), [P]: { body: billEnvelope(billDetail(over as never)) }, ...cosponsorsOf(cos) });
    await renderWithStore(<BillScreen {...props} />);
    expect(await screen.findByText(summary)).toBeTruthy();
    for (const label of ['Single-party', 'Bipartisan']) {
      if (label === pill) expect(screen.getByText(label)).toBeTruthy();
      else expect(screen.queryByText(label)).toBeNull();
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
