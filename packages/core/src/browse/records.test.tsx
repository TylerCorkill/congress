import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { makeStore } from '../store';
import { requirementRecords, useBoundRecord, useCrsReport, useDailyRecord, useRequirement } from './records';

let stub: FetchStub;
afterEach(() => stub?.restore());

describe('useRequirement', () => {
  const Q = '/api/cg/house-requirement/8070';
  test('model, inactive/agency facts and the matching-communications list', async () => {
    stub = stubFetch({
      [Q]: { body: { houseRequirement: { nature: 'Annual report', activeRecord: true, submittingOfficial: 'Sec.', submittingAgency: 'Dept', parentAgency: 'Dept', frequency: 'Annually', legalAuthority: '5 USC' } } },
      [`${Q}/matching-communications`]: { body: { matchingCommunications: [{ number: 1 }], pagination: { count: 4 } } },
    });
    const { result } = renderHookWithStore(() => useRequirement({ number: 8070 }));
    expect(result.current.m).toBeUndefined();
    await waitFor(() => expect(result.current.m).toBeTruthy());
    const m = result.current.m!;
    expect(m.title).toBe('Annual report');
    expect(m.active).toBe(true);
    expect(m.eyebrow).toBe('House reporting requirement 8070');
    expect(m.facts.find((f) => f.k === 'Parent agency')?.v).toBe(false);
    expect(m.apiPath).toBe('house-requirement/8070');
    const { comms } = result.current;
    expect(comms.oldestFirst).toBe(true);
    expect(comms.hrefFor(0)).toBe('/house-requirement/8070');
    expect(comms.hrefFor(50)).toBe('/house-requirement/8070?offset=50');
    expect(comms.empty).toContain('No communications');
    const store = makeStore({ config: { demoKey: false } });
    expect(await comms.fetchPage(store.dispatch, 0, 5)).toEqual({ items: [{ number: 1 }], total: 4 });
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(Q)).toHaveLength(2));
    expect(result.current.refreshing).toBe(false);
  });

  test('a bare requirement; an empty matching list', async () => {
    stub = stubFetch({ '/api/cg/house-requirement/1': { body: { houseRequirement: { parentAgency: 'Parent' } } }, '/api/cg/house-requirement/1/matching-communications': { body: {} } });
    const { result } = renderHookWithStore(() => useRequirement({ number: 1 }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    expect(result.current.m?.title).toBe('Requirement 1');
    expect(result.current.m?.active).toBe(false);
    expect(result.current.m?.facts.find((f) => f.k === 'Parent agency')?.v).toBe('Parent');
    const store = makeStore({ config: { demoKey: false } });
    expect(await result.current.comms.fetchPage(store.dispatch, 0, 5)).toEqual({ items: [], total: 0 });
  });
});

describe('useCrsReport', () => {
  const crs = {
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
      authors: [{ author: 'A' }, { author: 'A' }, { author: 'B' }],
      topics: [{ topic: 'Taxes' }, {}],
      formats: [{ url: 'https://crs.gov/x.pdf', format: 'PDF' }, { url: 'ftp://bad' }],
      relatedMaterials: [
        { congress: 119, type: 'HR', number: 1, title: 'A bill', URL: 'https://api.congress.gov/v3/bill/119/hr/1?format=json' },
        { congress: 119, type: 'S', number: 2, title: 'Another' },
        { type: 'Public Law', number: '119-1', title: 'A law' },
        { type: 'Private Law', number: '119-2' },
      ],
    },
  };

  test('model', async () => {
    stub = stubFetch({ '/api/cg/crsreport/R1': { body: crs } });
    const { result } = renderHookWithStore(() => useCrsReport({ id: 'R1' }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    const m = result.current.m!;
    expect(m.eyebrow).toBe('CRS report R1');
    expect(m.status).toBe('Archived');
    expect(m.summaryHtml).toBe(true);
    expect(m.topics).toEqual(['Taxes', '']);
    expect(m.formats).toHaveLength(1);
    expect(m.nothing).toBe(false);
    expect(m.facts.find((f) => f.k === 'Authors')?.v).toBe('A, B');
    expect(m.facts.find((f) => f.k === 'Version')?.v).toBe(3);
    expect(m.linked[0]?.items.map((i) => i.label)).toEqual(['H.R. 1', 'S. 2']);
    expect(m.linked[0]?.items[0]?.href).toBe('/bill/119/hr/1');
    expect(m.linked[1]?.items.map((i) => i.label)).toEqual(['Public Law 119-1', 'Private Law 119-2']);
    expect(m.apiPath).toBe('crsreport/R1');
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo('/api/cg/crsreport/R1')).toHaveLength(2));
  });

  test('a bare report: plain summary, nothing to show, version fallback', async () => {
    stub = stubFetch({ '/api/cg/crsreport/R2': { body: { CRSReport: { version: 2 } } }, '/api/cg/crsreport/R3': { body: { CRSReport: { summary: 'plain', contentType: 'Insight' } } } });
    const a = renderHookWithStore(() => useCrsReport({ id: 'R2' }));
    await waitFor(() => expect(a.result.current.m).toBeTruthy());
    expect(a.result.current.m?.nothing).toBe(true);
    expect(a.result.current.m?.title).toBe('');
    expect(a.result.current.m?.summary).toBeNull();
    expect(a.result.current.m?.summaryHtml).toBe(false);
    expect(a.result.current.m?.status).toBeNull();
    expect(a.result.current.m?.eyebrow).toBe('CRS report R2');
    expect(a.result.current.m?.facts.find((f) => f.k === 'Version')?.v).toBe(2);
    const b = renderHookWithStore(() => useCrsReport({ id: 'R3' }));
    await waitFor(() => expect(b.result.current.m).toBeTruthy());
    expect(b.result.current.m?.summaryHtml).toBe(false);
    expect(b.result.current.m?.eyebrow).toBe('CRS insight R3');
    expect(b.result.current.m?.nothing).toBe(false);
  });

  test('status Active is not shown', async () => {
    stub = stubFetch({ '/api/cg/crsreport/R4': { body: { CRSReport: { status: 'Active', topics: [{ topic: 't' }] } } } });
    const { result } = renderHookWithStore(() => useCrsReport({ id: 'R4' }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    expect(result.current.m?.status).toBeNull();
    expect(result.current.m?.nothing).toBe(false);
  });
});

const D = '/api/cg/daily-congressional-record/170/5';
const issue = {
  issue: {
    issueDate: '2024-01-03',
    congress: '118',
    sessionNumber: 2,
    fullIssue: {
      entireIssue: [{ type: 'PDF', url: 'https://x.gov/full.pdf' }, { type: 'Formatted Text', part: '1', url: 'https://x.gov/full.txt' }, { type: 'bad', url: 'ftp://x' }],
      sections: [
        { name: 'Senate', startPage: 'S1', endPage: 'S10', text: [{ type: 'PDF', url: 'https://x.gov/s.pdf' }] },
        { name: 'House', startPage: 'H1', endPage: 'H5' },
      ],
    },
  },
};
const articles = {
  articles: [
    {
      name: 'Senate',
      sectionArticles: [
        { title: 'Remarks; Congressional Record Vol. 170, No. 5', startPage: 'S1', endPage: 'S2', text: [{ type: 'PDF', url: 'https://x.gov/a.pdf' }, { type: 'PDF', url: 'https://x.gov/a.pdf' }, { type: 'HTML', url: 'https://x.gov/a.htm' }, { url: 'ftp://x' }] },
        { title: 'Other thing', startPage: 'S3' },
      ],
    },
    { name: 'House', sectionArticles: [{ title: 'House remarks', startPage: 'H1' }] },
    { name: 'Daily Digest', sectionArticles: [] },
    { name: 'Misc' },
  ],
};

describe('useDailyRecord', () => {
  const routes = () => ({
    [D]: { body: issue },
    '/api/cg/daily-congressional-record/170/6': { body: issue },
    [`${D}/articles`]: { body: articles },
  });

  test('model, articles, filters and counts', async () => {
    stub = stubFetch(routes());
    const { result } = renderHookWithStore(() => useDailyRecord({ volume: 170, issue: 5 }));
    expect(result.current.count).toBeUndefined();
    await waitFor(() => expect(result.current.m).toBeTruthy());
    await waitFor(() => expect(result.current.hasArticles).toBe(true));
    await waitFor(() => expect(result.current.m?.nextHref).toBe('/daily-congressional-record/170/6'));
    const m = result.current.m!;
    expect(m.title).toContain('2024');
    expect(m.sub).toBe('118th Congress, session 2');
    expect(m.prevHref).toBe('/daily-congressional-record/170/4');
    expect(m.fullPdf).toBe('https://x.gov/full.pdf');
    expect(m.entire).toEqual([{ url: 'https://x.gov/full.txt', label: 'Entire issue (Formatted Text · part 1)' }]);
    expect(m.sections).toHaveLength(2);
    expect(m.congress).toBe(118);
    expect(result.current.present).toEqual(['senate', 'house']);
    expect(result.current.sectionOptions).toEqual([['all', 'All'], ['senate', 'Senate'], ['house', 'House']]);
    expect(result.current.count).toBe('3');
    expect(result.current.groups.map((g) => g.name)).toEqual(['Senate', 'House']);
    expect(result.current.groups[0]?.rows[0]).toEqual({ title: 'Remarks', pages: 'S1–S2', links: [{ url: 'https://x.gov/a.pdf', label: 'PDF' }, { url: 'https://x.gov/a.htm', label: 'Text' }] });
    expect(result.current.empty).toBe('No articles match.');
    act(() => result.current.setFilter('other'));
    expect(result.current.count).toBe('1 of 3');
    expect(result.current.groups).toHaveLength(1);
    act(() => result.current.setFilter(''));
    act(() => result.current.setSection('house'));
    expect(result.current.count).toBe('1 of 3');
    expect(result.current.groups.map((g) => g.name)).toEqual(['House']);
    expect(result.current.section).toBe('house');
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(D)).toHaveLength(2));
    expect(stub.callsTo(`${D}/articles`).some((c) => c.headers['cache-control'] === 'no-cache')).toBe(true);
  });

  test('the latest issue has no next; the first has no previous; demo key links next without checking', async () => {
    stub = stubFetch({
      '/api/cg/daily-congressional-record/170/1': { body: { issue: { issueDate: '2024-01-03' } } },
      '/api/cg/daily-congressional-record/170/2': { status: 404, body: { error: 'none' } },
      '/api/cg/daily-congressional-record/170/1/articles': { body: { articles: [] } },
    });
    const { result } = renderHookWithStore(() => useDailyRecord({ volume: 170, issue: 1 }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    await waitFor(() => expect(result.current.articles.loading).toBe(false));
    await waitFor(() => expect(stub.callsTo('/api/cg/daily-congressional-record/170/2')).toHaveLength(1));
    expect(result.current.m?.prevHref).toBeNull();
    expect(result.current.m?.nextHref).toBeNull();
    expect(result.current.m?.sub).toBeUndefined();
    expect(result.current.m?.fullPdf).toBeNull();
    expect(result.current.m?.sections).toEqual([]);
    expect(result.current.empty).toBe('No articles have been published for this issue.');
    expect(result.current.hasArticles).toBe(false);
    expect(result.current.count).toBe('0');
    stub.restore();
    stub = stubFetch({ '/api/cg/daily-congressional-record/170/1': { body: { issue: { issueDate: '2024-01-03' } } }, '/api/cg/daily-congressional-record/170/1/articles': { body: {} } });
    const demo = renderHookWithStore(() => useDailyRecord({ volume: 170, issue: 1 }), { config: { demoKey: true } });
    await waitFor(() => expect(demo.result.current.m).toBeTruthy());
    expect(demo.result.current.m?.nextHref).toBe('/daily-congressional-record/170/2');
    act(() => demo.result.current.refresh());
    await waitFor(() => expect(stub.callsTo('/api/cg/daily-congressional-record/170/1')).toHaveLength(2));
    expect(stub.callsTo('/api/cg/daily-congressional-record/170/2')).toHaveLength(0);
  });
});

describe('useDailyRecord (untitled articles)', () => {
  test('a section with no name and an article with no title', async () => {
    stub = stubFetch({
      '/api/cg/daily-congressional-record/170/9': { body: { issue: { issueDate: '2024-01-03' } } },
      '/api/cg/daily-congressional-record/170/9/articles': { body: { articles: [{ sectionArticles: [{ startPage: 'X1' }] }] } },
    });
    const { result } = renderHookWithStore(() => useDailyRecord({ volume: 170, issue: 9 }), { config: { demoKey: true } });
    await waitFor(() => expect(result.current.groups).toHaveLength(1));
    expect(result.current.groups[0]).toEqual({ name: '', rows: [{ title: '', pages: 'X1', links: [] }] });
    expect(result.current.present).toEqual([]);
  });
});

describe('useBoundRecord', () => {
  const B = '/api/cg/bound-congressional-record/2024/1/3';
  test('model with sections and the digest fallback', async () => {
    stub = stubFetch({
      [B]: {
        body: {
          boundCongressionalRecord: [
            {
              date: '2024-01-03',
              volumeNumber: 170,
              congress: '118',
              sessionNumber: 2,
              sections: [{ name: 'Senate', startPage: '1', endPage: '5', text: [{ type: 'PDF', url: 'https://x.gov/s.pdf' }] }, { name: 'Daily Digest', startPage: '6', endPage: '7' }],
              dailyDigest: { text: [{ type: 'PDF', url: 'https://x.gov/d.pdf' }] },
            },
          ],
        },
      },
    });
    const { result } = renderHookWithStore(() => useBoundRecord({ year: 2024, month: 1, day: 3 }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    const m = result.current.m!;
    expect(m.eyebrow).toBe('Bound Congressional Record · Volume 170');
    expect(m.sub).toBe('118th Congress, session 2');
    expect(m.sections.find((s) => s.key === 'digest')?.pdf).toHaveLength(1);
    expect(m.apiPath).toBe('bound-congressional-record/2024/1/3');
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(B)).toHaveLength(2));
  });

  test('sparse rows, and an empty day has no model', async () => {
    stub = stubFetch({
      [B]: { body: { boundCongressionalRecord: [{ date: '2024-01-03', volumeNumber: 170 }, { date: '2024-01-03', volumeNumber: 170, sections: [{ name: 'Senate' }, { name: 'Daily Digest' }] }] } },
      '/api/cg/bound-congressional-record/2024/1/4': { body: { boundCongressionalRecord: [] } },
    });
    const a = renderHookWithStore(() => useBoundRecord({ year: 2024, month: 1, day: 3 }));
    await waitFor(() => expect(a.result.current.m).toBeTruthy());
    expect(a.result.current.m?.sub).toBeUndefined();
    expect(a.result.current.m?.sections).toHaveLength(2);
    expect(a.result.current.refreshing).toBe(false);
    const b = renderHookWithStore(() => useBoundRecord({ year: 2024, month: 1, day: 4 }));
    await waitFor(() => expect(b.result.current.q.isSuccess).toBe(true));
    expect(b.result.current.m).toBeUndefined();
  });
});

describe('useBoundRecord, the rebuilt page', () => {
  const day = (y: number, m: number, d: number) => `/api/cg/bound-congressional-record/${y}/${m}/${d}`;
  const record = (extra = {}) => ({ body: { boundCongressionalRecord: [{ date: '1947-03-17', volumeNumber: 93, congress: 80, sessionNumber: 1, ...extra }] } });
  const none = { body: { boundCongressionalRecord: [] } };
  const dates = () => stub.calls.map((c) => c.path.replace('/api/cg/bound-congressional-record/', ''));
  const load = (year = 1947, month = 3, dd = 17, config?: { demoKey: boolean }) => renderHookWithStore(() => useBoundRecord({ year, month, day: dd }), config && { config });

  const sections = [
    { name: 'Senate', startPage: 2102, endPage: 2137 },
    { name: 'House', startPage: 2137, endPage: 2150 },
    { name: 'House', startPage: 2151, endPage: 2166 },
  ];
  const pdf = [{ type: 'PDF', url: 'https://x.gov/d.pdf' }];

  test('parts, band and facts', async () => {
    stub = stubFetch({
      [day(1947, 3, 17)]: record({ sections: [...sections, { name: 'Daily Digest', startPage: 3, endPage: 29 }], dailyDigest: { text: pdf } }),
    });
    const { result } = load();
    await waitFor(() => expect(result.current.m).toBeTruthy());
    const m = result.current.m!;
    expect(m.band).toEqual({ number: 'Congressional Record, Volume 93', status: '80th Congress, first session' });
    expect(m.parts).toEqual([
      { name: 'Senate', range: '2102 to 2137', count: '36 pages', href: null, files: [] },
      { name: 'House of Representatives', range: '2137 to 2166', count: '30 pages', href: null, files: [] },
      { name: 'Daily Digest', range: '3 to 29', count: '27 pages', href: 'https://x.gov/d.pdf', files: [{ label: 'PDF' }] },
    ]);
    expect(m.glance).toEqual([
      { label: 'Volume', value: '93' },
      { label: 'Congress', value: '80th' },
      { label: 'Session', value: 'First' },
      { label: 'Pages', value: '2102 to 2166' },
    ]);
    expect(result.current.allHref).toBe('/browse/bound-record');
  });

  test('one page, several files, odd sessions and missing values', async () => {
    const files = [...pdf, { type: 'PDF', url: 'https://x.gov/e.pdf' }, { type: 'Formatted Text', url: 'https://x.gov/t.htm' }];
    stub = stubFetch({
      [day(1947, 3, 17)]: record({ sessionNumber: 5, volumeNumber: undefined, sections: [{ name: 'Senate', startPage: 7, endPage: 7, text: files }, { name: 'Other' }] }),
      [day(1947, 3, 18)]: record({ sessionNumber: 7, congress: undefined }),
      [day(1947, 3, 19)]: record({ sessionNumber: undefined }),
    });
    const a = load();
    await waitFor(() => expect(a.result.current.m).toBeTruthy());
    const m = a.result.current.m!;
    expect(m.band).toEqual({ number: 'Congressional Record', status: '80th Congress, session 5' });
    expect(m.parts[0]).toMatchObject({ range: '7', count: '1 page', href: 'https://x.gov/d.pdf' });
    expect(m.parts[0].files.map((f) => f.label)).toEqual(['PDF 1', 'PDF 2', 'Text']);
    expect(m.parts[1]).toEqual({ name: 'Other', range: '', count: '', href: null, files: [] });
    expect(m.glance.map((f) => f.value)).toEqual(['', '80th', '5', '7']);
    const b = load(1947, 3, 18);
    await waitFor(() => expect(b.result.current.m).toBeTruthy());
    expect(b.result.current.m!.band.status).toBeUndefined();
    expect(b.result.current.m!.glance.map((f) => f.value)).toEqual(['93', '', '7', '']);
    const c = load(1947, 3, 19);
    await waitFor(() => expect(c.result.current.m).toBeTruthy());
    expect(c.result.current.m!.band.status).toBe('80th Congress');
    expect(c.result.current.m!.glance[2].value).toBe('');
  });

  test('nearby: the closest day within four each way', async () => {
    stub = stubFetch({
      [day(1947, 3, 17)]: record(),
      [day(1947, 3, 16)]: none,
      [day(1947, 3, 15)]: none,
      [day(1947, 3, 14)]: none,
      [day(1947, 3, 13)]: record(),
      [day(1947, 3, 18)]: record(),
    });
    const { result } = load();
    await waitFor(() => expect(result.current.nearby).toHaveLength(2));
    expect(result.current.nearby.map((x) => x.href)).toEqual(['/bound-congressional-record/1947/3/13', '/bound-congressional-record/1947/3/18']);
    expect(result.current.nearby[1].label).toContain('March 18, 1947');
  });

  test('nearby: none one way after four requests; a "not found" day is looked past', async () => {
    stub = stubFetch({
      [day(1947, 3, 17)]: record(),
      [day(1947, 3, 16)]: none,
      [day(1947, 3, 15)]: none,
      [day(1947, 3, 14)]: none,
      [day(1947, 3, 13)]: none,
      [day(1947, 3, 18)]: { status: 404, body: { error: 'Not found' } },
      [day(1947, 3, 19)]: record(),
    });
    const { result } = load();
    await waitFor(() => expect(result.current.nearby).toHaveLength(1));
    expect(result.current.nearby[0].href).toBe('/bound-congressional-record/1947/3/19');
    expect(dates().sort()).toEqual(['1947/3/13', '1947/3/14', '1947/3/15', '1947/3/16', '1947/3/17', '1947/3/18', '1947/3/19']);
  });

  test('nearby: a failed lookup ends that direction and leaves the page', async () => {
    stub = stubFetch({
      [day(1947, 3, 17)]: record({ sections }),
      [day(1947, 3, 16)]: { status: 500, body: { error: 'boom' } },
      [day(1947, 3, 18)]: record(),
    });
    const { result } = load();
    await waitFor(() => expect(result.current.nearby).toHaveLength(1));
    expect(result.current.nearby[0].href).toBe('/bound-congressional-record/1947/3/18');
    expect(dates()).not.toContain('1947/3/15');
    expect(result.current.m?.parts).toHaveLength(2);
  });

  test.each([
    [[1943, 1, 1], '1942/12/31', '1943/1/2'],
    [[1944, 2, 29], '1944/2/28', '1944/3/1'],
  ] as const)('nearby across a month or year boundary: %p', async ([y, m, d], before, after) => {
    stub = stubFetch({
      [day(y, m, d)]: record(),
      [`/api/cg/bound-congressional-record/${before}`]: record(),
      [`/api/cg/bound-congressional-record/${after}`]: record(),
    });
    const { result } = load(y, m, d);
    await waitFor(() => expect(result.current.nearby).toHaveLength(2));
    expect(result.current.nearby.map((x) => x.href)).toEqual([`/bound-congressional-record/${before}`, `/bound-congressional-record/${after}`]);
  });

  test('nearby: nothing is asked in demo mode', async () => {
    stub = stubFetch({ [day(1947, 3, 17)]: record() });
    const { result } = load(1947, 3, 17, { demoKey: true });
    await waitFor(() => expect(result.current.m).toBeTruthy());
    expect(result.current.nearby).toEqual([]);
    expect(dates()).toEqual(['1947/3/17']);
  });
});

describe('useCrsReport, the rebuilt page', () => {
  const report = (extra = {}) => ({ body: { CRSReport: { title: 'A title', ...extra } } });
  const listed = (ids: (string | undefined)[], extra = {}) => ({ body: { CRSReports: ids.map((id) => ({ id, title: `Report ${id}`, contentType: 'Reports', status: 'Active', publishDate: '2026-03-02', ...extra })) } });
  const load = (id = 'R1', config?: { demoKey: boolean }) => renderHookWithStore(() => useCrsReport({ id }), config && { config });

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-31T12:00:00Z'), advanceTimers: true });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  test('band, buttons and facts', async () => {
    stub = stubFetch({
      '/api/cg/crsreport/R1': report({
        contentType: 'Reports',
        status: 'Active',
        publishDate: '2026-12-30T05:00:00Z',
        updateDate: '2026-12-31T05:00:00Z',
        version: 2,
        currentVersion: 14,
        authors: [{ author: 'Ann' }, { author: 'Ann' }, { author: 'Bo' }, {}],
        formats: [{ url: 'https://x.gov/a.epub', format: 'EPUB' }, { url: 'https://x.gov/a.pdf', format: 'PDF' }, { url: 'https://x.gov/a.html', format: 'HTML' }, { url: 'https://x.gov/b' }, { url: 'ftp://no' }],
      }),
      '/api/cg/crsreport': listed([]),
    });
    const { result } = load();
    await waitFor(() => expect(result.current.m).toBeTruthy());
    const m = result.current.m!;
    expect(m.band).toEqual({ number: 'CRS Report R1', status: 'Published December\u00a030' });
    expect(m.read.map((f) => f.label)).toEqual(['Read the report', 'Open the PDF', 'EPUB', 'Open the file']);
    expect(m.glance.map((f) => [f.label, f.values.map((v) => v.text).join(', ')])).toEqual([
      ['Number', 'R1'],
      ['Published', 'December 30, 2026'],
      ['Updated', 'December 31, 2026'],
      ['Version', '14'],
      ['Type', 'Report'],
      ['Status', 'Active'],
      ['Authors', 'Ann, Bo'],
    ]);
  });

  test('an archived report says so; missing values are left out', async () => {
    stub = stubFetch({
      '/api/cg/crsreport/R1': report({ status: 'Archived', publishDate: '2024-06-03', version: 1, authors: [{ author: 'Ann' }] }),
      '/api/cg/crsreport/R2': report({ status: 'Withdrawn', contentType: 'Posts' }),
      '/api/cg/crsreport/R3': report(),
      '/api/cg/crsreport': listed([]),
    });
    const a = load();
    await waitFor(() => expect(a.result.current.m).toBeTruthy());
    expect(a.result.current.m!.band.status).toBe('Published June\u00a03, 2024 · Archived');
    const b = load('R2');
    await waitFor(() => expect(b.result.current.m).toBeTruthy());
    expect(b.result.current.m!.band).toEqual({ number: 'CRS Post R2', status: 'Withdrawn' });
    const c = load('R3');
    await waitFor(() => expect(c.result.current.m).toBeTruthy());
    expect(c.result.current.m!.band.status).toBeUndefined();
    expect(c.result.current.m!.glance.map((f) => f.label)).toEqual(['Number', 'Type']);
    expect(c.result.current.m!.read).toEqual([]);
  });

  test('up to seven other reports, without this one', async () => {
    stub = stubFetch({ '/api/cg/crsreport/R1': report(), '/api/cg/crsreport': listed(['R1', 'R2', undefined, 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9']) });
    const { result } = load();
    await waitFor(() => expect(result.current.others).toHaveLength(7));
    expect(result.current.others[0]).toEqual({ href: '/crsreport/R2', number: 'R2', title: 'Report R2', type: 'Report', status: 'Active', date: 'Mar 2' });
    expect(result.current.others.map((r) => r.number)).not.toContain('R1');
    expect(stub.callsTo('/api/cg/crsreport')[0].url).toContain('limit=8');
    expect(result.current.allHref).toBe('/browse/crs');
  });

  test('a sparse row and an older year', async () => {
    stub = stubFetch({
      '/api/cg/crsreport/R1': report(),
      '/api/cg/crsreport': { body: { CRSReports: [{ id: 'R2' }, { id: 'R3', publishDate: '2024-01-05' }] } },
    });
    const { result } = load();
    await waitFor(() => expect(result.current.others).toHaveLength(2));
    expect(result.current.others[0]).toMatchObject({ title: 'R2', type: '', status: '', date: '' });
    expect(result.current.others[1].date).toBe('Jan 5, 2024');
  });

  test('a failed list leaves the page without it, and demo mode never asks', async () => {
    stub = stubFetch({ '/api/cg/crsreport/R1': report(), '/api/cg/crsreport': { status: 500, body: { error: 'boom' } } });
    const a = load();
    await waitFor(() => expect(stub.callsTo('/api/cg/crsreport')).toHaveLength(1));
    await waitFor(() => expect(a.result.current.m).toBeTruthy());
    expect(a.result.current.others).toEqual([]);
    stub.restore();
    stub = stubFetch({ '/api/cg/crsreport/R1': report() });
    const b = load('R1', { demoKey: true });
    await waitFor(() => expect(b.result.current.m).toBeTruthy());
    expect(stub.callsTo('/api/cg/crsreport')).toHaveLength(0);
  });
});

describe('useRequirement, the rebuilt page', () => {
  const requirement = (extra = {}) => ({ body: { houseRequirement: { number: 8070, ...extra } } });
  const load = (number: number) => renderHookWithStore(() => useRequirement({ number }));

  test.each([
    [0, 'No communications have been matched to it.'],
    [1, '1 communication has been matched to it.'],
    [92898, '92,898 communications have been matched to it.'],
    [undefined, undefined],
  ])('a count of %p', async (count, status) => {
    stub = stubFetch({ '/api/cg/house-requirement/8070': requirement({ matchingCommunications: { count } }) });
    const { result } = load(8070);
    await waitFor(() => expect(result.current.m).toBeTruthy());
    expect(result.current.m!.band).toEqual({ number: 'House requirement 8070', status });
    expect(result.current.allHref).toBe('/browse/house-communications');
  });

  test('At a glance: the parent only when it differs, the status only when known', async () => {
    stub = stubFetch({
      '/api/cg/house-requirement/1': requirement({ submittingOfficial: 'Agencies', submittingAgency: 'Agencies', parentAgency: 'Agencies', frequency: 'Annual', legalAuthority: '5 U.S.C. 801', activeRecord: false }),
      '/api/cg/house-requirement/2': requirement({ submittingOfficial: 'Secretary', submittingAgency: 'FAA', parentAgency: 'Transportation', activeRecord: true }),
      '/api/cg/house-requirement/3': requirement(),
    });
    const rows = async (n: number) => {
      const { result } = load(n);
      await waitFor(() => expect(result.current.m).toBeTruthy());
      return result.current.m!.glance.map((f) => [f.label, f.values.map((v) => v.text).join(' | ')]);
    };
    expect(await rows(1)).toEqual([['From', 'Agencies'], ['Frequency', 'Annual'], ['Legal authority', '5 U.S.C. 801'], ['Status', 'Inactive']]);
    expect(await rows(2)).toEqual([['From', 'Secretary | FAA'], ['Status', 'Active'], ['Parent agency', 'Transportation']]);
    expect(await rows(3)).toEqual([]);
  });

  test('rows of the matched list', () => {
    const cfg = {
      keyOf: (x: { id: number }) => String(x.id),
      enrich: () => async () => null,
      row: (x: { id: number }) => (x.id === 1 ? { href: '/x', num: 'EC-1', title: 'T', line: 'L', status: 'S', date: 'Dec 1' } : x.id === 2 ? { num: 'EC-2', fallback: 'Executive Communication' } : {}),
    };
    const rows = requirementRecords([{ id: 1 }, { id: 2 }, { id: 3 }], cfg, new Map([['3', null]]), false);
    expect(rows[0]).toEqual({ key: '1', href: '/x', number: 'EC-1', title: 'T', meta: 'L', status: 'S', date: 'Dec 1', loading: false });
    expect(rows[1]).toMatchObject({ title: 'Executive Communication', loading: true, meta: undefined });
    expect(rows[2]).toMatchObject({ number: '', title: 'Untitled', loading: false, href: undefined });
  });
});


describe('useDailyRecord (the flat list)', () => {
  const Q = '/api/cg/daily-congressional-record/172/188';
  const many = (name: string, from: string, n: number) => ({ name, sectionArticles: Array.from({ length: n }, (_, i) => ({ title: `${name} item ${i + 1}`, startPage: `${from}${i + 1}` })) });
  const body = {
    issue: {
      issueDate: '2026-12-10',
      congress: 119,
      sessionNumber: 2,
      fullIssue: {
        articles: { count: 244 },
        entireIssue: [
          { type: 'PDF', url: 'https://x.gov/full.pdf' },
          { type: 'PDF', part: '2', url: 'https://x.gov/2.pdf' },
        ],
        sections: [
          { name: 'Senate Section', startPage: 'S6107', endPage: 'S6345', text: [{ type: 'PDF', url: 'https://x.gov/s1.pdf' }] },
          { name: 'Senate Section', startPage: 'S6346', endPage: 'S6346', text: [{ type: 'PDF', url: 'https://x.gov/s2.pdf' }] },
          { name: 'House Section', startPage: 'H1', endPage: 'H1' },
          { name: 'Extensions of Remarks Section', text: [{ type: 'Formatted Text', url: 'https://x.gov/e.htm' }] },
          { name: 'Daily Digest', startPage: 'D1', endPage: 'D6' },
        ],
      },
    },
  };
  const routes = (list: unknown[]) => stubFetch({ [Q]: { body }, [`${Q}/articles`]: { body: { articles: list } } });
  const render = () => renderHookWithStore(() => useDailyRecord({ volume: 172, issue: 188 }), { config: { demoKey: true } });

  test('the band, the tiles and the files', async () => {
    stub = routes([]);
    const { result } = render();
    await waitFor(() => expect(result.current.m).toBeTruthy());
    const m = result.current.m!;
    expect(m.volumeLine).toBe('Congressional Record, Volume 172, No. 188');
    expect(m.sentence).toBe('244 articles, 119th Congress, second session');
    // end minus start plus 1, parts of a kind added up; a part with no pages has no tile
    expect(m.tiles).toEqual([
      { label: 'Senate pages', value: 240 },
      { label: 'House page', value: 1 },
      { label: 'Daily Digest pages', value: 6 },
    ]);
    expect(m.files.map((f) => [f.name, f.links.map((x) => x.label)])).toEqual([
      ['Senate', ['PDF 1', 'PDF 2']],
      ['Extensions of Remarks', ['Text']],
      ['Entire issue', ['PDF']],
    ]);
  });

  test('a session past the fourth is numbered, one article is singular, and unknowns are left out', async () => {
    stub = stubFetch({
      [Q]: { body: { issue: { congress: 119, sessionNumber: 5, fullIssue: { articles: { count: 1 } } } } },
      [`${Q}/articles`]: { body: { articles: [{ sectionArticles: [{}] }] } },
    });
    const { result } = render();
    await waitFor(() => expect(result.current.line).toBe('Showing 1 of 1 article'));
    expect(result.current.m?.sentence).toBe('1 article, 119th Congress, session 5');
    expect(result.current.rows).toEqual([{ page: '', title: '', part: '', links: [] }]);
    stub.restore();
    stub = stubFetch({ [Q]: { body: { issue: {} } }, [`${Q}/articles`]: { body: {} } });
    const bare = render();
    await waitFor(() => expect(bare.result.current.m).toBeTruthy());
    expect(bare.result.current.m?.sentence).toBe('');
    expect(bare.result.current.m?.tiles).toEqual([]);
    expect(bare.result.current.m?.files).toEqual([]);
  });

  test('24 first, all on demand, and back to 24 when the search or the section changes', async () => {
    stub = routes([many('Daily Digest', 'D', 6), many('Senate Section', 'S', 200), many('House Section', 'H', 38)]);
    const { result } = render();
    await waitFor(() => expect(result.current.rows).toHaveLength(24));
    expect(result.current.line).toBe('Showing 24 of 244 articles');
    expect(result.current.moreLabel).toBe('Show all 244');
    expect(result.current.cutNote).toBeNull();
    expect(result.current.choices).toEqual([['all', 'Everything'], ['senate', 'Senate'], ['house', 'House'], ['digest', 'Digest']]);
    // congress.gov's order
    expect(result.current.rows.slice(5, 7).map((r) => [r.page, r.part])).toEqual([['Page D6', 'Daily Digest'], ['Page S1', 'Senate']]);
    act(() => result.current.showAll());
    expect(result.current.rows).toHaveLength(244);
    expect(result.current.line).toBe('Showing 244 of 244 articles');
    expect(result.current.moreLabel).toBeNull();
    act(() => result.current.setSection('house'));
    expect(result.current.line).toBe('38 matches');
    expect(result.current.rows).toHaveLength(24);
    expect(result.current.moreLabel).toBe('Show all 38');
    act(() => result.current.showAll());
    act(() => result.current.setFilter('item 38'));
    expect(result.current.line).toBe('1 match');
    act(() => result.current.setFilter('item'));
    expect(result.current.rows).toHaveLength(24);
    act(() => result.current.setFilter('zebra'));
    expect(result.current.line).toBe('Nothing matches. Try a shorter word.');
    expect(result.current.rows).toEqual([]);
    act(() => result.current.setFilter(''));
    act(() => result.current.setSection('digest'));
    expect(result.current.line).toBe('6 matches');
    act(() => result.current.setSection('senate'));
    expect(result.current.line).toBe('200 matches');
    act(() => result.current.setSection('all'));
    expect(result.current.line).toBe('Showing 24 of 244 articles');
  });

  test('reads 8 pages at most and says when there are more; a retry reads again', async () => {
    stub = stubFetch({
      [Q]: { body },
      [`${Q}/articles`]: { body: { articles: [many('Senate Section', 'S', 250)], pagination: { next: 'more' } } },
    });
    const { result } = render();
    await waitFor(() => expect(result.current.cutNote).toBe('Showing the first 2,000'));
    expect(result.current.line).toBe('Showing 24 of 2,000 articles');
    expect(stub.callsTo(`${Q}/articles`)).toHaveLength(8);
    act(() => result.current.retry());
    await waitFor(() => expect(stub.callsTo(`${Q}/articles`)).toHaveLength(16));
  });
});
