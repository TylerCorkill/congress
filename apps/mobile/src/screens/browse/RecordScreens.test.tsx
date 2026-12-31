import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { Dimensions, StyleSheet } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { pressInAll } from '@congress/test-utils/fixtures/mobile-helpers';
import { BoundRecordScreen, CommunicationScreen, CrsScreen, DailyRecordScreen, RequirementScreen } from './RecordScreens';

const initial = Dimensions.get('window');
let stub: FetchStub;
afterEach(async () => {
  jest.useRealTimers();
  stub?.restore();
  await act(() => Dimensions.set({ window: initial }));
  jest.clearAllMocks();
});

const size = (width: number, fontScale = 1) => act(() => Dimensions.set({ window: { width, height: 900, scale: 2, fontScale } }));
const opened = () => jest.mocked(WebBrowser.openBrowserAsync).mock.calls.map((c) => c[0]);
const flat = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;

// ---------- the Daily Record ----------

const D = '/api/cg/daily-congressional-record/172/188';
const many = (name: string, from: string, n: number) => ({
  name,
  sectionArticles: Array.from({ length: n }, (_, i) => ({
    title: i ? `${name} item ${i + 1}` : `Consideration of H.R. 1 by the ${name}; Congressional Record Vol. 172, No. 188`,
    startPage: `${from}${i + 1}`,
    text: [{ type: 'PDF', url: `https://x.gov/${from}${i}.pdf` }],
  })),
});
const issue = {
  issue: {
    issueDate: '2026-12-10',
    congress: 119,
    sessionNumber: 2,
    fullIssue: {
      articles: { count: 244 },
      entireIssue: [{ type: 'PDF', url: 'https://x.gov/full.pdf' }],
      sections: [{ name: 'Senate Section', startPage: 'S1', endPage: 'S240', text: [{ type: 'PDF', url: 'https://x.gov/s.pdf' }] }],
    },
  },
};
const two = [many('Senate Section', 'S', 200), many('House Section', 'H', 44)];
const routes = (body: unknown = issue, list: unknown = { articles: two }, status = 200): StubRoutes => ({
  [D]: { body },
  [`${D}/articles`]: { status, body: list },
  '/api/cg/daily-congressional-record/172/189': { body: issue },
});
const daily = async (r: StubRoutes = routes(), demoKey = false) => {
  stub = stubFetch(r);
  return renderWithStore(<DailyRecordScreen volume={172} issue={188} />, { config: { demoKey } });
};
const rows = () => screen.queryAllByTestId('article-row');
const line = (text: string) => screen.findByText(text);
// Each batch is asked for once the one before it is drawn, so they are run a turn at a time.
const batches = async (n: number) => {
  for (let i = 0; i < n; i++) await act(() => jest.advanceTimersToNextTimer());
};

describe('DailyRecordScreen', () => {
  test('the band, tiles, full issue and files, with 24 articles until all are asked for', async () => {
    const { navigator } = await daily();
    expect(await line('Showing 24 of 244 articles')).toBeTruthy();
    expect(screen.getByRole('header', { name: /December 10, 2026/ })).toBeTruthy();
    expect(screen.getByText('Congressional Record, Volume 172, No. 188')).toBeTruthy();
    expect(screen.getByText('244 articles, 119th Congress, second session')).toBeTruthy();
    expect(screen.getByLabelText('Senate pages: 240')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Open the full issue, PDF' }));
    await fireEvent.press(screen.getByRole('link', { name: 'PDF, Senate' }));
    await fireEvent.press(screen.getByRole('link', { name: 'PDF, Consideration of H.R. 1 by the Senate Section' }));
    expect(opened()).toEqual(['https://x.gov/full.pdf', 'https://x.gov/s.pdf', 'https://x.gov/S0.pdf']);
    // bill numbers in titles, and the issues beside this one, open in the app
    await fireEvent.press(screen.getAllByRole('link', { name: 'H.R. 1' })[0]!);
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/119/hr/1', undefined);
    await fireEvent.press(screen.getByRole('link', { name: 'Previous issue' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/daily-congressional-record/172/187', undefined);
    expect(await screen.findByRole('link', { name: 'Next issue' })).toBeTruthy();
    expect(rows()).toHaveLength(24);
    // pressed states draw
    await pressInAll(screen, fireEvent as never);
  });

  test('every file link and choice is at least 44 points, and each file link says it leaves the app', async () => {
    await daily();
    await line('Showing 24 of 244 articles');
    const files = screen.getAllByRole('link', { name: /^PDF, / });
    expect(files.length).toBe(25);
    for (const link of files) {
      expect(link.props.accessibilityHint).toBe('Opens outside the app');
      expect(flat(link).minHeight).toBeGreaterThanOrEqual(44);
      expect(flat(link).minWidth).toBeGreaterThanOrEqual(44);
    }
    for (const radio of screen.getAllByRole('radio')) expect(flat(radio).minHeight).toBeGreaterThanOrEqual(44);
  });

  test('"Show all" draws the rest a batch at a time, down to the last; a new section or search starts over', async () => {
    await daily();
    await line('Showing 24 of 244 articles');
    jest.useFakeTimers();
    await fireEvent.press(screen.getByRole('button', { name: 'Show all 244' }));
    expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull();
    // the first 50 more come on the next turn, not all 220 at once
    await act(() => jest.advanceTimersToNextTimer());
    expect(rows()).toHaveLength(74);
    await batches(4);
    expect(rows()).toHaveLength(244);
    expect(screen.getByText('House Section item 44')).toBeTruthy();
    jest.useRealTimers();
    await fireEvent.press(screen.getByRole('radio', { name: 'House' }));
    expect(screen.getByText('44 matches')).toBeTruthy();
    expect(rows()).toHaveLength(24);
    await fireEvent.press(screen.getByRole('button', { name: 'Show all 44' }));
    await waitFor(() => expect(rows()).toHaveLength(44));
    await fireEvent.changeText(screen.getByLabelText('Search titles'), 'item 4');
    expect(screen.getByText('6 matches')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Search titles'), 'item');
    expect(screen.getByText('43 matches')).toBeTruthy();
    expect(rows()).toHaveLength(24);
    await fireEvent.changeText(screen.getByLabelText('Search titles'), 'zebra');
    expect(screen.getByText('Nothing matches. Try a shorter word.')).toBeTruthy();
    expect(rows()).toHaveLength(0);
  });

  test('the last of 2,000 articles can be reached, and there is a note when there are more', async () => {
    const list = [many('Senate Section', 'S', 250)];
    await daily(routes(issue, { articles: list, pagination: { next: 'more' } }));
    await line('Showing 24 of 2,000 articles');
    expect(screen.getByText('Showing the first 2,000')).toBeTruthy();
    // one part only: no choice to make
    expect(screen.queryByRole('radio')).toBeNull();
    jest.useFakeTimers();
    await fireEvent.press(screen.getByRole('button', { name: 'Show all 2,000' }));
    await act(() => jest.advanceTimersToNextTimer());
    expect(rows()).toHaveLength(74);
    await batches(39);
    jest.useRealTimers();
    expect(rows()).toHaveLength(2000);
  }, 60000);

  test('loading articles says so under the issue; a pull loads again', async () => {
    stub = stubFetch(routes(issue, { articles: [] }));
    const release = stub.hold(`${D}/articles`);
    await renderWithStore(<DailyRecordScreen volume={172} issue={188} />);
    expect(await screen.findByText('Loading articles…')).toBeTruthy();
    expect(screen.getByLabelText('Senate pages: 240')).toBeTruthy();
    await act(async () => release());
    expect(await screen.findByText('No articles have been published for this issue.')).toBeTruthy();
  });

  test('an issue with no articles has no search, choice, "Show all" or files', async () => {
    await daily(routes({ issue: { issueDate: '2026-12-10' } }, { articles: [] }), true);
    expect(await screen.findByText('No articles have been published for this issue.')).toBeTruthy();
    expect(screen.queryByLabelText('Search titles')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('button', { name: /Show all|full issue/ })).toBeNull();
    expect(screen.queryByRole('header', { name: 'Files' })).toBeNull();
  });

  test('when the articles fail, the rest stays and they can be tried again', async () => {
    await daily(routes(issue, { error: 'Upstream is down' }, 500));
    expect(await screen.findByText('Upstream is down')).toBeTruthy();
    expect(screen.getByLabelText('Senate pages: 240')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Files' })).toBeTruthy();
    const calls = stub.callsTo(`${D}/articles`).length;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(stub.callsTo(`${D}/articles`).length).toBeGreaterThan(calls));
  });

  test('loading and not found are headed by the issue; the first issue has no "Previous"', async () => {
    stub = stubFetch({ [D]: { status: 404, body: { error: 'none' } }, [`${D}/articles`]: { status: 404, body: { error: 'none' } }, '/api/cg/daily-congressional-record/172/189': { status: 404, body: {} } });
    await renderWithStore(<DailyRecordScreen volume={172} issue={188} />);
    expect(screen.getByRole('header', { name: 'Volume 172, No. 188' })).toBeTruthy();
    stub.restore();
    stub = stubFetch({ '/api/cg/daily-congressional-record/172/1': { body: issue }, '/api/cg/daily-congressional-record/172/1/articles': { body: { articles: [] } }, '/api/cg/daily-congressional-record/172/2': { status: 404, body: {} } });
    await renderWithStore(<DailyRecordScreen volume={172} issue={1} />);
    await screen.findByText('No articles have been published for this issue.');
    expect(screen.queryByRole('link', { name: 'Previous issue' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Next issue' })).toBeNull();
  });

  test.each([320, 390, 820, 1100])('%i wide, at text sizes 1, 1.3 and 2', async (width) => {
    for (const scale of [1, 1.3, 2]) {
      await size(width, scale);
      const view = await daily();
      await line('Showing 24 of 244 articles');
      const stacked = width < 700 || scale >= 1.5;
      expect(flat(rows()[0]!).flexDirection).toBe(stacked ? 'column' : 'row');
      await view.unmount();
      stub.restore();
    }
  });
});

// ---------- the Bound Record ----------

const B = '/api/cg/bound-congressional-record/1947/3/17';
const bound = {
  boundCongressionalRecord: [
    {
      date: '1947-03-17',
      volumeNumber: 93,
      congress: '80',
      sessionNumber: 1,
      sections: [
        { name: 'Senate', startPage: '2143', endPage: '2192', text: [{ type: 'PDF', url: 'https://x.gov/s.pdf' }] },
        { name: 'House', startPage: '2193', endPage: '2250' },
        { name: 'Extensions of Remarks', startPage: 'A1', endPage: 'A9', text: [{ type: 'PDF', url: 'https://x.gov/e1.pdf' }, { type: 'PDF', url: 'https://x.gov/e2.pdf' }] },
      ],
    },
  ],
};
const boundRoutes = (body: unknown = bound): StubRoutes => ({
  [B]: { body },
  '/api/cg/bound-congressional-record/1947/3/18': { body: bound },
  '/api/cg/bound-congressional-record/1947/3/16': { body: { boundCongressionalRecord: [] } },
  '/api/cg/bound-congressional-record/1947/3/15': { body: { boundCongressionalRecord: [] } },
  '/api/cg/bound-congressional-record/1947/3/14': { body: bound },
});
const day = async (r: StubRoutes = boundRoutes(), demoKey = false) => {
  stub = stubFetch(r);
  return renderWithStore(<BoundRecordScreen year={1947} month={3} day={17} />, { config: { demoKey } });
};

describe('BoundRecordScreen', () => {
  test('the band, the parts with their files, "At a glance" and "Nearby"', async () => {
    const { navigator } = await day();
    expect(await screen.findByRole('header', { name: 'What the volume holds' })).toBeTruthy();
    expect(screen.getByRole('header', { name: /March 17, 1947/ })).toBeTruthy();
    expect(screen.getByText('Congressional Record, Volume 93')).toBeTruthy();
    expect(screen.getByText('80th Congress, first session')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'At a glance' })).toBeTruthy();
    // a part with one PDF opens by its name; with more, by each file
    await fireEvent.press(screen.getByRole('link', { name: 'Senate' }));
    expect(screen.queryByRole('link', { name: 'House' })).toBeNull();
    await fireEvent.press(screen.getByRole('link', { name: 'PDF 2, Extensions of Remarks' }));
    expect(opened()).toEqual(['https://x.gov/s.pdf', 'https://x.gov/e2.pdf']);
    for (const link of screen.getAllByRole('link', { name: /^(Senate|PDF \d, .+)$/ })) {
      expect(link.props.accessibilityHint).toBe('Opens outside the app');
      expect(flat(link).minHeight).toBeGreaterThanOrEqual(44);
    }
    await fireEvent.press(await screen.findByRole('link', { name: /March 18, 1947/ }));
    expect(navigator.push).toHaveBeenLastCalledWith('/bound-congressional-record/1947/3/18', undefined);
    await fireEvent.press(screen.getByRole('link', { name: 'All bound volumes' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/browse/bound-record', undefined);
  });

  test.each([320, 390, 820, 1100])('%i wide, at text sizes 1, 1.3 and 2', async (width) => {
    for (const scale of [1, 1.3, 2]) {
      await size(width, scale);
      const view = await day(boundRoutes(), true);
      await screen.findByRole('header', { name: 'What the volume holds' });
      expect(screen.getByRole('link', { name: 'All bound volumes' })).toBeTruthy();
      await view.unmount();
      stub.restore();
    }
  });

  test('a day with no sections; no record for the date; loading', async () => {
    await day(boundRoutes({ boundCongressionalRecord: [{ date: '1947-03-17', volumeNumber: 93 }] }), true);
    expect(await screen.findByText('No sections have been published for this day yet.')).toBeTruthy();
    stub.restore();
    await day(boundRoutes({ boundCongressionalRecord: [] }), true);
    expect(await screen.findByText('No bound Record for that date.')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Bound Record' })).toBeTruthy();
  });
});

// ---------- communications ----------

/** Every link is at least 44 points tall, by its height or its hitSlop around a line of text. */
const linksAreTall = () => {
  const links = screen.getAllByRole('link');
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) {
    const tall = Number(flat(link).minHeight ?? 0) >= 44 || Number(link.props.hitSlop ?? 0) >= 10;
    if (!tall) expect(link.props.style ?? link.props).toBe('at least 44 points tall');
  }
};

const C = '/api/cg/house-communication/119/ec';
const comm = {
  communicationType: { code: 'EC' },
  chamber: 'House',
  reportNature: 'A report on things',
  abstract: 'An abstract',
  submittingOfficial: 'Sec. Jones',
  submittingAgency: 'Dept. of Things',
  congressionalRecordDate: '2025-02-01',
  isRulemaking: 'True',
  committees: [{ name: 'Ways and Means', url: 'https://api.congress.gov/v3/committee/house/hswm00?format=json', referralDate: '2025-02-02' }],
  matchingRequirements: [{ number: 8070 }],
  houseDocument: [{ citation: 'H. Doc. 1', title: 'A doc' }],
};
const volume = { body: { dailyCongressionalRecord: [{ issueDate: '2025-02-01T05:00:00Z', issueNumber: 22 }] } };

describe('CommunicationScreen', () => {
  test('the band, the official text, the records and the frames', async () => {
    stub = stubFetch({
      [`${C}/7`]: { body: { houseCommunication: comm } },
      [`${C}/8`]: { body: { houseCommunication: { ...comm, reportNature: 'Another', matchingRequirements: [] } } },
      [`${C}/6`]: { status: 404, body: {} },
      [`${C}/9`]: { status: 404, body: {} },
      '/api/cg/daily-congressional-record/171': volume,
    });
    const { navigator } = await renderWithStore(<CommunicationScreen prefix="house-communication" congress={119} type="ec" number={7} />);
    expect(await screen.findByText('House communication EC-7')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'A report on things' })).toBeTruthy();
    expect(screen.getByText('From Dept. of Things. Received February 1, 2025. Rulemaking.')).toBeTruthy();
    expect(screen.getByText('An abstract')).toBeTruthy();
    expect(screen.getByText('H. Doc. 1 · A doc')).toBeTruthy();
    expect(await screen.findByRole('header', { name: 'Received the same day' })).toBeTruthy();
    expect(await screen.findByRole('header', { name: 'In the Record' })).toBeTruthy();
    for (const name of ['What it says', 'Reporting requirement', 'House documents', 'At a glance']) expect(screen.getByRole('header', { name })).toBeTruthy();
    linksAreTall();
    await fireEvent.press(screen.getByRole('link', { name: 'Requirement 8070' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/house-requirement/8070', undefined);
    await fireEvent.press(screen.getByRole('link', { name: 'February 1 issue' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/daily-congressional-record/171/22', undefined);
    await fireEvent.press(screen.getByRole('link', { name: 'All House communications' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/browse/house-communications', undefined);
  });

  test('a Senate one with no reportNature, abstract or anything else', async () => {
    stub = stubFetch({ '/api/cg/senate-communication/119/pm/2': { body: { senateCommunication: {} } } });
    await renderWithStore(<CommunicationScreen prefix="senate-communication" congress={119} type="pm" number={2} />, { config: { demoKey: true } });
    expect(await screen.findByText('Senate communication PM-2')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'PM-2' })).toBeTruthy();
    expect(screen.getByText('congress.gov has no abstract for this communication.')).toBeTruthy();
    for (const name of ['Reporting requirement', 'House documents', 'Received the same day', 'In the Record']) expect(screen.queryByRole('header', { name })).toBeNull();
  });

  test('loading, then not found', async () => {
    stub = stubFetch({ [`${C}/7`]: { status: 404, body: { error: 'none' } } });
    const release = stub.hold();
    await renderWithStore(<CommunicationScreen prefix="house-communication" congress={119} type="ec" number={7} />);
    expect(screen.getByText('Loading communication…')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Communication' })).toBeTruthy();
    await act(async () => release());
    await waitFor(() => expect(screen.queryByText('Loading communication…')).toBeNull());
    expect(screen.getByRole('header', { name: 'Communication' })).toBeTruthy();
  });
});

// ---------- reporting requirements ----------

const Q = '/api/cg/house-requirement/8070';
const requirement = { nature: 'Annual report', activeRecord: true, submittingOfficial: 'Sec.', submittingAgency: 'Dept', frequency: 'Annually', legalAuthority: '5 USC' };
// The list is asked for once for its total, then for the page, oldest first.
const matched = (total: number) => ({
  matchingCommunications: Array.from({ length: Math.min(total, 50) }, (_, i) => ({ number: i + 1, congress: 119, communicationType: { code: 'EC' } })),
  pagination: { count: total },
});
const req = async (total: number, offset = 0, extra: object = {}) => {
  stub = stubFetch({ [Q]: { body: { houseRequirement: { ...requirement, matchingCommunications: { count: total }, ...extra } } }, [`${Q}/matching-communications`]: { body: matched(total) } });
  return renderWithStore(<RequirementScreen number={8070} offset={offset} />, { config: { demoKey: true } });
};

describe('RequirementScreen', () => {
  test('no matches', async () => {
    await req(0);
    expect(await screen.findByText('No communications have been matched to this requirement.')).toBeTruthy();
    expect(screen.getByText('House requirement 8070')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Annual report' })).toBeTruthy();
    for (const name of ['Matched communications', 'At a glance']) expect(screen.getByRole('header', { name })).toBeTruthy();
    expect(screen.queryByText(/^Page /)).toBeNull();
    linksAreTall();
  });

  test('one match', async () => {
    const { navigator } = await req(1);
    await waitFor(() => expect(screen.getAllByTestId('collection-row')).toHaveLength(1));
    expect(screen.getByText(/1 communication/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'All House communications' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/browse/house-communications', undefined);
  });

  test('many matches are paged on the same screen', async () => {
    const { navigator } = await req(120);
    await waitFor(() => expect(screen.getAllByTestId('collection-row')).toHaveLength(50));
    expect(screen.getByText('Page 1 of 3')).toBeTruthy();
    linksAreTall();
    await fireEvent.press(screen.getByRole('link', { name: 'Older' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/house-requirement/8070?offset=50', { scroll: false });
  });

  test('past the last page it says so and leads back', async () => {
    const { navigator } = await req(1, 50);
    expect(await screen.findByText('There are no communications on this page.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Newer' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/house-requirement/8070', { scroll: false });
  });

  test('a list that fails can be tried again; loading', async () => {
    stub = stubFetch({ [Q]: { body: { houseRequirement: {} } }, [`${Q}/matching-communications`]: { status: 500, body: { error: 'Upstream is down' } } });
    const release = stub.hold(Q);
    await renderWithStore(<RequirementScreen number={8070} offset={0} />);
    expect(screen.getByText('Loading requirement…')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Requirement 8070' })).toBeTruthy();
    await act(async () => release());
    expect(await screen.findByText('Upstream is down')).toBeTruthy();
    const calls = stub.callsTo(`${Q}/matching-communications`).length;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(stub.callsTo(`${Q}/matching-communications`).length).toBeGreaterThan(calls));
  });
});

// ---------- research reports ----------

const report = {
  id: 'R1',
  title: 'A report on reports',
  contentType: 'Reports',
  status: 'Archived',
  publishDate: '2025-01-01',
  summary: '<p>What it found</p>',
  authors: [{ author: 'A. Writer' }],
  topics: [{ topic: 'Taxes' }],
  formats: [
    { url: 'https://crs.gov/x.pdf', format: 'PDF' },
    { url: 'https://crs.gov/x.html', format: 'HTML' },
  ],
  relatedMaterials: [
    { congress: 119, type: 'HR', number: 1, title: 'A bill', URL: 'https://api.congress.gov/v3/bill/119/hr/1?format=json' },
    { type: 'Public Law', number: '119-1' },
  ],
};

describe('CrsScreen', () => {
  test('the band, the buttons, the summary, what it is about and the other reports', async () => {
    stub = stubFetch({
      '/api/cg/crsreport/R1': { body: { CRSReport: report } },
      '/api/cg/crsreport': { body: { CRSReports: [{ id: 'R1' }, { id: 'R2', title: 'Another report', contentType: 'Reports', status: 'Active', publishDate: '2025-01-02' }] } },
    });
    const { navigator } = await renderWithStore(<CrsScreen id="R1" />);
    expect(await screen.findByRole('header', { name: 'A report on reports' })).toBeTruthy();
    expect(screen.getByText('CRS Report R1')).toBeTruthy();
    expect(screen.getByText('Published January 1, 2025 · Archived')).toBeTruthy();
    expect(screen.getByText('What it found')).toBeTruthy();
    expect(screen.getByText('Taxes')).toBeTruthy();
    expect(await screen.findByRole('header', { name: 'Other reports' })).toBeTruthy();
    for (const name of ['Read it', 'Summary', 'Topics', 'Related legislation', 'Laws', 'At a glance']) expect(screen.getByRole('header', { name })).toBeTruthy();
    linksAreTall();
    await fireEvent.press(screen.getByRole('button', { name: 'Read the report' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Open the PDF' }));
    expect(opened()).toEqual(['https://crs.gov/x.html', 'https://crs.gov/x.pdf']);
    expect(screen.getByRole('button', { name: 'Open the PDF' }).props.accessibilityHint).toBe('Opens outside the app');
    await fireEvent.press(screen.getByRole('link', { name: 'H.R. 1' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/119/hr/1', undefined);
    await fireEvent.press(screen.getByRole('link', { name: 'Another report' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/crsreport/R2');
    await fireEvent.press(screen.getByRole('link', { name: 'All CRS reports' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/browse/crs', undefined);
  });

  test('a plain summary; and with nothing published it says so', async () => {
    stub = stubFetch({ '/api/cg/crsreport/R3': { body: { CRSReport: { summary: 'plain words' } } }, '/api/cg/crsreport/R4': { body: { CRSReport: {} } } });
    const view = await renderWithStore(<CrsScreen id="R3" />, { config: { demoKey: true } });
    expect(await screen.findByText('plain words')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Other reports' })).toBeNull();
    await view.unmount();
    await renderWithStore(<CrsScreen id="R4" />, { config: { demoKey: true } });
    expect(await screen.findByText('No documents have been published for this record yet.')).toBeTruthy();
    for (const name of ['Summary', 'Topics', 'Laws']) expect(screen.queryByRole('header', { name })).toBeNull();
  });

  test('loading and not found are headed by the report number', async () => {
    stub = stubFetch({ '/api/cg/crsreport/R9': { status: 404, body: { error: 'none' } } });
    const release = stub.hold();
    await renderWithStore(<CrsScreen id="R9" />);
    expect(screen.getByText('Loading R9…')).toBeTruthy();
    await act(async () => release());
    await waitFor(() => expect(screen.queryByText('Loading R9…')).toBeNull());
    expect(screen.getByRole('header', { name: 'R9' })).toBeTruthy();
  });
});

describe('the report, communication and requirement pages at every size', () => {
  test.each([320, 390, 820, 1100])('%i wide, at text sizes 1, 1.3 and 2', async (width) => {
    for (const scale of [1, 1.3, 2]) {
      await size(width, scale);
      stub = stubFetch({
        '/api/cg/crsreport/R1': { body: { CRSReport: report } },
        [`${C}/7`]: { body: { houseCommunication: comm } },
        [Q]: { body: { houseRequirement: requirement } },
        [`${Q}/matching-communications`]: { body: matched(120) },
      });
      for (const [page, last] of [
        [<CrsScreen key="r" id="R1" />, 'All CRS reports'],
        [<CommunicationScreen key="c" prefix="house-communication" congress={119} type="ec" number={7} />, 'All House communications'],
        [<RequirementScreen key="q" number={8070} offset={0} />, 'Older'],
      ] as const) {
        const view = await renderWithStore(page, { config: { demoKey: true } });
        expect(await screen.findByRole('link', { name: last })).toBeTruthy();
        await view.unmount();
      }
      stub.restore();
    }
  });
});
