import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, Linking, type ScaledSize } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { pressInAll, scrollAndRefresh, tapAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { CommitteeScreen, HearingScreen, MeetingScreen, PrintScreen, ReportScreen } from './CommitteeScreens';
import { BoundRecordScreen, CommunicationScreen, CrsScreen, DailyRecordScreen, RequirementScreen } from './RecordScreens';

jest.mock('~/charts', () => require('@congress/test-utils/fixtures/mobile-stubs').stubCharts(jest.requireActual('~/charts')));

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.restoreAllMocks();
});

const openBrowser = jest.spyOn(WebBrowser, 'openBrowserAsync');
const sweep = async () => {
  await pressInAll(screen, fireEvent as never);
  await scrollAndRefresh(screen, act);
  await tapAll(screen, fireEvent as never);
};
const url = 'https://api.congress.gov/v3/committee/house/hswm00?format=json';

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
  const window = (width: number, fontScale = 1) => jest.spyOn(Dimensions, 'get').mockReturnValue({ width, height: 900, scale: 2, fontScale } as ScaledSize);
  const openUrl = jest.spyOn(Linking, 'openURL');
  const headers = () => screen.getAllByRole('header').map((h) => h.props.children as unknown);
  const inOrder = (...names: string[]) => expect(headers().filter((h) => names.includes(h as string))).toEqual(names);
  const billUrl = 'https://api.congress.gov/v3/bill/119/hr/1?format=json';

  const R = '/api/cg/committee-report/119/hrpt/928';
  const report = (): StubRoutes => ({
    [R]: {
      body: {
        committeeReports: [
          { citation: 'H. Rept. 119-928', chamber: 'House', issueDate: '2025-05-01', congress: 119, title: 'A report', part: 1, isConferenceReport: true, associatedBill: [{ congress: 119, type: 'HR', number: '1', url: billUrl }], associatedTreaties: [{ congress: 118, number: 5 }], committees: [{ name: 'Ways and Means', url }] },
          { citation: 'H. Rept. 119-928', part: 2, committees: [{ name: 'Rules' }] },
        ],
      },
    },
    [`${R}/text`]: { body: { text: [{ formats: [{ type: 'PDF', url: 'https://www.congress.gov/u1' }, { type: 'Formatted Text', url: 'https://www.congress.gov/u2' }] }] } },
    '/api/cg/bill/119/hr/1': { body: { bill: { title: 'T' } } },
  });
  const showReport = () => renderWithStore(<ReportScreen congress={119} type="hrpt" number={928} />);

  test('a report with two parts: the band, the text, what it covers, each part', async () => {
    stub = stubFetch(report());
    const release = stub.hold();
    const { navigator } = await showReport();
    expect(screen.getByText('Loading report…')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Report' })).toBeTruthy();
    release();
    expect(await screen.findByText('House Report 119-928')).toBeTruthy();
    expect(await screen.findByText('T')).toBeTruthy();
    inOrder('Read it', 'Parts', 'At a glance', 'What it covers');
    const links = screen.getAllByRole('link', { name: /Read the text|Open the PDF/ });
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveProp('accessibilityHint', 'Opens outside the app');
    await fireEvent.press(links[0]!);
    expect(openUrl).toHaveBeenCalledWith('https://www.congress.gov/u2');
    expect(screen.getByText('Part 1')).toBeTruthy();
    expect(screen.getByText('Part 2')).toBeTruthy();
    expect(screen.getAllByText('Rules').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getAllByRole('link', { name: 'Ways and Means' }).at(-1)!);
    expect(navigator.push).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Open on congress.gov' }));
    expect(openBrowser).toHaveBeenCalledWith('https://www.congress.gov/congressional-report/119th-congress/house-report/928');
    await sweep();
  });

  test('"Read it" waits for the text list', async () => {
    stub = stubFetch(report());
    const release = stub.hold(`${R}/text`);
    await showReport();
    expect(await screen.findByRole('header', { name: 'Parts' })).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Read it' })).toBeNull();
    release();
    expect(await screen.findByRole('header', { name: 'Read it' })).toBeTruthy();
  });

  test('a report with no text and nothing else says so', async () => {
    stub = stubFetch({ [R]: { body: { committeeReports: [{}] } }, [`${R}/text`]: { body: {} } });
    await showReport();
    expect(await screen.findByText('No text has been published for this record yet.')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Parts' })).toBeNull();
    expect(screen.queryByRole('header', { name: 'What it covers' })).toBeNull();
  });

  test('a failed text list is tried again; a failed report too', async () => {
    let asked = 0;
    stub = stubFetch({ ...report(), [`${R}/text`]: () => (asked++ ? { body: {} } : { status: 500, body: { error: 'text down' } }) });
    const first = await showReport();
    expect(await screen.findByText('text down')).toBeTruthy();
    expect(screen.getByText('The text can’t be shown')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No text has been published for this record yet.')).toBeTruthy();
    await first.unmount();
    stub.restore();
    stub = stubFetch({ [R]: { status: 500, body: { error: 'reports down' } } });
    await showReport();
    expect(await screen.findByText('reports down')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  const P = '/api/cg/committee-print/119/house/62660';
  const print = (text: unknown): StubRoutes => ({
    [P]: { body: { committeePrint: [{ citation: '119-1', title: 'A print', chamber: 'House', number: '5', congress: 119, associatedBills: [{ congress: 119, type: 'HR', number: '1' }], committees: [{ name: 'Ways and Means', url }] }] } },
    [`${P}/text`]: { body: { text } },
    '/api/cg/committee-print/119': { body: { committeePrints: [{ jacketNumber: 62660, chamber: 'House' }, { jacketNumber: 7, chamber: 'Senate' }, { jacketNumber: 8, chamber: 'Joint' }] } },
    '/api/cg/committee-print/119/senate/7': { body: { committeePrint: [{ citation: '119-7', title: 'ANOTHER PRINT' }] } },
    '/api/cg/committee-print/119/joint/8': { body: { committeePrint: [{}] } },
  });

  test('a print: the text, other prints, related records; no congress.gov link', async () => {
    stub = stubFetch(print([{ type: 'PDF', url: 'https://www.congress.gov/u' }]));
    await renderWithStore(<PrintScreen congress={119} chamber="house" jacket={62660} />);
    expect(await screen.findByRole('header', { name: 'Other prints' })).toBeTruthy();
    inOrder('Read it', 'Other prints', 'At a glance', 'Related');
    expect(screen.getByText('Jacket 8')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open the PDF' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open on congress.gov' })).toBeNull();
    await sweep();
  });

  test('a print with no other prints and no text', async () => {
    stub = stubFetch({ ...print([]), '/api/cg/committee-print/119': { body: {} } });
    await renderWithStore(<PrintScreen congress={119} chamber="house" jacket={62660} />);
    expect(await screen.findByText('No text has been published for this record yet.')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Other prints' })).toBeNull();
  });

  const M = '/api/cg/committee-meeting/119/house/119640';
  const meeting = (over: object = {}): StubRoutes => ({
    [M]: {
      body: {
        committeeMeeting: {
          chamber: 'House',
          type: 'Hearing',
          title: 'A hearing',
          date: '2025-03-04T15:00:00Z',
          meetingStatus: 'Canceled',
          location: { room: '1100', building: 'Longworth', address: { city: 'DC' } },
          committees: [{ name: 'Ways and Means', url }],
          meetingDocuments: [{ url: 'https://x.gov/a.pdf', name: 'Doc A', documentType: 'Text', format: 'PDF', description: 'desc' }, { url: 'https://x.gov/b.pdf' }],
          videos: [{ url: 'https://youtube.com/watch' }],
          witnesses: [{ name: 'Jane', position: 'CEO', organization: 'Org' }, { name: 'Solo' }],
          ...over,
        },
      },
    },
  });
  const showMeeting = (chamber: 'house' | 'nochamber' = 'house') => renderWithStore(<MeetingScreen congress={119} chamber={chamber} id="119640" />);

  test('a canceled meeting: witnesses, documents and video, which open outside the app', async () => {
    stub = stubFetch(meeting());
    await showMeeting();
    expect(await screen.findByRole('header', { name: 'Witnesses' })).toBeTruthy();
    inOrder('Witnesses', 'Documents', 'Video', 'At a glance', 'Related');
    expect(screen.getAllByText(/canceled/i).length).toBeGreaterThan(0);
    for (const name of ['Doc A', 'Document', 'YouTube']) {
      expect(screen.getByRole('link', { name })).toHaveProp('accessibilityHint', 'Opens outside the app');
    }
    await fireEvent.press(screen.getByRole('link', { name: 'Doc A' }));
    expect(openBrowser).toHaveBeenCalledWith('https://x.gov/a.pdf');
    await fireEvent.press(screen.getByRole('link', { name: 'YouTube' }));
    expect(openUrl).toHaveBeenCalledWith('https://youtube.com/watch');
    expect(screen.getByRole('button', { name: 'Open on congress.gov' })).toBeTruthy();
    await sweep();
  });

  test('a meeting with no documents, video or witnesses says what is missing', async () => {
    stub = stubFetch(meeting({ meetingDocuments: [], videos: [], witnesses: [] }));
    await showMeeting();
    expect(await screen.findByText('No documents have been posted for this meeting.')).toBeTruthy();
    expect(screen.getByText('No video has been posted for this meeting.')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Witnesses' })).toBeNull();
  });

  test('a meeting with no chamber is called joint', async () => {
    stub = stubFetch({ '/api/cg/committee-meeting/119/nochamber/119640': { body: { committeeMeeting: { chamber: 'NoChamber' } } } });
    await showMeeting('nochamber');
    expect(await screen.findByText('Joint meeting')).toBeTruthy();
    // the source card's API path is in lower case
    expect(screen.queryByText(/NoChamber/)).toBeNull();
  });

  const H = '/api/cg/hearing/119/house/63596';
  const hearing = (over: object = {}): StubRoutes => ({
    [H]: { body: { hearing: { citation: 'H. Hrg. 119-1', chamber: 'House', title: 'A hearing', dates: [{ date: '2025-01-01' }], committees: [{ name: 'Ways and Means', url }], associatedMeeting: { eventId: '119640', url: 'https://api.congress.gov/v3/committee-meeting/119/house/119640?format=json' }, formats: [{ type: 'PDF', url: 'https://www.congress.gov/u' }], ...over } } },
  });
  const showHearing = () => renderWithStore(<HearingScreen congress={119} chamber="house" jacket={63596} />);

  test('a hearing lists its meeting’s witnesses; no congress.gov link', async () => {
    stub = stubFetch({ ...hearing(), ...meeting() });
    await showHearing();
    expect(await screen.findByRole('header', { name: 'Witnesses' })).toBeTruthy();
    inOrder('Read the transcript', 'Witnesses', 'At a glance', 'Related');
    expect(screen.getByText('Jane')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open on congress.gov' })).toBeNull();
    await sweep();
  });

  test('a hearing with no witnesses or transcript', async () => {
    stub = stubFetch(hearing({ associatedMeeting: undefined, formats: [] }));
    await showHearing();
    expect(await screen.findByText('No text has been published for this record yet.')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Witnesses' })).toBeNull();
  });

  test('witnesses that failed to load say so and are asked for again', async () => {
    let asked = 0;
    const found = meeting()[M]!;
    stub = stubFetch({ ...hearing(), [M]: () => (asked++ ? (found as never) : { status: 500, body: { error: 'meeting down' } }) });
    await showHearing();
    expect(await screen.findByText('The witnesses can’t be shown')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Jane')).toBeTruthy();
  });

  test.each([
    [320, 1],
    [390, 2],
    [820, 1.3],
    [1100, 1],
  ])('at %i wide and text size %f the four pages draw whole', async (width, fontScale) => {
    window(width, fontScale);
    stub = stubFetch({ ...report(), ...print([]), ...meeting(), ...hearing() });
    for (const [el, title] of [
      [<ReportScreen key="r" congress={119} type="hrpt" number={928} />, 'What it covers'],
      [<PrintScreen key="p" congress={119} chamber="house" jacket={62660} />, 'Other prints'],
      [<MeetingScreen key="m" congress={119} chamber="house" id="119640" />, 'Video'],
      [<HearingScreen key="h" congress={119} chamber="house" jacket={63596} />, 'Witnesses'],
    ] as const) {
      const r = await renderWithStore(el);
      expect(await screen.findByRole('header', { name: title })).toBeTruthy();
      expect(screen.getByRole('header', { name: 'At a glance' })).toBeTruthy();
      await r.unmount();
    }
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
