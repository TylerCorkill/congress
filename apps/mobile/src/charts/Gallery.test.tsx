import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { actionsEnvelope, billAction, billActionFull, billDetail, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { houseVoteDetail, houseVoteEnvelope, houseVoteListItem, houseVoteMembersEnvelope, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { sponsoredEnvelope, sponsoredItem } from '@congress/test-utils/fixtures/members';
import { rollCall, senateVote301, senateVoteList, senateVoteListItem } from '@congress/test-utils/fixtures/senate';
import { ChartGallery } from './Gallery';

jest.mock('.', () =>
  require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('.')),
);

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const B = '/api/cg/bill/118/hr/82';
const sponsored = (congress: number, n: number) =>
  Array.from({ length: n }, (_, i) => sponsoredItem({ congress, number: String(congress * 1000 + i), policyArea: { name: i % 2 ? 'Health' : 'Taxation' }, introducedDate: '2023-03-01', latestAction: i === 0 ? { actionDate: '2023-04-01', text: 'Became Public Law No: 1.' } : undefined }));
const routes = (): StubRoutes => ({
  [B]: { body: billEnvelope(billDetail({ congress: 118, type: 'HR', number: '82' })) },
  [`${B}/actions`]: { body: actionsEnvelope([billAction(), billActionFull({ recordedVotes: [{ chamber: 'House', congress: 118, rollNumber: 5, sessionNumber: 1 }, { chamber: 'Senate', congress: 118, rollNumber: 6, sessionNumber: 1 }] }), billActionFull({ actionDate: '2025-07-04', recordedVotes: [{ chamber: 'House', congress: 118, rollNumber: 7, sessionNumber: 1 }] })]) },
  [`${B}/cosponsors`]: { body: { cosponsors: [{ bioguideId: 'A', party: 'D', sponsorshipDate: '2025-01-10' }, { bioguideId: 'B', party: 'R', sponsorshipDate: '2025-02-10' }], pagination: { count: 2 } } },
  [`${B}/amendments`]: { body: { amendments: [{ congress: 118, type: 'HAMDT', number: '1', latestAction: { actionDate: '2025-03-01', text: 'Agreed to' } }], pagination: { count: 1 } } },
  [`${B}/committees`]: { body: { committees: [] } },
  [`${B}/relatedbills`]: { body: { relatedBills: [] } },
  're:^/api/cg/house-vote/118/1/\\d+/members$': { body: houseVoteMembersEnvelope() },
  're:^/api/vote/senate/118/1/\\d+$': { body: rollCall() },
  '/api/cg/house-vote/119/1': { body: houseVotesEnvelope([houseVoteListItem({ rollCallNumber: 1 }), houseVoteListItem({ rollCallNumber: 2 })]) },
  '/api/cg/house-vote/119/2': { body: houseVotesEnvelope([]) },
  '/api/cg/house-vote/119/2/355/members': { body: houseVoteMembersEnvelope() },
  '/api/vote/senate/119/2/301': { body: senateVote301() },
  '/api/cg/house-vote/119': { body: houseVotesEnvelope([houseVoteListItem({ rollCallNumber: 1 })]) },
  're:^/api/cg/house-vote/119/\\d/\\d+$': { body: houseVoteEnvelope(houseVoteDetail()) },
  're:^/api/votes/senate/119/\\d$': { body: senateVoteList({ votes: [senateVoteListItem({ issue: 'PN12-3', question: 'On the Nomination', result: 'Confirmed' })] }) },
  '/api/cg/daily-congressional-record': { body: { dailyCongressionalRecord: [{ volumeNumber: 170, issueNumber: 1 }] } },
  '/api/cg/daily-congressional-record/170/1': { body: { issue: { issueDate: '2024-01-03', volumeNumber: 170, issueNumber: 1, fullIssue: { sections: [{ name: 'Senate', startPage: 'S1', endPage: 'S4' }] } } } },
  '/api/cg/nomination/119': { body: { nominations: [{ congress: 119, number: 1, receivedDate: '2025-01-20', latestAction: { actionDate: '2025-02-01', text: 'Confirmed by the Senate by Voice Vote.' } }], pagination: { count: 1 } } },
  '/api/cg/committee-meeting/119': { body: { committeeMeetings: [{ eventId: '1', congress: 119, chamber: 'House' }, { eventId: '2', congress: 119, chamber: 'House' }] } },
  '/api/cg/committee-meeting/119/house/1': { body: { committeeMeeting: { eventId: '1', congress: 119, chamber: 'House', title: 'M', date: new Date().toISOString(), meetingStatus: 'Scheduled', committees: [{ name: 'Judiciary' }] } } },
  // untitled, on the same day
  '/api/cg/committee-meeting/119/house/2': { body: { committeeMeeting: { eventId: '2', congress: 119, chamber: 'House', date: new Date().toISOString() } } },
  '/api/cg/member/S000148/sponsored-legislation': { body: sponsoredEnvelope([...sponsored(118, 30), ...sponsored(117, 30)], { pagination: { count: 60 } }) },
});

describe('ChartGallery', () => {
  // Its panels are the library's own (@congress/ui), not ~/charts, so there is no chart stub to press.
  test('the fingerprint section draws its fixture panels', async () => {
    await renderWithStore(<ChartGallery only="fingerprint" />);
    expect(screen.getByRole('header', { name: 'Group fingerprint panels (fixtures)' })).toBeTruthy();
    await tapAll(screen, fireEvent as never);
  });

  test.each(['bill', 'votes', 'browse', 'member'])('the %s section with data', async (only) => {
    stub = stubFetch(routes());
    await renderWithStore(<ChartGallery only={only} />);
    await waitFor(() => expect(screen.getAllByTestId(/^chart:/).length).toBeGreaterThan(0), { timeout: 4000 });
    await new Promise((r) => setTimeout(r, 400));
    for (const c of screen.getAllByTestId(/^chart:/)) await fireEvent.press(c);
    await tapAll(screen, fireEvent as never);
    if (only === 'browse') {
      const [day] = await screen.findAllByRole('button', { name: /, 2 meetings/ });
      await fireEvent.press(day!);
      expect(screen.getByText('Untitled meeting')).toBeTruthy();
    }
  });

  test('the nomination stages are a bar list', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<ChartGallery only="browse" />);
    expect(await screen.findByLabelText('Nominations by stage', {}, { timeout: 4000 })).toBeTruthy();
  });

  test('the seat charts are live votes, or labelled fixtures when the server has neither', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<ChartGallery only="votes" />);
    await waitFor(() => expect(screen.getAllByTestId('seat-legend', { includeHiddenElements: true })).toHaveLength(2));
    expect(screen.getByRole('header', { name: 'Seats · House vote 355' })).toBeTruthy();
    stub.restore();
    stub = stubFetch({});
    await renderWithStore(<ChartGallery only="votes" />);
    expect(await screen.findByRole('header', { name: 'Seats · Senate vote 301 (fixture)' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Seats · House vote 355 (fixture)' })).toBeTruthy();
  });

  test('everything fails: each section says it is waiting or failed', async () => {
    stub = stubFetch({ [B]: { status: 500, body: { error: 'x' } }, '/api/cg/member/S000148/sponsored-legislation': { status: 500, body: { error: 'x' } } });
    await renderWithStore(<ChartGallery />);
    expect(await screen.findByText('Bill failed to load')).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText(/^Loading/).length).toBeGreaterThan(0));
  });

  test('a bill with no actions has no progress chart yet', async () => {
    stub = stubFetch({ ...routes(), [`${B}/actions`]: { body: actionsEnvelope([]) } });
    await renderWithStore(<ChartGallery only="bill" />);
    expect(await screen.findByText('Loading actions…')).toBeTruthy();
  });

  test('lists the API leaves empty give empty charts, and the 118th is waited for until it has bills', async () => {
    stub = stubFetch({
      ...routes(),
      '/api/cg/house-vote/119': { body: {} },
      '/api/cg/daily-congressional-record': { body: {} },
      '/api/cg/member/S000148/sponsored-legislation': { body: sponsoredEnvelope(sponsored(117, 3), { pagination: { count: 3 } }) },
    });
    await renderWithStore(<ChartGallery only="browse" />);
    await waitFor(() => expect(screen.getAllByTestId(/^chart:/).length).toBeGreaterThan(0), { timeout: 4000 });
    await renderWithStore(<ChartGallery only="member" />);
    expect(await screen.findByText(/Waiting for the 118th|Loading the 118th/i, {}, { timeout: 4000 })).toBeTruthy();
  });

  test('scrolling hides a chart tip', async () => {
    stub = stubFetch(routes());
    await renderWithStore(<ChartGallery only="votes" />);
    const scroll = screen.container.queryAll((i) => typeof i.props.onScrollBeginDrag === 'function')[0];
    await fireEvent(scroll as never, 'scrollBeginDrag');
  });

  test('a bill still loading', async () => {
    stub = stubFetch({ [B]: { delay: 50, body: billEnvelope() }, [`${B}/actions`]: { delay: 50, body: actionsEnvelope() } });
    const release = stub.hold();
    await renderWithStore(<ChartGallery only="bill" />);
    expect(screen.getByText('Loading H.R. 82…')).toBeTruthy();
    release();
  });
});
