import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, fireEvent, renderWithStore, screen, waitFor } from '@congress/test-utils/native';
import { holdDate } from '@congress/test-utils/clock';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { scrollAndRefresh } from '@congress/test-utils/fixtures/mobile-helpers';
import { rollCall } from '@congress/test-utils/fixtures/senate';
import { AmendmentScreen } from './AmendmentScreen';
import { CommitteeScreen, HearingScreen, ReportScreen } from './CommitteeScreens';
import { DailyRecordScreen } from './RecordScreens';
import { NominationScreen } from './SenateScreens';

// A part of a page that cannot be read again keeps what it showed, and says so itself.

let stub: FetchStub;
beforeEach(() => holdDate(Date.UTC(2026, 11, 31, 12)));
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

const wait = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)));
const down = { status: 500, body: { error: 'Part is down' } };
const url = (path: string) => `https://api.congress.gov/v3/${path}?format=json`;

const N = '/api/cg/nomination/119/1272-16';
const vote = { actionDate: '2026-12-10', text: 'Confirmed by the Senate by Yea-Nay Vote. 51 - 46. Record Vote Number: 301.' };
const nomination: StubRoutes = {
  [N]: { body: { nomination: { citation: 'PN1272-16', latestAction: vote, nominees: [{ ordinal: 1, positionTitle: 'Judge', nomineeCount: 2 }], actions: { count: 1 }, committees: { count: 1 } } } },
  [`${N}/actions`]: { body: { actions: [vote] } },
  [`${N}/committees`]: { body: { committees: [{ name: 'Committee on the Judiciary', url: url('committee/senate/ssju00') }] } },
  [`${N}/hearings`]: { body: { hearings: [] } },
  [`${N}/1`]: { body: { nominees: [{ firstName: 'Zachary', lastName: 'West' }, { firstName: 'Jane', lastName: 'Roe' }] } },
  '/api/vote/senate/119/2/301': { body: rollCall() },
};

const H = '/api/cg/hearing/119/house/63596';
const M = '/api/cg/committee-meeting/119/house/119640';
const hearing: StubRoutes = {
  [H]: { body: { hearing: { citation: 'H. Hrg. 119-1', chamber: 'House', title: 'A hearing', associatedMeeting: { eventId: '119640', url: url('committee-meeting/119/house/119640') } } } },
  [M]: { body: { committeeMeeting: { witnesses: [{ name: 'Jane Witness' }] } } },
};

const R = '/api/cg/committee-report/119/hrpt/928';
const report: StubRoutes = {
  [R]: { body: { committeeReports: [{ title: 'A report' }] } },
  [`${R}/text`]: { body: { text: [{ formats: [{ type: 'PDF', url: 'https://www.congress.gov/u.pdf' }] }] } },
};

const C = '/api/cg/committee/house/hswm00';
const committee: StubRoutes = {
  [C]: { body: { committee: { type: 'Standing', history: [{ startDate: '2023-01-03', officialName: 'Ways and Means' }], bills: { count: 1 } } } },
  [`${C}/bills`]: { body: { 'committee-bills': { bills: [{ congress: 119, type: 'HR', number: 777 }] }, pagination: { count: 1 } } },
  '/api/cg/bill/119/hr/777': { body: { bill: { title: 'The row title' } } },
};

const D = '/api/cg/daily-congressional-record/172/188';
const daily: StubRoutes = {
  [D]: { body: { issue: { issueDate: '2026-12-10', congress: 119, sessionNumber: 2, fullIssue: {} } } },
  [`${D}/articles`]: { body: { articles: [{ name: 'Senate Section', sectionArticles: [{ title: 'Morning business', startPage: 'S1' }] }] } },
  '/api/cg/daily-congressional-record/172/189': { body: { issue: {} } },
};

const S = '/api/cg/amendment/119/samdt/2849';
const amendment: StubRoutes = {
  [S]: { body: { amendment: { number: '2849', chamber: 'Senate', purpose: 'To strike.', actions: { count: 1 }, cosponsors: { count: 1 }, textVersions: { count: 1 } } } },
  [`${S}/actions`]: { body: { actions: [{ actionDate: '2025-07-01', text: 'Amendment submitted.' }] } },
  [`${S}/cosponsors`]: { body: { cosponsors: [{ bioguideId: 'C000001', fullName: 'Sen. Co [D-OR]', party: 'D', state: 'OR' }] } },
  [`${S}/text`]: { body: { textVersions: [{ type: 'Submitted', date: '2025-06-30', formats: [] }] } },
};

describe('a part that cannot be read again', () => {
  test.each([
    ['a nomination’s names', nomination, <NominationScreen key="n" congress={119} id="1272-16" />, `${N}/1`, N, /Jane Roe/],
    ['a nomination’s history', nomination, <NominationScreen key="n" congress={119} id="1272-16" />, `${N}/actions`, N, /Confirmed by the Senate/],
    ['a nomination’s committees', nomination, <NominationScreen key="n" congress={119} id="1272-16" />, `${N}/committees`, N, /Committee on the Judiciary/],
    ['a hearing’s witnesses', hearing, <HearingScreen key="h" congress={119} chamber="house" jacket={63596} />, M, H, /Jane Witness/],
    ['a report’s text', report, <ReportScreen key="r" congress={119} type="hrpt" number={928} />, `${R}/text`, R, /PDF/],
    ['a committee’s bills', committee, <CommitteeScreen key="c" chamber="house" code="hswm00" tab="" offset={0} />, `${C}/bills`, C, /The row title/],
    ['a Daily Record’s articles', daily, <DailyRecordScreen key="d" volume={172} issue={188} />, `${D}/articles`, D, /Morning business/],
    ['an amendment’s history', amendment, <AmendmentScreen key="a" congress={119} type="samdt" number="2849" />, `${S}/actions`, S, /Amendment submitted/],
    ['an amendment’s cosponsors', amendment, <AmendmentScreen key="a" congress={119} type="samdt" number="2849" />, `${S}/cosponsors`, S, /Sen\. Co/],
    ['an amendment’s text', amendment, <AmendmentScreen key="a" congress={119} type="samdt" number="2849" />, `${S}/text`, S, /Submitted/],
  ])('%s: kept, with its own Try again', async (_name, routes, page, path, record, shown) => {
    stub = stubFetch(routes);
    await renderWithStore(page);
    await waitFor(() => expect(screen.queryAllByText(shown).length).toBeGreaterThan(0));
    await wait(50);
    stub.set({ [path]: down });
    await scrollAndRefresh(screen, act);
    expect(await screen.findByText(path === `${N}/1` ? 'The names could not be loaded.' : 'Part is down')).toBeTruthy();
    await wait(50);
    expect(screen.getAllByText('Couldn’t refresh')).toHaveLength(1);
    expect(screen.queryAllByText(shown).length).toBeGreaterThan(0);
    stub.set({ [path]: routes[path]! });
    const before = stub.callsTo(record).length;
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('Couldn’t refresh')).toBeNull());
    expect(screen.queryAllByText(shown).length).toBeGreaterThan(0);
    // the record itself is not asked for again
    if (path !== `${C}/bills`) expect(stub.callsTo(record)).toHaveLength(before);
  });
});
