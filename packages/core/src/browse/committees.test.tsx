import { afterEach, describe, expect, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { makeStore } from '../store';
import { committeeBillRows, committeeSubList, useCommittee, useHearing, useMeeting, usePrint, useReport } from './committees';

let stub: FetchStub;
afterEach(() => stub?.restore());

const url = 'https://api.congress.gov/v3/committee/house/hswm00?format=json';

describe('committeeSubList', () => {
  const cases = [
    { tab: 'bills', chamber: 'house', path: '/api/cg/committee/house/hswm00/bills', body: { 'committee-bills': { bills: [{ congress: 119, type: 'HR', number: 1 }] }, pagination: { count: 9 } }, oldest: true },
    { tab: 'reports', chamber: 'house', path: '/api/cg/committee/house/hswm00/reports', body: { reports: [{ citation: 'H. Rept. 1' }], pagination: { count: 9 } }, oldest: true },
    { tab: 'nominations', chamber: 'senate', path: '/api/cg/committee/senate/hswm00/nominations', body: { nominations: [{ number: 1 }], pagination: { count: 9 } }, oldest: false },
    { tab: 'communications', chamber: 'senate', path: '/api/cg/committee/senate/hswm00/senate-communication', body: { senateCommunications: [{ number: 1 }], pagination: { count: 9 } }, oldest: true },
    { tab: 'communications', chamber: 'house', path: '/api/cg/committee/house/hswm00/house-communication', body: { houseCommunications: [{ number: 1 }], pagination: { count: 9 } }, oldest: true },
  ] as const;

  test.each(cases)('$tab ($chamber): fetches a page', async ({ tab, chamber, path, body, oldest }) => {
    stub = stubFetch({ [path]: { body } });
    const sub = committeeSubList(tab, chamber, 'hswm00', 2);
    expect(sub.oldestFirst).toBe(oldest);
    expect(sub.deps).toEqual([chamber, 'hswm00']);
    expect(sub.refresh).toBe(2);
    const store = makeStore({ config: { demoKey: false } });
    const page = await sub.fetchPage(store.dispatch, 10, 5);
    expect(page).toEqual({ items: expect.any(Array), total: 9 });
    expect(page.items).toHaveLength(1);
    const call = stub.callsTo(path)[0]!;
    expect(call.query.get('offset')).toBe('10');
    expect(call.headers['cache-control']).toBe('no-cache');
  });

  test('empty bodies are empty pages', async () => {
    stub = stubFetch({ 're:^/api/cg/committee/': { body: {} } });
    const store = makeStore({ config: { demoKey: false } });
    for (const [tab, chamber] of [['bills', 'house'], ['reports', 'house'], ['nominations', 'house'], ['communications', 'senate'], ['communications', 'house']] as const) {
      expect(await committeeSubList(tab, chamber, 'x').fetchPage(store.dispatch, 0, 1)).toEqual({ items: [], total: 0 });
    }
  });

  test('bill rows enrich with the bill', async () => {
    stub = stubFetch({ '/api/cg/bill/119/hr/1': { body: { bill: { title: 'T' } } } });
    const store = makeStore({ config: { demoKey: false } });
    const d = await committeeBillRows.enrich?.({ congress: 119, type: 'HR', number: '1' })?.(store.dispatch);
    expect(d?.bill?.title).toBe('T');
    expect(committeeBillRows.keyOf?.({ congress: 119, type: 'HR', number: '1' }, 0)).toBe('119-hr-1');
  });
});

const committee = (over: object = {}) => ({
  committee: {
    type: 'Standing',
    isCurrent: true,
    history: [
      { startDate: '2023-01-03', officialName: 'Committee on Ways and Means', establishingAuthority: 'H. Res. 5', committeeTypeCode: 'Standing' },
      { startDate: '2019-01-03', endDate: '2023-01-02', officialName: 'Ways and Means Committee' },
      { startDate: '1795-01-01', endDate: '2019-01-02', libraryOfCongressName: 'Ways and Means' },
      { startDate: '1900-01-01', officialName: 'Committee on Ways and Means' },
      { startDate: '1800-01-01' },
    ],
    parent: { name: 'Parent', url: 'https://api.congress.gov/v3/committee/house/hspa00?format=json' },
    subcommittees: [{ systemCode: 'hswm01', name: 'Health', url: 'https://api.congress.gov/v3/committee/house/hswm01?format=json' }],
    bills: { count: 3 },
    reports: { count: 2 },
    nominations: { count: 0 },
    communications: { count: 1 },
    committeeWebsiteUrl: 'https://waysandmeans.house.gov',
    ...over,
  },
});

describe('useCommittee', () => {
  test('derives the model; the tab falls back to the first with records', async () => {
    stub = stubFetch({ '/api/cg/committee/house/hswm00': { body: committee() } });
    const { result } = renderHookWithStore(() => useCommittee({ chamber: 'house', code: 'hswm00', tab: 'bogus' }));
    expect(result.current.m).toBeUndefined();
    await waitFor(() => expect(result.current.m).toBeTruthy());
    const m = result.current.m!;
    expect(m.title).toBe('Committee on Ways and Means');
    expect(m.tabs.map((t) => t.key)).toEqual(['bills', 'reports', 'communications']);
    expect(m.tab).toBe('bills');
    expect(m.eyebrow).toBe('House · Standing committee');
    expect(m.former).toBe(false);
    expect(m.parent).toEqual({ label: 'Parent', href: '/committee/house/hspa00' });
    expect(m.website).toBe('https://waysandmeans.house.gov');
    expect(m.subcommittees[0]).toMatchObject({ key: 'hswm01', label: 'Health' });
    expect(m.about.established).not.toBe('');
    expect(m.about.authority).toBe('H. Res. 5');
    expect(m.about.formerNames.map((f) => f.name)).toEqual(['Ways and Means Committee', '', 'Ways and Means']);
    expect(m.about.formerNames[1]?.dates).toMatch(/ – present$/);
    expect(m.about.formerNames[0]?.dates).toContain('–');
    expect(m.linked.map((g) => g.section)).toEqual(['Parent committee', 'Meetings and hearings', 'Prints']);
    expect(m.linked[1]?.items[0]?.href).toContain('chamber=house');
    expect(m.apiPath).toBe('committee/house/hswm00');
    expect(result.current.hrefFor('reports')).toBe('/committee/house/hswm00?tab=reports');
    expect(result.current.hrefFor('reports', 50)).toContain('offset=50');
    expect(result.current.oldestNote).toContain('Newest first');
    expect(result.current.empty).toContain('no bills');
    const picked = renderHookWithStore(() => useCommittee({ chamber: 'house', code: 'hswm00', tab: 'communications' }));
    await waitFor(() => expect(picked.result.current.m?.tab).toBe('communications'));
  });

  test('joint committee, sparse record: name from code, no tabs', async () => {
    stub = stubFetch({ '/api/cg/committee/joint/jsec00': { body: { committee: { isCurrent: false } } } });
    const { result } = renderHookWithStore(() => useCommittee({ chamber: 'joint', code: 'jsec00', tab: '' }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    const m = result.current.m!;
    expect(m.title).toBe('JSEC00');
    expect(m.tab).toBeUndefined();
    expect(m.tabs).toEqual([]);
    expect(m.former).toBe(true);
    expect(m.parent).toBeNull();
    expect(m.about).toEqual({ established: '', authority: '', formerNames: [] });
    expect(m.eyebrow).toBe('Joint');
    expect(m.linked[0]?.section).toBe('Meetings and hearings');
    expect(m.linked[1]?.items[0]?.label).toBe('All committee prints');
  });

  test('type names that already say committee, a library name, a named committee and a parent with no name', async () => {
    stub = stubFetch({
      '/api/cg/committee/house/a': { body: { committee: { type: 'Select Committee', history: [{ startDate: '2020-01-01', libraryOfCongressName: 'Library Name' }], parent: {}, subcommittees: [{ url }] } } },
      '/api/cg/committee/house/b': { body: { committee: { name: 'Named', history: [{ committeeTypeCode: 'Select' }] } } },
    });
    const a = renderHookWithStore(() => useCommittee({ chamber: 'house', code: 'a', tab: '' }));
    await waitFor(() => expect(a.result.current.m).toBeTruthy());
    expect(a.result.current.m?.title).toBe('Library Name');
    expect(a.result.current.m?.eyebrow).toBe('House · Select Committee');
    expect(a.result.current.m?.parent?.label).toBe('');
    expect(a.result.current.m?.subcommittees[0]?.label).toBe('');
    const b = renderHookWithStore(() => useCommittee({ chamber: 'house', code: 'b', tab: '' }));
    await waitFor(() => expect(b.result.current.m).toBeTruthy());
    expect(b.result.current.m?.title).toBe('Named');
    expect(b.result.current.m?.eyebrow).toBe('House · Select committee');
  });

  test('refresh and errors', async () => {
    stub = stubFetch({ '/api/cg/committee/house/hswm00': { body: committee() }, '/api/cg/committee/house/bad': { status: 500, body: { error: 'x' } } });
    const { result } = renderHookWithStore(() => useCommittee({ chamber: 'house', code: 'hswm00', tab: '' }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    expect(result.current.n).toBe(0);
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.n).toBe(1));
    await waitFor(() => expect(stub.callsTo('/api/cg/committee/house/hswm00')).toHaveLength(2));
    const bad = renderHookWithStore(() => useCommittee({ chamber: 'house', code: 'bad', tab: '' }));
    await waitFor(() => expect(bad.result.current.q.error).toBeTruthy());
  });
});

describe('useReport', () => {
  const R = '/api/cg/committee-report/119/hrpt/106';
  const report = (over: object = {}) => ({
    committeeReports: [
      {
        citation: 'H. Rept. 119-106',
        chamber: 'House',
        issueDate: '2025-05-01',
        sessionNumber: 1,
        title: 'A report',
        isConferenceReport: true,
        associatedBill: [{ congress: 119, type: 'HR', number: '1', url: 'https://api.congress.gov/v3/bill/119/hr/1?format=json' }],
        associatedTreaties: [{ congress: 118, number: 5, part: 'A', url: 'https://api.congress.gov/v3/treaty/118/5?format=json' }],
        committees: [{ name: 'Ways and Means', url }],
        ...over,
      },
      { citation: 'part 2' },
    ],
  });

  test('model, parts and text links', async () => {
    stub = stubFetch({
      [R]: { body: report() },
      [`${R}/text`]: { body: { text: [{ formats: [{ type: 'PDF', url: 'u1' }, { type: 'Formatted Text', url: 'u2', isErrata: 'Y' }] }, { type: 'HTML', url: 'u3' }] } },
    });
    const { result } = renderHookWithStore(() => useReport({ congress: 119, type: 'hrpt', number: 106 }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    await waitFor(() => expect(result.current.textList).toHaveLength(3));
    const m = result.current.m!;
    expect(m.eyebrow).toBe('H. Rept. 119-106 · 119th Congress');
    expect(m.conference).toBe(true);
    expect(m.title).toBe('A report');
    expect(m.site).toBe('https://www.congress.gov/congressional-report/119th-congress/house-report/106');
    expect(m.facts.find((f) => f.k === 'Parts')?.v).toBe(2);
    expect(m.linked.map((g) => g.items.length)).toEqual([1, 1, 1]);
    expect(m.apiPath).toBe('committee-report/119/hrpt/106');
    expect(result.current.textList.map((t) => t.label)).toEqual(['PDF', 'Formatted Text (errata)', 'HTML']);
    expect(result.current.refreshing).toBe(false);
  });

  test('sparse single-part report and the other types', async () => {
    stub = stubFetch({
      '/api/cg/committee-report/119/srpt/3': { body: { committeeReports: [{}] } },
      '/api/cg/committee-report/119/srpt/3/text': { body: {} },
      '/api/cg/committee-report/119/erpt/4': { body: { committeeReports: [{ citation: 'Ex. Rept.' }] } },
      '/api/cg/committee-report/119/erpt/4/text': { body: {} },
      '/api/cg/committee-report/119/xrpt/5': { body: { committeeReports: [{ citation: 'X' }] } },
      '/api/cg/committee-report/119/xrpt/5/text': { body: {} },
    });
    const a = renderHookWithStore(() => useReport({ congress: 119, type: 'srpt', number: 3 }));
    await waitFor(() => expect(a.result.current.m).toBeTruthy());
    expect(a.result.current.m?.title).toBe('');
    expect(a.result.current.m?.crumbs.at(-1)).toEqual(['Report 3', null]);
    expect(a.result.current.m?.facts.find((f) => f.k === 'Parts')?.v).toBeNull();
    expect(a.result.current.m?.site).toContain('senate-report');
    const e = renderHookWithStore(() => useReport({ congress: 119, type: 'erpt', number: 4 }));
    await waitFor(() => expect(e.result.current.m).toBeTruthy());
    expect(e.result.current.m?.site).toContain('executive-report');
    expect(e.result.current.m?.title).toBe('Ex. Rept.');
    const x = renderHookWithStore(() => useReport({ congress: 119, type: 'xrpt' as 'hrpt', number: 5 }));
    await waitFor(() => expect(x.result.current.m).toBeTruthy());
    expect(x.result.current.m?.site).toContain('house-report');
  });

  test('refresh refetches the report and its text', async () => {
    stub = stubFetch({ [R]: { body: report() }, [`${R}/text`]: { body: {} } });
    const { result } = renderHookWithStore(() => useReport({ congress: 119, type: 'hrpt', number: 106 }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    await waitFor(() => expect(result.current.text.isSuccess).toBe(true));
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(`${R}/text`)).toHaveLength(2));
  });
});

describe('usePrint', () => {
  const P = '/api/cg/committee-print/119/house/48144';
  test('model and text', async () => {
    stub = stubFetch({
      [P]: {
        body: {
          committeePrint: [{ citation: '119-1', title: 'A print', chamber: 'House', number: '5', associatedBills: [{ congress: 119, type: 'HR', number: '1' }], committees: [{ name: 'Ways and Means', url }] }],
        },
      },
      [`${P}/text`]: { body: { text: [{ type: 'PDF', url: 'u' }] } },
    });
    const { result } = renderHookWithStore(() => usePrint({ congress: 119, chamber: 'house', jacket: 48144 }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    await waitFor(() => expect(result.current.textList).toHaveLength(1));
    const m = result.current.m!;
    expect(m.title).toBe('A print');
    expect(m.eyebrow).toBe('Committee print 119-1 · House · 119th Congress');
    expect(m.crumbs.at(-1)).toEqual(['CP 119-1', null]);
    expect(m.apiPath).toBe('committee-print/119/house/48144');
    expect(m.linked.map((g) => g.items.length)).toEqual([1, 1]);
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(P)).toHaveLength(2));
  });

  test('a bare print', async () => {
    stub = stubFetch({ [P]: { body: { committeePrint: [{}] } }, [`${P}/text`]: { body: {} } });
    const { result } = renderHookWithStore(() => usePrint({ congress: 119, chamber: 'house', jacket: 48144 }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    expect(result.current.m?.title).toBe('Jacket 48144');
    expect(result.current.m?.eyebrow).toBe('Committee print · 119th Congress');
    expect(result.current.m?.crumbs.at(-1)).toEqual(['Jacket 48144', null]);
    expect(result.current.textList).toEqual([]);
  });
});

describe('useMeeting', () => {
  const M = '/api/cg/committee-meeting/119/house/123';
  const meeting = {
    committeeMeeting: {
      chamber: 'House',
      type: 'Hearing',
      title: 'A hearing',
      date: '2025-03-04T15:00:00Z',
      meetingStatus: 'Rescheduled',
      location: { room: '1100', building: 'Longworth', address: { city: 'DC' } },
      committees: [{ name: 'Ways and Means', url }],
      meetingDocuments: [
        { url: 'https://x.gov/a.pdf', name: 'Doc A', documentType: 'Text', format: 'PDF', description: 'desc' },
        { url: 'ftp://nope', name: 'bad' },
        { url: 'https://x.gov/b.pdf', documentType: 'Bill', description: undefined },
      ],
      witnessDocuments: [{ url: 'https://x.gov/w%20one.pdf', documentType: 'Statement', format: 'PDF' }, { url: 'https://x.gov/', documentType: 'Bio' }],
      videos: [{ url: 'https://youtube.com/watch' }, { url: 'https://senate.gov/v' }, { url: 'https://house.gov/v' }, { url: 'https://other.org/v' }, { url: 'javascript:x' }],
      witnesses: [{ name: 'Jane', position: 'CEO', organization: 'Org' }, {}],
      relatedItems: {
        bills: [{ congress: 119, type: 'HR', number: '1' }],
        nominations: [{ number: '12', part: '3', congress: 119, url: 'https://api.congress.gov/v3/nomination/119/12-3?format=json' }, { number: '13', part: '0' }],
        treaties: [{ congress: 118, number: 5 }],
      },
      hearingTranscript: [{ jacketNumber: 50, url: 'https://api.congress.gov/v3/hearing/119/house/50?format=json' }, { jacketNumber: 51 }],
    },
  };

  test('model: location, docs, videos, witnesses and linked records', async () => {
    stub = stubFetch({ [M]: { body: meeting } });
    const { result } = renderHookWithStore(() => useMeeting({ congress: 119, chamber: 'house', id: '123' }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    const m = result.current.m!;
    expect(m.title).toBe('A hearing');
    expect(m.eyebrow).toBe('House hearing · 119th Congress');
    expect(m.status).toEqual({ label: 'Rescheduled', tone: 'president' });
    expect(m.site).toBe('https://www.congress.gov/event/119th-congress/house-event/123');
    expect(m.facts.find((f) => f.k === 'Where')?.v).toContain('1100 Longworth');
    expect(m.docs.map((d) => d.label)).toEqual(['Doc A', 'Bill', 'Statement', 'Bio']);
    expect(m.docs[2]?.sub).toContain('w one.pdf');
    expect(m.videos.map((v) => v.label)).toEqual(['YouTube', 'Senate.gov', 'House.gov', 'congress.gov']);
    expect(m.witnesses).toEqual([{ name: 'Jane', role: 'CEO · Org' }, { name: '', role: '' }]);
    expect(m.hasMain).toBe(true);
    expect(m.linked.find((g) => g.section === 'Related nominations')?.items.map((i) => i.label)).toEqual(['PN12-3', 'PN13']);
    expect(m.linked.find((g) => g.section === 'Hearing transcript')?.items.map((i) => i.href)).toEqual(['/hearing/119/house/50', '/hearing/119/house/51']);
    expect(m.apiPath).toBe('committee-meeting/119/house/123');
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(M)).toHaveLength(2));
  });

  test('a bare meeting', async () => {
    stub = stubFetch({ [M]: { body: { committeeMeeting: { chamber: 'House' } } } });
    const { result } = renderHookWithStore(() => useMeeting({ congress: 119, chamber: 'house', id: '123' }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    const m = result.current.m!;
    expect(m.title).toBe('Event 123');
    expect(m.eyebrow).toBe('House meeting · 119th Congress');
    expect(m.status).toBeNull();
    expect(m.hasMain).toBe(false);
    expect(m.facts.find((f) => f.k === 'Where')?.v).toBe('');
  });

  test('a location with only an address', async () => {
    stub = stubFetch({ [M]: { body: { committeeMeeting: { chamber: 'House', location: { address: '1 St' }, witnessDocuments: [{ url: 'https://x.gov/' }] } } } });
    const { result } = renderHookWithStore(() => useMeeting({ congress: 119, chamber: 'house', id: '123' }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    expect(result.current.m?.facts.find((f) => f.k === 'Where')?.v).toBe('1 St');
  });
});

describe('useHearing', () => {
  const H = '/api/cg/hearing/119/house/50';
  test('model, then a sparse one', async () => {
    stub = stubFetch({
      [H]: {
        body: {
          hearing: {
            citation: 'H. Hrg. 1',
            chamber: 'House',
            title: 'A hearing',
            part: '2',
            dates: [{ date: '2025-01-01' }, { date: '2025-01-02' }],
            committees: [{ name: 'Ways and Means', url }],
            associatedMeeting: { eventId: '123', url: 'https://api.congress.gov/v3/committee-meeting/119/house/123?format=json' },
            formats: [{ type: 'PDF', url: 'u' }],
          },
        },
      },
      '/api/cg/hearing/119/house/51': { body: { hearing: {} } },
    });
    const { result } = renderHookWithStore(() => useHearing({ congress: 119, chamber: 'house', jacket: 50 }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    const m = result.current.m!;
    expect(m.title).toBe('A hearing');
    expect(m.eyebrow).toBe('H. Hrg. 1 · House · 119th Congress');
    expect(m.transcript).toEqual([{ type: 'PDF', url: 'u' }]);
    expect(m.facts.find((f) => f.k === 'Held')?.v).toContain(',');
    expect(m.linked[1]?.items[0]).toMatchObject({ label: 'Event 123', sub: 'Committee meeting page' });
    expect(m.apiPath).toBe('hearing/119/house/50');
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(H)).toHaveLength(2));
    const s = renderHookWithStore(() => useHearing({ congress: 119, chamber: 'house', jacket: 51 }));
    await waitFor(() => expect(s.result.current.m).toBeTruthy());
    expect(s.result.current.m?.title).toBe('Hearing 51');
    expect(s.result.current.m?.eyebrow).toBe('Hearing · 119th Congress');
    expect(s.result.current.m?.transcript).toEqual([]);
    expect(s.result.current.m?.linked[1]?.items).toEqual([]);
    expect(s.result.current.m?.crumbs.at(-1)).toEqual(['Jacket 51', null]);
  });
});

describe("useHearing's witnesses", () => {
  const H = '/api/cg/hearing/119/senate/7';
  // The meeting's Congress, chamber and event differ from the hearing's: they come from the url.
  const M = '/api/cg/committee-meeting/118/house/456';
  const link = { eventId: '999', url: 'https://api.congress.gov/v3/committee-meeting/118/house/456?format=json' };
  const hearing = (associatedMeeting?: object) => ({ body: { hearing: { title: 'A hearing', associatedMeeting } } });
  const render = () => renderHookWithStore(() => useHearing({ congress: 119, chamber: 'senate', jacket: 7 }));
  const meetingCalls = () => stub.calls.filter((c) => c.path.includes('committee-meeting'));

  test("the linked meeting's, in its order; refresh reloads it", async () => {
    stub = stubFetch({
      [H]: hearing(link),
      [M]: { body: { committeeMeeting: { witnesses: [{ name: 'Mr. B', position: 'CEO', organization: 'Org' }, { name: 'Dr. A' }] } } },
    });
    const { result } = render();
    await waitFor(() => expect(result.current.m?.witnesses).toEqual([{ name: 'Mr. B', role: 'CEO · Org' }, { name: 'Dr. A', role: '' }]));
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(M)).toHaveLength(2));
    expect(result.current.m?.witnesses).toHaveLength(2);
  });

  test('a meeting that cannot be read again says so, and keeps its witnesses', async () => {
    stub = stubFetch({ [H]: hearing(link), [M]: { body: { committeeMeeting: { witnesses: [{ name: 'A' }] } } } });
    const { result } = render();
    await waitFor(() => expect(result.current.m?.witnesses).toHaveLength(1));
    stub.set({ [M]: { status: 500, body: { error: 'x' } } });
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.witnessesFailed).toMatchObject({ kept: true }));
    expect(result.current.m?.witnesses).toHaveLength(1);
  });

  test('the hearing shows before the meeting answers', async () => {
    stub = stubFetch({ [H]: hearing(link), [M]: { body: { committeeMeeting: { witnesses: [{ name: 'A' }] } } } });
    const release = stub.hold(M);
    const { result } = render();
    await waitFor(() => expect(result.current.m?.title).toBe('A hearing'));
    expect(result.current.m?.witnesses).toEqual([]);
    release();
    await waitFor(() => expect(result.current.m?.witnesses).toHaveLength(1));
  });

  test('a linked meeting of no chamber is asked for as it is', async () => {
    const path = '/api/cg/committee-meeting/118/nochamber/456';
    stub = stubFetch({ [H]: hearing({ url: 'https://api.congress.gov/v3/committee-meeting/118/nochamber/456' }), [path]: { body: { committeeMeeting: { witnesses: [{ name: 'A' }] } } } });
    const { result } = render();
    await waitFor(() => expect(result.current.m?.witnesses).toHaveLength(1));
  });

  test.each([
    ['no link', undefined],
    ['a link with no url', { eventId: '456' }],
    ['a link that does not parse', { eventId: '456', url: 'https://api.congress.gov/v3/committee-meeting/118/other/456' }],
  ])('%s: no request, no witnesses', async (_, associatedMeeting) => {
    stub = stubFetch({ [H]: hearing(associatedMeeting) });
    const { result } = render();
    await waitFor(() => expect(result.current.m?.title).toBe('A hearing'));
    expect(result.current.m?.witnesses).toEqual([]);
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(H)).toHaveLength(2));
    expect(meetingCalls()).toEqual([]);
  });

  test.each([
    ['a meeting without witnesses', { body: { committeeMeeting: {} } }],
    ['a failed meeting request', { status: 500, body: { error: 'x' } }],
  ])('%s: no witnesses and no error', async (_, reply) => {
    stub = stubFetch({ [H]: hearing(link), [M]: reply });
    const { result } = render();
    await waitFor(() => expect(meetingCalls()).toHaveLength(1));
    await waitFor(() => expect(result.current.m?.title).toBe('A hearing'));
    expect(result.current.m?.witnesses).toEqual([]);
    expect(result.current.q.error).toBeUndefined();
    // Only a failed request says so; the page offers it again.
    await waitFor(() => expect(Boolean(result.current.witnessesFailed)).toBe('status' in reply));
    act(() => result.current.witnessesFailed?.retry());
    await waitFor(() => expect(meetingCalls()).toHaveLength('status' in reply ? 2 : 1));
  });
});

test('useMeeting asks for a meeting of no chamber at its own path and calls it joint', async () => {
  const path = '/api/cg/committee-meeting/119/nochamber/338960';
  stub = stubFetch({ [path]: { body: { committeeMeeting: { title: 'T', hearingTranscript: [{ jacketNumber: 7 }] } } } });
  const { result } = renderHookWithStore(() => useMeeting({ congress: 119, chamber: 'nochamber', id: '338960' }));
  await waitFor(() => expect(result.current.m?.bandLabel).toBe('Joint meeting'));
  expect(result.current.m?.apiPath).toBe('committee-meeting/119/nochamber/338960');
  expect(result.current.m?.site).toContain('joint-event/338960');
  expect(result.current.m?.moreLinks[0]?.label).toBe('All committee meetings');
  expect(result.current.m?.linked.find((g) => g.section === 'Hearing transcript')?.items[0]?.href).toBe('/hearing/119/joint/7');
});
