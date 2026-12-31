import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { waitFor } from '@testing-library/react';
import { holdDate } from '@congress/test-utils/clock';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { makeStore } from '../store';
import { committeeArg, useCommittee, useHearing, useMeeting, useOtherPrints, usePrint, useReport } from './committees';

// The sentences, facts and lookups the record pages draw.

let stub: FetchStub;
beforeEach(() => holdDate(Date.UTC(2026, 11, 20, 12)));
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

const plain = (s?: string) => s?.replace(/\u00a0/g, ' ');
const rows = (glance: { label: string; value: string }[]) => glance.map((f) => [f.label, f.value]);
const api = (path: string) => `https://api.congress.gov/v3/${path}?format=json`;
const demo = () => ({ store: makeStore({ config: { demoKey: true } }) });

async function model<M>(hook: () => { m?: M }) {
  const view = renderHookWithStore(hook);
  await waitFor(() => expect(view.result.current.m).toBeTruthy());
  return () => view.result.current.m!;
}

test('committeeArg reads the url, else the code', () => {
  expect(committeeArg({ url: api('committee/House/HSZS00'), systemCode: 'x' })).toEqual({ chamber: 'house', committeeCode: 'hszs00' });
  expect(committeeArg({ systemCode: 'SSJU00' })).toEqual({ chamber: 'senate', committeeCode: 'ssju00' });
  expect(committeeArg({ systemCode: 'jsec00' })).toEqual({ chamber: 'joint', committeeCode: 'jsec00' });
  expect(committeeArg({ systemCode: 'zz' })).toBeNull();
  expect(committeeArg({})).toBeNull();
});

describe('useCommittee', () => {
  const path = (code: string) => `/api/cg/committee/senate/${code}`;
  const of = (code: string) => model(() => useCommittee({ chamber: 'senate', code, tab: '' }));

  test('a full record', async () => {
    stub = stubFetch({
      [path('ssju00')]: {
        body: {
          committee: {
            type: 'Standing',
            isCurrent: true,
            committeeWebsiteUrl: 'https://www.judiciary.senate.gov/about?x=1',
            history: [
              { startDate: '1900-01-03T05:00:00Z', officialName: 'Judiciary', endDate: '1946-01-02T05:00:00Z' },
              { startDate: '1816-12-10T05:00:00Z', libraryOfCongressName: 'Old Judiciary' },
              { startDate: '1947-01-03T05:00:00Z', officialName: 'Committee on the Judiciary', establishingAuthority: 'Rule XXV' },
              { officialName: 'Undated', endDate: '1800-01-01' },
              { startDate: '1820-01-01' },
            ],
            bills: { count: 41207 },
            reports: { count: 180 },
            nominations: { count: 5602 },
            communications: { count: 0 },
          },
        },
      },
    });
    const m = (await of('ssju00'))();
    expect(m.bandLabel).toBe('Senate committee');
    expect(plain(m.sentence)).toBe('A standing committee since December 10, 1816');
    expect(m.counts.map((c) => [c.key, c.label, c.count])).toEqual([
      ['bills', 'Bills referred', 41207],
      ['nominations', 'Nominations', 5602],
      ['reports', 'Reports', 180],
    ]);
    expect(rows(m.glance)).toEqual([
      ['Chamber', 'Senate'],
      ['Type', 'Standing'],
      ['Since', '1816'],
      ['Website', 'judiciary.senate.gov'],
      ['Establishing authority', 'Rule XXV'],
    ]);
    expect(m.glance[3]?.links).toEqual([{ label: 'judiciary.senate.gov', href: 'https://www.judiciary.senate.gov/about?x=1' }]);
    expect(m.newestNote).toBe('Newest first.');
    expect(m.subcommitteesNote).toBe('Current and past.');
  });

  test('former names, with what is known of their dates', async () => {
    stub = stubFetch({
      [path('a')]: {
        body: {
          committee: {
            type: 'Select',
            isCurrent: false,
            history: [
              { startDate: '1990-01-03', endDate: '1995-01-03', officialName: 'Now' },
              { startDate: '1980-01-03', endDate: '1989-01-03', officialName: 'Both' },
              { startDate: '1970-01-03', officialName: 'From' },
              { endDate: '1969-01-03', officialName: 'Until' },
              { officialName: 'Neither' },
              { startDate: '1960-01-03' },
            ],
          },
        },
      },
    });
    const m = (await of('a'))();
    expect(plain(m.sentence)).toBe('A former select committee, from January 3, 1960 to January 3, 1995');
    expect(rows(m.glance)).toContainEqual(['Established', '1960']);
    expect(m.formerNames).toEqual(
      expect.arrayContaining([
        { name: 'Both', dates: 'January 3, 1980 – January 3, 1989' },
        { name: 'From', dates: 'from January 3, 1970' },
        { name: 'Until', dates: 'until January 3, 1969' },
        { name: 'Neither', dates: '' },
      ]),
    );
    expect(m.formerNames).toHaveLength(4);
  });

  test('a subcommittee, a sparse record and one with only a name', async () => {
    stub = stubFetch({
      [path('sub')]: { body: { committee: { type: 'Subcommittee', parent: { name: 'Committee on the Judiciary' }, history: [{ startDate: '2025-01-03' }] } } },
      [path('sparse')]: { body: { committee: { history: [{ endDate: '2000-01-01' }], isCurrent: false } } },
      [path('bare')]: { body: { committee: { name: 'Only A Name' } } },
    });
    const sub = (await of('sub'))();
    expect(sub.bandLabel).toBe('Senate subcommittee');
    expect(plain(sub.sentence)).toBe('A subcommittee of the Committee on the Judiciary since January 3, 2025');
    const sparse = (await of('sparse'))();
    expect(plain(sparse.sentence)).toBe('A former committee, until January 1, 2000');
    const bare = (await of('bare'))();
    expect(bare.sentence).toBe('');
    expect(bare.counts).toEqual([]);
    expect(rows(bare.glance)).toEqual([['Chamber', 'Senate']]);
  });
});

describe('useReport', () => {
  const R = '/api/cg/committee-report/118/hrpt/168';
  const committee = (name: string, code: string) => ({ name, systemCode: code, url: api(`committee/house/${code}`) });
  const bill = { congress: 118, type: 'HR', number: '1' };
  const useIt = () => useReport({ congress: 118, type: 'hrpt', number: 168 });
  const stubReport = (committeeReports: object[], text: object[] = []) => {
    stub = stubFetch({
      [R]: { body: { committeeReports } },
      [`${R}/text`]: { body: { text } },
      '/api/cg/bill/118/hr/1': { body: { bill: { title: 'Lower Energy Costs Act' } } },
      '/api/cg/bill/118/s/2': { status: 500, body: { error: 'x' } },
    });
  };

  test('two parts, each with its committee and date, and what they cover', async () => {
    stubReport(
      [
        { part: 2, issueDate: '2023-12-09T05:00:00Z', committees: [committee('Natural Resources Committee', 'hsii00')], associatedBill: [bill, { congress: 118, type: 'S', number: '2' }] },
        { part: 1, issueDate: '2023-11-01T05:00:00Z', committees: [committee('Agriculture Committee', 'hsag00')], associatedBill: [bill], congress: 118, chamber: 'House', sessionNumber: 1, title: 'A REPORT ON THE ACT', isConferenceReport: true, associatedTreaties: [{ congress: 118, number: 5, part: 'A', url: api('treaty/118/5') }] },
      ],
      [{ type: 'PDF', url: 'https://x/a.pdf' }],
    );
    const view = renderHookWithStore(useIt);
    await waitFor(() => expect(view.result.current.covers[0]?.title).toBe('Lower Energy Costs Act'));
    await waitFor(() => expect(view.result.current.readLinks).toEqual([{ label: 'Open the PDF', url: 'https://x/a.pdf' }]));
    const m = view.result.current.m!;
    expect(m.bandLabel).toBe('House Report 118-168');
    expect(m.sentence).toBe('Filed in two parts. A conference report.');
    expect(m.parts.map((p) => [p.label, p.committees[0]?.label, p.date])).toEqual([
      ['Part 1', 'Agriculture Committee', 'November 1, 2023'],
      ['Part 2', 'Natural Resources Committee', 'December 9, 2023'],
    ]);
    expect(view.result.current.covers.map((c) => [c.label, c.title, c.href])).toEqual([
      ['H.R. 1', 'Lower Energy Costs Act', '/bill/118/hr/1'],
      ['S. 2', undefined, '/bill/118/s/2'],
      ['Treaty Doc. 118-5A', undefined, '/treaty/118/5'],
    ]);
  });

  test('one part', async () => {
    stubReport([{ part: 1, congress: 118, chamber: 'House', sessionNumber: 1, issueDate: '2026-12-09T05:00:00Z', title: 'PROVIDING FOR CONSIDERATION OF THE BILL (H.R. 1)', committees: [committee('Rules Committee', 'hsru00')] }]);
    const m = (await model(useIt))();
    expect(m.heading).toBe('Providing for Consideration of the Bill (H.R. 1)');
    expect(m.title).toBe('PROVIDING FOR CONSIDERATION OF THE BILL (H.R. 1)');
    expect(plain(m.sentence)).toBe('The Rules Committee filed it on December 9.');
    expect(m.parts).toEqual([]);
    expect(rows(m.glance)).toEqual([
      ['Chamber', 'House'],
      ['Issued', 'December 9, 2026'],
      ['Committee', 'Rules Committee'],
      ['Congress', '118th'],
      ['Session', '1'],
    ]);
    expect(m.glance[2]?.links).toEqual([{ label: 'Rules Committee', href: '/committee/house/hsru00' }]);
  });

  test('several committees, a part with no number, and a title alone', async () => {
    stubReport([{ title: 'Only a title', committees: [{ name: 'A' }, { systemCode: 'hsag00' }] }]);
    const m = (await model(useIt))();
    expect(m.sentence).toBe('Filed by the A.');
    expect(rows(m.glance)).toEqual([['Committees', 'A, HSAG00']]);
    expect(m.glance[0]?.links).toEqual([{ label: 'A', href: null }, { label: 'HSAG00', href: null }]);
    stub.restore();
    stubReport([{}, {}]);
    const two = (await model(useIt))();
    expect(two.heading).toBe('Report 168');
    expect(two.parts.map((p) => p.label)).toEqual(['Part 1', 'Part 2']);
    expect(rows(two.glance)).toEqual([['Parts', '2']]);
  });

  test('the demo key asks for no bill titles', async () => {
    stubReport([{ associatedBill: [bill] }]);
    const view = renderHookWithStore(useIt, demo());
    await waitFor(() => expect(view.result.current.m).toBeTruthy());
    expect(view.result.current.covers).toEqual([{ key: '118-hr-1', label: 'H.R. 1', title: undefined, href: '/bill/118/hr/1' }]);
    expect(stub.callsTo('/api/cg/bill/118/hr/1')).toEqual([]);
  });
});

describe('usePrint', () => {
  const P = '/api/cg/committee-print/119/house/62660';
  const useIt = () => usePrint({ congress: 119, chamber: 'house', jacket: 62660 });
  const stubPrint = (p: object) => {
    stub = stubFetch({ [P]: { body: { committeePrint: [p] } }, [`${P}/text`]: { body: { text: [{ type: 'Formatted Text', url: 'https://x/t' }] } } });
  };

  test('a full record', async () => {
    stubPrint({ title: 'NATIONAL DEFENSE AUTHORIZATION ACT', chamber: 'House', congress: 119, number: '119-3' });
    const view = renderHookWithStore(useIt);
    await waitFor(() => expect(view.result.current.readLinks).toEqual([{ label: 'Read the text', url: 'https://x/t' }]));
    const m = view.result.current.m!;
    expect(m.bandLabel).toBe('House Committee Print 119-3');
    expect(m.heading).toBe('National Defense Authorization Act');
    expect(m.sentence).toBe('Printed for the House in the 119th Congress');
    expect(rows(m.glance)).toEqual([['Chamber', 'House'], ['Print number', '119-3'], ['Jacket', '62660'], ['Congress', '119th']]);
  });

  test('no chamber, and only a title', async () => {
    stubPrint({ title: 'A print', chamber: 'NoChamber', congress: 119 });
    const m = (await model(useIt))();
    expect(m.bandLabel).toBe('Joint Committee Print');
    expect(m.sentence).toBe('Printed in the 119th Congress');
    expect(rows(m.glance)).toContainEqual(['Chamber', 'Joint']);
    expect(m.eyebrow).toBe('Committee print · Joint · 119th Congress');
    stub.restore();
    stubPrint({ title: 'A print' });
    const bare = (await model(useIt))();
    expect(bare.bandLabel).toBe('House Committee Print');
    expect(bare.sentence).toBe('');
    expect(rows(bare.glance)).toEqual([['Jacket', '62660'], ['Congress', '119th']]);
  });
});

describe('useOtherPrints', () => {
  const list = '/api/cg/committee-print/119';
  const item = (jacketNumber: number, chamber = 'House') => ({ jacketNumber, chamber, congress: 119 });
  const useIt = () => useOtherPrints({ congress: 119, jacket: 1 });

  test('six others, without the one being read', async () => {
    stub = stubFetch({
      [list]: { body: { committeePrints: [item(1), item(2), item(3, 'Senate'), item(9, 'NoChamber'), { jacketNumber: 10 }, item(4), item(5), item(6), item(7), item(8)] } },
      '/api/cg/committee-print/119/house/2': { body: { committeePrint: [{ citation: 'H. Prt. 119-4', title: 'ORGANIZATIONAL MEETING' }] } },
      '/api/cg/committee-print/119/senate/3': { status: 500, body: { error: 'x' } },
      're:^/api/cg/committee-print/119/house/': { body: { committeePrint: [{}] } },
    });
    const view = renderHookWithStore(useIt);
    expect(view.result.current).toEqual([]);
    await waitFor(() => expect(view.result.current).toHaveLength(6));
    expect(view.result.current.slice(0, 2)).toEqual([
      { key: 'house-2', href: '/committee-print/119/house/2', number: 'H. Prt. 119-4', title: 'Organizational Meeting', meta: 'House print · 119th Congress' },
      { key: 'senate-3', href: '/committee-print/119/senate/3', number: 'Jacket 3', title: undefined, meta: 'Senate print · 119th Congress' },
    ]);
    expect(stub.callsTo(list)[0]?.query.get('limit')).toBe('7');
  });

  test('a failed or empty list, and the demo key, give none', async () => {
    stub = stubFetch({ [list]: { status: 500, body: { error: 'x' } } });
    const failed = renderHookWithStore(useIt);
    await waitFor(() => expect(stub.callsTo(list)).toHaveLength(1));
    expect(failed.result.current).toEqual([]);
    stub.restore();
    stub = stubFetch({ [list]: { body: {} } });
    const empty = renderHookWithStore(useIt);
    await waitFor(() => expect(stub.callsTo(list)).toHaveLength(1));
    expect(empty.result.current).toEqual([]);
    const skipped = renderHookWithStore(useIt, demo());
    expect(skipped.result.current).toEqual([]);
    expect(stub.calls).toHaveLength(1);
  });
});

describe('useMeeting', () => {
  const M = '/api/cg/committee-meeting/119/house/119640';
  const useIt = () => useMeeting({ congress: 119, chamber: 'house', id: '119640' });
  const body = (committeeMeeting: object) => ({ body: { committeeMeeting } });

  test('a full record, to come', async () => {
    stub = stubFetch({ [M]: body({ chamber: 'House', type: 'Hearing', title: 'AMERICAN STRENGTH', date: '2026-12-22T15:00:00Z', meetingStatus: 'Scheduled', location: { building: 'Capitol', room: 'HVC 210' } }) });
    const m = (await model(useIt))();
    expect(m.bandLabel).toBe('House hearing');
    expect(m.heading).toBe('American Strength');
    expect(plain(m.sentence)).toBe('December 22 at 10:00 a.m., in the Capitol');
    expect(rows(m.glance).map(([k, v]) => [k, plain(v)])).toEqual([
      ['Date', 'December 22, 2026'],
      ['Time', '10:00 a.m. Eastern'],
      ['Room', 'Capitol, HVC 210'],
      ['Type', 'Hearing'],
      ['Status', 'Scheduled'],
      ['Event', '119640'],
    ]);
    expect(m.moreLinks).toEqual([{ label: 'House committee meetings, 119th Congress', href: expect.stringContaining('chamber=house') }]);
  });

  test('a past meeting still marked "Scheduled" says nothing of it', async () => {
    stub = stubFetch({ [M]: body({ date: '2026-12-16T15:00:00Z', meetingStatus: 'Scheduled' }) });
    const m = (await model(useIt))();
    expect(plain(m.sentence)).toBe('December 16 at 10:00 a.m.');
    expect(m.glance.map((f) => f.label)).not.toContain('Status');
  });

  test.each(['Canceled', 'Postponed', 'Rescheduled'])('a past %s meeting says so', async (meetingStatus) => {
    stub = stubFetch({ [M]: body({ date: '2026-12-02T18:00:00Z', meetingStatus }) });
    const m = (await model(useIt))();
    expect(m.sentence).toContain(meetingStatus);
    expect(rows(m.glance)).toContainEqual(['Status', meetingStatus]);
  });

  test('a field meeting of no chamber: no raw JSON, "Joint"', async () => {
    const address = JSON.stringify({ building_name: 'Town Hall', 'street-address': '1 Main St.', city: 'Bethlehem', state: 'PA', postal_code: '18018' });
    stub = stubFetch({ [M]: body({ chamber: 'NoChamber', location: { address } }) });
    const m = (await model(useIt))();
    expect(m.sentence).toBe('In Bethlehem, PA');
    expect(rows(m.glance)).toContainEqual(['Place', 'Town Hall, 1 Main St.']);
    expect(m.facts.find((f) => f.k === 'Where')?.v).toBe('Town Hall, 1 Main St., Bethlehem, PA 18018');
    expect(m.bandLabel).toBe('Joint meeting');
    expect(m.moreLinks[0]?.label).toBe('All committee meetings');
    expect(JSON.stringify([m.facts, m.glance, m.eyebrow])).not.toMatch(/NoChamber|building_name/);
  });

  test('only a title', async () => {
    stub = stubFetch({ [M]: body({ title: 'T' }) });
    const m = (await model(useIt))();
    expect(m.sentence).toBe('');
    expect(rows(m.glance)).toEqual([['Event', '119640']]);
  });

  const committees = [{ url: api('committee/house/hlzs00'), systemCode: 'hlzs00' }, { name: 'Named' }, { systemCode: 'hsxx00' }, {}];
  const names = (m: { linked: { items: { label: string }[] }[] }) => m.linked[0]!.items.map((i) => i.label);

  test('a committee with no name takes it from its record; one that fails keeps the code', async () => {
    stub = stubFetch({
      [M]: body({ committees }),
      '/api/cg/committee/house/hlzs00': { body: { committee: { history: [{ startDate: '2025-01-03', officialName: 'Select Committee on Zeal' }] } } },
      '/api/cg/committee/house/hsxx00': { status: 500, body: { error: 'x' } },
    });
    const release = stub.hold('/api/cg/committee/house/hlzs00');
    const m = await model(useIt);
    expect(names(m())).toEqual(['HLZS00', 'Named', 'HSXX00', '']);
    release();
    await waitFor(() => expect(names(m())).toEqual(['Select Committee on Zeal', 'Named', 'HSXX00', '']));
  });

  test('with the demo key the code stays, unasked', async () => {
    stub = stubFetch({ [M]: body({ committees }) });
    const view = renderHookWithStore(useIt, demo());
    await waitFor(() => expect(view.result.current.m).toBeTruthy());
    expect(names(view.result.current.m!)[0]).toBe('HLZS00');
    expect(stub.calls).toHaveLength(1);
  });
});

describe('useHearing', () => {
  const H = '/api/cg/hearing/119/joint/63596';
  const useIt = () => useHearing({ congress: 119, chamber: 'joint', jacket: 63596 });

  test('a full record', async () => {
    stub = stubFetch({
      [H]: {
        body: {
          hearing: {
            citation: 'H.Hrg.119',
            chamber: 'House',
            title: 'LOWERING HEALTHCARE COSTS FOR ALL AMERICANS',
            dates: [{ date: '2026-01-22' }],
            committees: [{ name: 'Energy and Commerce Committee', url: api('committee/house/hsif00') }],
            formats: [{ type: 'PDF', url: 'https://x/a.pdf' }],
          },
        },
      },
    });
    const m = (await model(useIt))();
    expect(m.bandLabel).toBe('H.Hrg.119');
    expect(m.heading).toBe('Lowering Healthcare Costs for All Americans');
    expect(plain(m.sentence)).toBe('The Energy and Commerce Committee held it on January 22.');
    expect(rows(m.glance).map(([k, v]) => [k, plain(v)])).toEqual([
      ['Held', 'January 22, 2026'],
      ['Chamber', 'House'],
      ['Committee', 'Energy and Commerce Committee'],
      ['Citation', 'H.Hrg.119'],
      ['Jacket', '63596'],
    ]);
    expect(m.readLinks).toEqual([{ label: 'Open the PDF', url: 'https://x/a.pdf' }]);
    expect(m.moreLinks.map((l) => l.href)).toEqual([expect.not.stringContaining('chamber'), expect.not.stringContaining('chamber')]);
  });

  test('sparse, and only a title', async () => {
    stub = stubFetch({ [H]: { body: { hearing: { title: 'T', part: '2', committees: [{ systemCode: 'hsif00' }] } } } });
    const m = (await model(useIt))();
    expect(m.bandLabel).toBe('Joint hearing');
    expect(m.sentence).toBe('');
    expect(rows(m.glance)).toEqual([['Committee', 'HSIF00'], ['Jacket', '63596'], ['Part', '2']]);
  });
});
