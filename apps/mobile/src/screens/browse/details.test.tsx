import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, type ScaledSize } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { houseVoteMembersEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { rollCall } from '@congress/test-utils/fixtures/senate';
import { AmendmentScreen } from './AmendmentScreen';
import { CommitteeScreen, HearingScreen, MeetingScreen, PrintScreen, ReportScreen } from './CommitteeScreens';
import { BoundRecordScreen, CommunicationScreen, CrsScreen, DailyRecordScreen, RequirementScreen } from './RecordScreens';
import { NominationScreen, TreatyScreen } from './SenateScreens';

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const openBrowser = jest.spyOn(WebBrowser, 'openBrowserAsync');
const wide = () => jest.spyOn(Dimensions, 'get').mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 } as ScaledSize);
const sweep = async () => {
  await pressInAll(screen, fireEvent as never);
  await scrollAndRefresh(screen, act);
  await tapAll(screen, fireEvent as never);
};
const url = 'https://api.congress.gov/v3/committee/house/hswm00?format=json';
const votes: StubRoutes = {
  're:^/api/vote/senate/': { body: rollCall() },
  're:^/api/cg/house-vote/.*/members$': { body: houseVoteMembersEnvelope() },
};

// ---------- amendment ----------

const AP = '/api/cg/amendment/119/hamdt/12';
const amendment = (over: object = {}) => ({
  amendment: {
    purpose: 'Strike section 5',
    description: 'A longer description',
    chamber: 'House',
    submittedDate: '2025-03-01T00:00:00Z',
    proposedDate: '2025-03-02',
    sponsors: [{ fullName: 'Rep. Smith [R-TX-1]', bioguideId: 'S000001' }],
    amendedBill: { congress: 119, type: 'HR', number: '1', title: 'One Big Beautiful Bill Act', url: 'https://api.congress.gov/v3/bill/119/hr/1?format=json' },
    latestAction: { actionDate: '2025-03-03', text: 'On agreeing to the amendment Agreed to by recorded vote.' },
    actions: { count: 1 },
    cosponsors: { count: 2 },
    amendmentsToAmendment: { count: 1 },
    textVersions: { count: 1 },
    ...over,
  },
});
const amendmentRoutes = (): StubRoutes => ({
  ...votes,
  [AP]: { delay: 20, body: amendment() },
  [`${AP}/actions`]: { body: { actions: [{ actionDate: '2025-03-03', text: 'Agreed to', recordedVotes: [{ chamber: 'House', congress: 119, rollNumber: 5, sessionNumber: 1, url: 'https://clerk.house.gov/x' }, { chamber: 'Senate', congress: 119, rollNumber: 6, sessionNumber: 1 }] }, { actionDate: '2025-03-02', text: 'Offered' }] } },
  [`${AP}/cosponsors`]: { body: { cosponsors: [{ bioguideId: 'C1', fullName: 'Rep. C [D-CA-1]', party: 'D', state: 'CA', district: 1, sponsorshipDate: '2025-03-02' }, { bioguideId: 'C2', firstName: 'D', lastName: 'E', party: 'R', sponsorshipWithdrawnDate: '2025-03-04' }] } },
  [`${AP}/amendments`]: { body: { amendments: [{ congress: 119, type: 'HAMDT', number: '13', description: 'Sub-amendment', latestAction: { actionDate: '2025-03-04', text: 'Rejected' } }, { congress: 119, type: 'HAMDT', number: '15' }] } },
  [`${AP}/text`]: { body: { textVersions: [{ type: 'Offered', date: '2025-03-01', formats: [{ type: 'PDF', url: 'https://www.congress.gov/x.pdf' }] }, {}] } },
});

describe('AmendmentScreen', () => {
  test('everything', async () => {
    stub = stubFetch(amendmentRoutes());
    const release = stub.hold();
    await renderWithStore(<AmendmentScreen congress={119} type="hamdt" number="12" />);
    expect(screen.getByText('Loading H.Amdt. 12…')).toBeTruthy();
    release();
    expect(await screen.findByText('Strike section 5')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Loading the roll call…')).toBeNull(), { timeout: 3000 });
    await sweep();
    // the roll-call breakdown toggles
    for (const b of screen.queryAllByText('How each member voted')) await fireEvent.press(b);
    await sweep();
  });

  test('tablet; demo key skips tallies; bare amendment; failures', async () => {
    wide();
    stub = stubFetch(amendmentRoutes());
    await renderWithStore(<AmendmentScreen congress={119} type="hamdt" number="12" />, { config: { demoKey: true } });
    await screen.findByText('Strike section 5');
    await sweep();
    stub.restore();
    stub = stubFetch({ [AP]: { body: amendment({ purpose: undefined, description: undefined, amendedBill: undefined, latestAction: undefined, actions: undefined, cosponsors: undefined, amendmentsToAmendment: undefined, textVersions: undefined, sponsors: undefined }) } });
    await renderWithStore(<AmendmentScreen congress={119} type="hamdt" number="12" />);
    await waitFor(() => expect(screen.queryByText(/^Loading/)).toBeNull());
    stub.restore();
    stub = stubFetch({ ...amendmentRoutes(), [`${AP}/actions`]: { status: 500, body: { error: 'x' } }, [`${AP}/cosponsors`]: { status: 500, body: { error: 'x' } }, [`${AP}/amendments`]: { status: 500, body: { error: 'x' } }, [`${AP}/text`]: { status: 500, body: { error: 'x' } } });
    await renderWithStore(<AmendmentScreen congress={119} type="hamdt" number="12" />);
    await screen.findByText('Strike section 5');
    stub.restore();
    stub = stubFetch({ [AP]: { status: 404, body: { error: 'nope' } } });
    await renderWithStore(<AmendmentScreen congress={119} type="hamdt" number="12" />);
    await waitFor(() => expect(screen.queryByText(/^Loading/)).toBeNull());
  });
});

describe('AmendmentScreen details', () => {
  const SU = '/api/cg/amendment/119/suamdt/12';

  test('an amendment type with no congress.gov page has no "Open on" link; an amended bill with no title shows only its number; empty lists draw no rows', async () => {
    stub = stubFetch({
      [SU]: { body: amendment({ amendedBill: { congress: 119, type: 'HR', number: '1', url: 'https://api.congress.gov/v3/bill/119/hr/1?format=json' }, actions: undefined, amendmentsToAmendment: undefined, cosponsors: { count: 1 }, textVersions: { count: 1 } }) },
      [`${SU}/cosponsors`]: { body: {} },
      [`${SU}/text`]: { body: {} },
    });
    await renderWithStore(<AmendmentScreen congress={119} type="suamdt" number="12" />);
    expect(await screen.findByText('Strike section 5')).toBeTruthy();
    expect(screen.queryByText(/Open on congress.gov/)).toBeNull();
    expect(screen.getAllByText('Amends').length).toBeGreaterThan(0);
    expect(screen.getAllByText('H.R. 1').length).toBeGreaterThan(0);
    expect(screen.getAllByText('H.R. 1')[0]).toHaveStyle({ textDecorationLine: 'underline' });
    expect(screen.queryByText('One Big Beautiful Bill Act')).toBeNull();
    await waitFor(() => expect(screen.queryByText(/^Loading/)).toBeNull());
    expect(screen.getByText('Text')).toBeTruthy();
    expect(screen.queryByText('Offered')).toBeNull();
  });
});

// ---------- committees ----------

const committee = (over: object = {}) => ({
  committee: {
    type: 'Standing',
    isCurrent: false,
    history: [
      { startDate: '2023-01-03', officialName: 'Committee on Ways and Means', establishingAuthority: 'H. Res. 5', committeeTypeCode: 'Standing' },
      { startDate: '2019-01-03', endDate: '2023-01-02', officialName: 'Ways and Means Committee' },
      { startDate: '1795-01-01', endDate: '2019-01-02', libraryOfCongressName: 'Ways and Means' },
    ],
    parent: { name: 'Parent', url: 'https://api.congress.gov/v3/committee/house/hspa00?format=json' },
    subcommittees: [{ systemCode: 'hswm01', name: 'Health', url: 'https://api.congress.gov/v3/committee/house/hswm01?format=json' }],
    bills: { count: 3 },
    reports: { count: 2 },
    nominations: { count: 1 },
    communications: { count: 1 },
    committeeWebsiteUrl: 'https://waysandmeans.house.gov',
    ...over,
  },
});
const C = '/api/cg/committee/house/hswm00';
const committeeRoutes = (): StubRoutes => ({
  [C]: { delay: 20, body: committee() },
  [`${C}/bills`]: { body: { 'committee-bills': { bills: [{ congress: 119, type: 'HR', number: 1 }, { congress: 119, type: 'S', number: 2 }] }, pagination: { count: 120 } } },
  [`${C}/reports`]: { body: { reports: [{ citation: 'H. Rept. 1', url: 'https://api.congress.gov/v3/committee-report/119/hrpt/1?format=json' }], pagination: { count: 1 } } },
  [`${C}/nominations`]: { body: { nominations: [{ number: 1, citation: 'PN1', congress: 119 }], pagination: { count: 1 } } },
  [`${C}/house-communication`]: { body: { houseCommunications: [{ number: 1, communicationType: { code: 'EC' }, congress: 119 }], pagination: { count: 1 } } },
  '/api/cg/bill/119/hr/1': { body: { bill: { title: 'T' } } },
  '/api/cg/bill/119/s/2': { body: { bill: { title: 'U' } } },
});

describe('CommitteeScreen', () => {
  const bare = { history: [], parent: undefined, subcommittees: [], bills: { count: 0 }, reports: { count: 0 }, nominations: { count: 0 }, communications: { count: 0 }, committeeWebsiteUrl: undefined, isCurrent: true };
  const window = (width: number, fontScale = 1) => jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 900, scale: 2, fontScale } as ScaledSize);
  const show = (props: Partial<{ tab: string; offset: number }> = {}) => renderWithStore(<CommitteeScreen chamber="house" code="hswm00" tab="" offset={0} {...props} />);

  test('the band, the counts, the records, the frames, the subcommittees and former names, in order', async () => {
    stub = stubFetch(committeeRoutes());
    const release = stub.hold();
    const { navigator } = await show();
    expect(screen.getByText('Loading committee…')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Committee' })).toBeTruthy();
    release();
    expect(await screen.findByRole('header', { name: 'Committee on Ways and Means' })).toBeTruthy();
    expect(screen.getByText('House subcommittee')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Parent committee: Parent' })).toBeTruthy();
    const headers = screen.getAllByRole('header').map((h) => h.props.children);
    const order = ['Before the committee', 'At a glance', 'Related', 'Subcommittees', 'Former names'];
    expect(headers.filter((h) => order.includes(h as string))).toEqual(order);
    expect(screen.getByText('Current and past.')).toBeTruthy();
    expect(screen.getByText('Newest first.')).toBeTruthy();
    expect(screen.getByText('Ways and Means')).toBeTruthy();
    await waitFor(() => expect(screen.getAllByTestId('collection-row').length).toBeGreaterThan(0));

    // tiles and tabs change the list in place, without a new screen
    for (const name of ['Bills referred: 3', 'Communications: 1', 'Nominations: 1', 'Reports: 2']) {
      expect(screen.getByRole('link', { name })).toBeTruthy();
    }
    await fireEvent.press(screen.getByRole('link', { name: 'Reports: 2' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/committee/house/hswm00?tab=reports', { scroll: false });
    await fireEvent.press(screen.getByTestId('tab-nominations'));
    expect(navigator.push).toHaveBeenLastCalledWith('/committee/house/hswm00?tab=nominations', { scroll: false });
    await fireEvent.press(screen.getByRole('link', { name: 'Older' }));
    expect(navigator.push).toHaveBeenLastCalledWith(expect.stringContaining('offset=50'), { scroll: false });

    await fireEvent.press(screen.getByRole('link', { name: 'Parent committee: Parent' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/committee/house/hspa00', undefined);
    await fireEvent.press(screen.getByRole('link', { name: 'Health' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/committee/house/hswm01', undefined);
    await fireEvent.press(screen.getByRole('link', { name: 'waysandmeans.house.gov' }));
    expect(openBrowser).toHaveBeenCalledWith('https://waysandmeans.house.gov');
    await sweep();
  });

  test.each(['reports', 'nominations', 'communications'])('the %s tab', async (tab) => {
    window(820);
    stub = stubFetch(committeeRoutes());
    await show({ tab });
    await waitFor(() => expect(screen.getAllByTestId('collection-row').length).toBeGreaterThan(0));
    // nominations come newest first from the API, and are not paged back from the end
    expect(screen.queryByText('Newest first.') !== null).toBe(tab !== 'nominations');
  });

  test.each([
    [320, 1],
    [390, 1.3],
    [390, 2],
    [820, 1],
    [820, 2],
    [1100, 1],
    [1100, 1.3],
  ])('at %i wide and text size %f the page draws whole', async (width, fontScale) => {
    window(width, fontScale);
    stub = stubFetch(committeeRoutes());
    await show({ tab: 'bills' });
    expect(await screen.findByRole('header', { name: 'Former names' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'At a glance' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Health' })).toBeTruthy();
  });

  test('a standing committee with no parent, website or records says so, with no tiles or tabs', async () => {
    stub = stubFetch({ [C]: { body: committee({ ...bare, history: [{ officialName: 'Committee on Ways and Means' }] }) } });
    await show();
    expect(await screen.findByRole('header', { name: 'Committee on Ways and Means' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Parent committee/ })).toBeNull();
    expect(screen.queryByTestId('tab-bills')).toBeNull();
    expect(screen.queryByRole('header', { name: 'Before the committee' })).toBeNull();
    expect(screen.queryByRole('header', { name: 'Subcommittees' })).toBeNull();
    expect(screen.queryByRole('header', { name: 'Former names' })).toBeNull();
  });

  test('a former name without dates, and a subcommittee with no page, are words', async () => {
    stub = stubFetch({ [C]: { body: committee({ ...bare, subcommittees: [{ systemCode: 'x', name: 'Unlinked' }], history: [{ officialName: 'Committee on Ways and Means' }, { officialName: 'Old name' }] }) } });
    await show();
    expect(await screen.findByText('Old name')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Unlinked' })).toBeNull();
    expect(screen.getByText('Unlinked')).toBeTruthy();
  });

  test('a failure offers to try again; a missing committee says so', async () => {
    let asked = 0;
    stub = stubFetch({ [C]: () => (asked++ ? { body: committee() } : { status: 500, body: { error: 'committees down' } }) });
    const failed = await show();
    expect(await screen.findByText('committees down')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('header', { name: 'Committee on Ways and Means' })).toBeTruthy();
    await failed.unmount();
    stub.restore();
    stub = stubFetch({ [C]: { body: {} } });
    await show();
    expect(await screen.findByText('Committee not found.')).toBeTruthy();
  });
});

describe('Report, Print, Meeting and Hearing screens', () => {
  test('report', async () => {
    const R = '/api/cg/committee-report/119/hrpt/106';
    stub = stubFetch({
      [R]: {
        body: {
          committeeReports: [
            { citation: 'H. Rept. 119-106', chamber: 'House', issueDate: '2025-05-01', sessionNumber: 1, title: 'A report', isConferenceReport: true, associatedBill: [{ congress: 119, type: 'HR', number: '1', url: 'https://api.congress.gov/v3/bill/119/hr/1?format=json' }], associatedTreaties: [{ congress: 118, number: 5, part: 'A', url: 'https://api.congress.gov/v3/treaty/118/5?format=json' }], committees: [{ name: 'Ways and Means', url }] },
            { citation: 'part 2' },
          ],
        },
      },
      [`${R}/text`]: { body: { text: [{ formats: [{ type: 'PDF', url: 'https://www.congress.gov/u1' }] }] } },
    });
    await renderWithStore(<ReportScreen congress={119} type="hrpt" number={106} />);
    expect(await screen.findByText('Conference report')).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText(/PDF/).length).toBeGreaterThan(0));
    await sweep();
    stub.restore();
    stub = stubFetch({ [R]: { body: { committeeReports: [{}] } }, [`${R}/text`]: { body: {} } });
    await renderWithStore(<ReportScreen congress={119} type="hrpt" number={106} />);
    await screen.findByText('No text has been published for this record yet.');
  });

  test('print', async () => {
    const P = '/api/cg/committee-print/119/house/48144';
    stub = stubFetch({ [P]: { body: { committeePrint: [{ citation: '119-1', title: 'A print', chamber: 'House', number: '5', associatedBills: [{ congress: 119, type: 'HR', number: '1' }], committees: [{ name: 'Ways and Means', url }] }] } }, [`${P}/text`]: { body: { text: [{ type: 'PDF', url: 'https://www.congress.gov/u' }] } } });
    await renderWithStore(<PrintScreen congress={119} chamber="house" jacket={48144} />);
    expect(await screen.findByText('A print')).toBeTruthy();
    await sweep();
  });

  test('meeting', async () => {
    const M = '/api/cg/committee-meeting/119/house/123';
    stub = stubFetch({
      [M]: {
        body: {
          committeeMeeting: {
            chamber: 'House',
            type: 'Hearing',
            title: 'A hearing',
            date: '2025-03-04T15:00:00Z',
            meetingStatus: 'Rescheduled',
            location: { room: '1100', building: 'Longworth', address: { city: 'DC' } },
            committees: [{ name: 'Ways and Means', url }],
            meetingDocuments: [{ url: 'https://x.gov/a.pdf', name: 'Doc A', documentType: 'Text', format: 'PDF', description: 'desc' }, { url: 'https://x.gov/b.pdf', documentType: 'Bill' }],
            videos: [{ url: 'https://youtube.com/watch' }],
            witnesses: [{ name: 'Jane', position: 'CEO', organization: 'Org' }, { name: 'Solo' }],
            hearingTranscript: [{ jacketNumber: 50, url: 'https://api.congress.gov/v3/hearing/119/house/50?format=json' }],
          },
        },
      },
      '/api/cg/committee-meeting/119/house/124': { body: { committeeMeeting: { chamber: 'House' } } },
    });
    await renderWithStore(<MeetingScreen congress={119} chamber="house" id="123" />);
    expect(await screen.findByText('Witnesses')).toBeTruthy();
    expect(screen.getByText('Documents')).toBeTruthy();
    await sweep();
    await renderWithStore(<MeetingScreen congress={119} chamber="house" id="124" />);
    await screen.findAllByText('Event 124');
  });

  test('a meeting document with nothing but a link is called "Document"', async () => {
    stub = stubFetch({ '/api/cg/committee-meeting/119/house/125': { body: { committeeMeeting: { chamber: 'House', title: 'Bare', meetingDocuments: [{ url: 'https://x.gov/c.pdf' }] } } } });
    await renderWithStore(<MeetingScreen congress={119} chamber="house" id="125" />);
    expect(await screen.findByText(/^Document(?!s)/)).toBeTruthy();
    expect(screen.queryByText(/PDF/)).toBeNull();
  });

  test('hearing', async () => {
    stub = stubFetch({
      '/api/cg/hearing/119/house/50': { body: { hearing: { citation: 'H. Hrg. 1', chamber: 'House', title: 'A hearing', part: '2', dates: [{ date: '2025-01-01' }], committees: [{ name: 'Ways and Means', url }], associatedMeeting: { eventId: '123', url: 'https://api.congress.gov/v3/committee-meeting/119/house/123?format=json' }, formats: [{ type: 'PDF', url: 'https://www.congress.gov/u' }] } } },
    });
    await renderWithStore(<HearingScreen congress={119} chamber="house" jacket={50} />);
    expect(await screen.findByText('A hearing')).toBeTruthy();
    await sweep();
  });
});

// ---------- records ----------

describe('Communication and Requirement screens', () => {
  const full = {
    communicationType: { code: 'EC', name: 'Executive Communication' },
    chamber: 'House',
    reportNature: 'A report on things',
    abstract: 'An abstract',
    submittingOfficial: 'Sec. Jones',
    submittingAgency: 'Dept. of Things',
    congressionalRecordDate: '2025-02-01',
    legalAuthority: '5 U.S.C. 1',
    isRulemaking: 'True',
    committees: [{ name: 'Ways and Means', url, referralDate: '2025-02-02', chamber: 'House' }],
    matchingRequirements: [{ number: 8070 }],
    houseDocument: [{ citation: 'H. Doc. 1', title: 'A doc' }],
  };
  test('communications, with and without an abstract', async () => {
    stub = stubFetch({ '/api/cg/house-communication/119/ec/7': { body: { houseCommunication: full } }, '/api/cg/senate-communication/119/pm/2': { body: { senateCommunication: {} } } });
    await renderWithStore(<CommunicationScreen prefix="house-communication" congress={119} type="ec" number={7} />);
    expect(await screen.findByText('An abstract')).toBeTruthy();
    expect(screen.getByText('Rulemaking')).toBeTruthy();
    await sweep();
    await renderWithStore(<CommunicationScreen prefix="senate-communication" congress={119} type="pm" number={2} />);
    await screen.findAllByText('PM 2');
  });

  test('a requirement and its matching communications', async () => {
    const Q = '/api/cg/house-requirement/8070';
    stub = stubFetch({
      [Q]: { body: { houseRequirement: { nature: 'Annual report', activeRecord: true, submittingOfficial: 'Sec.', submittingAgency: 'Dept', parentAgency: 'Dept', frequency: 'Annually', legalAuthority: '5 USC' } } },
      [`${Q}/matching-communications`]: { body: { matchingCommunications: [{ number: 1, congress: 119, communicationType: { code: 'EC' } }], pagination: { count: 4 } } },
      '/api/cg/house-requirement/1': { body: { houseRequirement: {} } },
      '/api/cg/house-requirement/1/matching-communications': { body: {} },
    });
    await renderWithStore(<RequirementScreen number={8070} offset={0} />);
    expect(await screen.findByText('Active')).toBeTruthy();
    await waitFor(() => expect(screen.getAllByTestId('collection-row').length).toBeGreaterThan(0));
    await sweep();
    await renderWithStore(<RequirementScreen number={1} offset={0} />);
    expect(await screen.findByText('Inactive')).toBeTruthy();
  });
});

describe('CrsScreen', () => {
  test('a full and a bare report', async () => {
    stub = stubFetch({
      '/api/cg/crsreport/R1': {
        body: {
          CRSReport: {
            id: 'R1',
            title: 'A report',
            contentType: 'Reports',
            status: 'Archived',
            publishDate: '2025-01-01',
            updateDate: '2025-02-01',
            currentVersion: 3,
            version: 1,
            summary: '<p>Summary</p>',
            authors: [{ author: 'A' }],
            topics: [{ topic: 'Taxes' }],
            formats: [{ url: 'https://crs.gov/x.pdf', format: 'PDF' }],
            relatedMaterials: [{ congress: 119, type: 'HR', number: 1, title: 'A bill', URL: 'https://api.congress.gov/v3/bill/119/hr/1?format=json' }],
          },
        },
      },
      '/api/cg/crsreport/R2': { body: { CRSReport: { version: 2 } } },
      '/api/cg/crsreport/R3': { body: { CRSReport: { summary: 'plain', contentType: 'Insight' } } },
    });
    await renderWithStore(<CrsScreen id="R1" />);
    expect(await screen.findByText('A report')).toBeTruthy();
    await sweep();
    await renderWithStore(<CrsScreen id="R2" />);
    await waitFor(() => expect(screen.queryByText('Loading R2…')).toBeNull());
    await renderWithStore(<CrsScreen id="R3" />);
    await screen.findByText('plain');
  });
});

describe('Congressional Record screens', () => {
  const D = '/api/cg/daily-congressional-record/170/5';
  test('an issue with sections, articles, paging and filters', async () => {
    stub = stubFetch({
      [D]: {
        body: {
          issue: {
            issueDate: '2024-01-03',
            congress: '118',
            sessionNumber: 2,
            fullIssue: {
              entireIssue: [{ type: 'PDF', url: 'https://x.gov/full.pdf' }, { type: 'Formatted Text', part: '1', url: 'https://x.gov/full.txt' }],
              sections: [{ name: 'Senate', startPage: 'S1', endPage: 'S10', text: [{ type: 'PDF', url: 'https://x.gov/s.pdf' }] }, { name: 'House', startPage: 'H1', endPage: 'H5' }],
            },
          },
        },
      },
      '/api/cg/daily-congressional-record/170/6': { body: { issue: { issueDate: '2024-01-04' } } },
      '/api/cg/daily-congressional-record/170/4': { body: { issue: { issueDate: '2024-01-02' } } },
      [`${D}/articles`]: {
        body: {
          articles: [
            { name: 'Senate', sectionArticles: [{ title: 'Remarks; Congressional Record Vol. 170, No. 5', startPage: 'S1', endPage: 'S2', text: [{ type: 'PDF', url: 'https://x.gov/a.pdf' }] }, { title: 'Other thing', startPage: 'S3' }] },
            { name: 'House', sectionArticles: [{ title: 'House remarks', startPage: 'H1' }] },
          ],
        },
      },
    });
    await renderWithStore(<DailyRecordScreen volume={170} issue={5} />);
    expect((await screen.findAllByText('Articles'))[0]).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText(/Other thing/).length).toBeGreaterThan(0));
    await fireEvent.changeText(screen.getByLabelText('Filter'), 'zzz');
    await fireEvent.changeText(screen.getByLabelText('Filter'), '');
    await sweep();
  });

  test('a section of a single page says "1 page", not "1 pages"', async () => {
    stub = stubFetch({
      '/api/cg/daily-congressional-record/170/7': { body: { issue: { issueDate: '2024-01-05', fullIssue: { sections: [{ name: 'Senate', startPage: 'S5', endPage: 'S5' }, { name: 'House', startPage: 'H1', endPage: 'H3' }] } } } },
      '/api/cg/daily-congressional-record/170/7/articles': { body: { articles: [] } },
    });
    await renderWithStore(<DailyRecordScreen volume={170} issue={7} />);
    expect(await screen.findByText(/ · 1 page$/)).toBeTruthy();
    expect(screen.getByText(/ · 3 pages$/)).toBeTruthy();
  });

  test('articles still loading say so under the issue', async () => {
    const I = '/api/cg/daily-congressional-record/170/8';
    stub = stubFetch({ [I]: { body: { issue: { issueDate: '2024-01-08' } } }, [`${I}/articles`]: { body: { articles: [] } } });
    const release = stub.hold(`${I}/articles`);
    await renderWithStore(<DailyRecordScreen volume={170} issue={8} />);
    await screen.findAllByText('Articles');
    expect(screen.getByText('Loading…')).toBeTruthy();
    await act(async () => release());
    await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull());
  });

  test('an empty issue; articles failing', async () => {
    stub = stubFetch({ '/api/cg/daily-congressional-record/170/1': { body: { issue: { issueDate: '2024-01-03' } } }, '/api/cg/daily-congressional-record/170/1/articles': { status: 500, body: { error: 'x' } }, '/api/cg/daily-congressional-record/170/2': { status: 404, body: { error: 'none' } } });
    await renderWithStore(<DailyRecordScreen volume={170} issue={1} />);
    await screen.findAllByText('Articles');
    await waitFor(() => expect(screen.queryByText('Loading…')).toBeNull(), { timeout: 3000 });
    stub.restore();
    stub = stubFetch({ '/api/cg/daily-congressional-record/170/1': { body: { issue: { issueDate: '2024-01-03' } } }, '/api/cg/daily-congressional-record/170/1/articles': { body: { articles: [] } } });
    await renderWithStore(<DailyRecordScreen volume={170} issue={1} />, { config: { demoKey: true } });
    await screen.findAllByText('Articles');
  });

  test('a bound record, sparse, and an empty day', async () => {
    const B = '/api/cg/bound-congressional-record/2024/1/3';
    stub = stubFetch({
      [B]: { body: { boundCongressionalRecord: [{ date: '2024-01-03', volumeNumber: 170, congress: '118', sessionNumber: 2, sections: [{ name: 'Senate', startPage: '1', endPage: '5', text: [{ type: 'PDF', url: 'https://x.gov/s.pdf' }] }, { name: 'Daily Digest', startPage: '6', endPage: '7' }], dailyDigest: { text: [{ type: 'PDF', url: 'https://x.gov/d.pdf' }] } }] } },
      '/api/cg/bound-congressional-record/2024/1/4': { body: { boundCongressionalRecord: [{ date: '2024-01-04', volumeNumber: 170 }] } },
      '/api/cg/bound-congressional-record/2024/1/5': { body: { boundCongressionalRecord: [] } },
    });
    await renderWithStore(<BoundRecordScreen year={2024} month={1} day={3} />);
    await screen.findByLabelText('Sections');
    await sweep();
    await renderWithStore(<BoundRecordScreen year={2024} month={1} day={4} />);
    await waitFor(() => expect(screen.queryByText('Loading bound Record…')).toBeNull());
    await renderWithStore(<BoundRecordScreen year={2024} month={1} day={5} />);
    await waitFor(() => expect(screen.queryByText('Loading bound Record…')).toBeNull());
  });
});

// ---------- senate ----------

describe('Nomination and Treaty screens', () => {
  const N = '/api/cg/nomination/119/1272-5';
  const nomination = (over: object = {}) => ({
    nomination: {
      number: 1272,
      citation: 'PN1272-5',
      description: 'Jane Roe, of Ohio, to be a Judge',
      receivedDate: '2025-01-10',
      authorityDate: '2025-01-09',
      isPrivileged: true,
      latestAction: { actionDate: '2025-03-01', text: 'Confirmed by the Senate by Yea-Nay Vote. 52 - 46. Record Vote Number: 274.' },
      nominationType: { isMilitary: false },
      nominees: [{ ordinal: 1, positionTitle: 'Judge', organization: 'Court', nomineeCount: 2 }, { ordinal: 2 }],
      actions: { count: 4 },
      committees: { count: 1 },
      ...over,
    },
  });
  test('a nomination with votes, nominees and actions', async () => {
    stub = stubFetch({
      ...votes,
      [N]: { delay: 20, body: nomination() },
      [`${N}/actions`]: { body: { actions: [{ actionDate: '2025-01-10', text: 'Received in the Senate and referred to the Committee on the Judiciary.' }, { actionDate: '2025-02-15', text: 'Reported favorably. Cloture invoked. Record Vote Number: 270.' }, { actionDate: '2025-03-01', text: 'Confirmed by the Senate. Record Vote Number: 274.' }] } },
      [`${N}/committees`]: { body: { committees: [{ name: 'Judiciary', url: 'https://api.congress.gov/v3/committee/senate/ssju00?format=json' }] } },
      [`${N}/hearings`]: { body: { hearings: [{ citation: 'S. Hrg. 1', date: '2025-02-01', jacketNumber: 50 }] } },
      [`${N}/1`]: { body: { nominees: [{ prefix: 'Hon.', firstName: 'Jane', lastName: 'Roe', state: 'OH', effectiveDate: '2025-03-02', predecessorName: 'John Doe' }, { firstName: 'Solo' }] } },
      [`${N}/2`]: { status: 500, body: { error: 'x' } },
    });
    const release = stub.hold();
    await renderWithStore(<NominationScreen congress={119} id="1272-5" />);
    expect(screen.getByText('Loading PN1272-5…')).toBeTruthy();
    release();
    expect(await screen.findByText('Nominees')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Loading the roll call…')).toBeNull(), { timeout: 3000 });
    await sweep();
    stub.restore();
    stub = stubFetch({ [N]: { body: nomination({ latestAction: { actionDate: '2025-02-01', text: 'Withdrawn by the President.' }, nominees: undefined, committees: undefined, actions: undefined }) } });
    await renderWithStore(<NominationScreen congress={119} id="1272-5" />);
    await screen.findAllByText('Withdrawn');
    stub.restore();
    stub = stubFetch({ [N]: { status: 500, body: { error: 'x' } } });
    await renderWithStore(<NominationScreen congress={119} id="1272-5" />);
    await waitFor(() => expect(screen.queryByText('Loading PN1272-5…')).toBeNull());
  });

  const T = '/api/cg/treaty/118/5';
  const treaty = (over: object = {}) => ({
    treaty: [
      {
        titles: [{ titleType: 'Formal Title', title: 'The Formal Title' }, { titleType: 'Short Title', title: 'The Short' }],
        transmittedDate: '2023-01-05',
        congressConsidered: 118,
        topic: 'Trade',
        oldNumberDisplayName: 'Ex. A',
        countriesParties: [{ name: 'France' }],
        actions: { count: 3 },
        parts: { count: 2, urls: ['https://api.congress.gov/v3/treaty/118/5/A?format=json', 'https://api.congress.gov/v3/treaty/118/5/B?format=json'] },
        indexTerms: [{ name: 'Tax' }],
        resolutionText: '<p>Resolved</p>'.repeat(100),
        relatedDocs: [{ citation: 'S. Rept. 1', title: 'Report', url: 'https://api.congress.gov/v3/committee-report/118/srpt/1?format=json' }],
        ...over,
      },
    ],
  });
  test('a treaty with parts, a long resolution and roll calls', async () => {
    stub = stubFetch({
      ...votes,
      [T]: { body: treaty() },
      [`${T}/actions`]: { body: { actions: [{ actionDate: '2023-02-01', text: 'Referred to the Committee on Foreign Relations.' }, { actionDate: '2023-03-01', text: 'Reported by Senator Smith. Record Vote Number: 12.' }] } },
      [`${T}/committees`]: { body: { treatyCommittees: [{ name: 'Foreign Relations', url: 'https://api.congress.gov/v3/committee/senate/ssfr00?format=json' }] } },
      [`${T}/A`]: { body: treaty({ resolutionText: 'short', titles: undefined }) },
      [`${T}/A/actions`]: { body: { actions: [] } },
    });
    await renderWithStore(<TreatyScreen congress={118} number={5} />);
    expect(await screen.findByText('Resolution of ratification')).toBeTruthy();
    await fireEvent.press(screen.getByText('Show all'));
    await fireEvent.press(screen.getByText('Show less'));
    await sweep();
    await renderWithStore(<TreatyScreen congress={118} number={5} suffix="A" />);
    await screen.findByText('Resolution of ratification');
    stub.restore();
    stub = stubFetch({ [T]: { status: 500, body: { error: 'x' } } });
    await renderWithStore(<TreatyScreen congress={118} number={5} />);
    await waitFor(() => expect(screen.queryByText(/^Loading/)).toBeNull());
  });
});

// ---------- the shared panels on their screens ----------

describe('the shared panels on their screens', () => {
  test('a nomination’s action text links by name, and a failed actions list is tried again', async () => {
    const N = '/api/cg/nomination/119/1272-5';
    const routes = (actions: object) => ({
      ...votes,
      [N]: { body: { nomination: { number: 1272, citation: 'PN1272-5', description: 'Jane Roe', actions: { count: 1 } } } },
      [`${N}/actions`]: actions,
    });
    stub = stubFetch(routes({ status: 500, body: { error: 'actions are down' } }) as StubRoutes);
    const { navigator } = await renderWithStore(<NominationScreen congress={119} id="1272-5" />);
    expect((await screen.findAllByText('actions are down')).length).toBeGreaterThan(0);
    stub.restore();
    stub = stubFetch(routes({ body: { actions: [{ actionDate: '2025-02-15', text: 'Placed with H.R. 12 on the calendar.' }] } }) as StubRoutes);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Try again' })[0]!);
    await fireEvent.press(await screen.findByRole('link', { name: 'H.R. 12' }));
    expect(navigator.push).toHaveBeenCalledWith('/bill/119/hr/12', undefined);
  });
});
