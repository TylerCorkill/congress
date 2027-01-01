import { afterEach, describe, expect, test } from '@jest/globals';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { makeStore } from '../store';
import { COLLECTIONS, houseCommRows, nominationRows, reportRows, senateCommRows } from './collections';
import { COLLECTION_KEYS } from './keys';

let stub: FetchStub;
afterEach(() => stub?.restore());

// One row per COLLECTIONS key: the list calls (no sub, and the sub choice), the response array
// key and an item, and (where the list needs a detail per row) the detail call.
type Case = {
  key: string;
  congress?: number;
  sub?: string;
  /** Paths the list calls (plain, then with `sub`). */
  list: [string, string?];
  array: string;
  item: Record<string, unknown>;
  detail?: { path: string; body: unknown };
};

const C = 119;
const CASES: Case[] = [
  { key: 'amendments', sub: 'hamdt', list: [`/amendment/${C}`, `/amendment/${C}/hamdt`], array: 'amendments', item: { congress: C, type: 'HAMDT', number: '12' }, detail: { path: `/amendment/${C}/hamdt/12`, body: { amendment: { purpose: 'p' } } } },
  { key: 'summaries', sub: 'hr', list: [`/summaries/${C}`, `/summaries/${C}/hr`], array: 'summaries', item: { bill: { congress: C, type: 'HR', number: '1' } } },
  { key: 'house-votes', sub: '1', list: [`/house-vote/${C}`, `/house-vote/${C}/1`], array: 'houseRollCallVotes', item: { congress: C, sessionNumber: 1, rollCallNumber: 190 }, detail: { path: `/house-vote/${C}/1/190`, body: { houseRollCallVote: {} } } },
  { key: 'nominations', list: [`/nomination/${C}`], array: 'nominations', item: { congress: C, number: 1272, partNumber: '5' } },
  { key: 'treaties', list: [`/treaty/${C}`], array: 'treaties', item: { congressReceived: C, number: 5 }, detail: { path: `/treaty/${C}/5`, body: { treaty: [{}] } } },
  { key: 'committees', sub: 'house', list: [`/committee/${C}`, `/committee/${C}/house`], array: 'committees', item: { systemCode: 'hswm00', chamber: 'House' } },
  { key: 'reports', sub: 'hrpt', list: [`/committee-report/${C}`, `/committee-report/${C}/hrpt`], array: 'reports', item: { congress: C, type: 'HRPT', number: 106, part: 1 }, detail: { path: `/committee-report/${C}/hrpt/106`, body: { committeeReports: [{}] } } },
  { key: 'prints', sub: 'house', list: [`/committee-print/${C}`, `/committee-print/${C}/house`], array: 'committeePrints', item: { congress: C, chamber: 'House', jacketNumber: 48144 }, detail: { path: `/committee-print/${C}/house/48144`, body: { committeePrint: [{}] } } },
  { key: 'meetings', sub: 'senate', list: [`/committee-meeting/${C}`, `/committee-meeting/${C}/senate`], array: 'committeeMeetings', item: { congress: C, chamber: 'Senate', eventId: '123' }, detail: { path: `/committee-meeting/${C}/senate/123`, body: { committeeMeeting: {} } } },
  { key: 'hearings', sub: 'house', list: [`/hearing/${C}`, `/hearing/${C}/house`], array: 'hearings', item: { congress: C, chamber: 'House', jacketNumber: 50 }, detail: { path: `/hearing/${C}/house/50`, body: { hearing: {} } } },
  { key: 'house-communications', sub: 'ec', list: [`/house-communication/${C}`, `/house-communication/${C}/ec`], array: 'houseCommunications', item: { congress: C, number: 7, communicationType: { code: 'EC' } }, detail: { path: `/house-communication/${C}/ec/7`, body: { houseCommunication: { abstract: 'a' } } } },
  { key: 'senate-communications', sub: 'pm', list: [`/senate-communication/${C}`, `/senate-communication/${C}/pm`], array: 'senateCommunications', item: { congress: C, number: 7, communicationType: { code: 'PM' } }, detail: { path: `/senate-communication/${C}/pm/7`, body: { senateCommunication: { abstract: 'a' } } } },
  { key: 'requirements', list: ['/house-requirement'], array: 'houseRequirements', item: { number: 8070 }, detail: { path: '/house-requirement/8070', body: { houseRequirement: {} } } },
  { key: 'daily-record', list: ['/daily-congressional-record'], array: 'dailyCongressionalRecord', item: { volumeNumber: 170, issueNumber: 1 }, detail: { path: '/daily-congressional-record/170/1', body: { issue: {} } } },
  { key: 'bound-record', sub: '2024', list: ['/bound-congressional-record', '/bound-congressional-record/2024'], array: 'boundCongressionalRecord', item: { date: '2024-01-03', volumeNumber: 170 } },
  { key: 'crs', list: ['/crsreport'], array: 'CRSReports', item: { id: 'R1' } },
  { key: 'congresses', list: ['/congress'], array: 'congresses', item: { name: '119th Congress' } },
];

const url = (p: string) => `/api/cg${p}`;
const run = (c: Case, sub: string, body: unknown, force = false) => {
  const store = makeStore({ config: { demoKey: false } });
  return COLLECTIONS[c.key]!.list(store.dispatch, { congress: C, sub, offset: 20, limit: 10, force });
};

describe('COLLECTIONS registry', () => {
  test('has a case for every key', () => {
    expect(CASES.map((c) => c.key).sort()).toEqual([...COLLECTION_KEYS].sort());
    expect(Object.keys(COLLECTIONS).sort()).toEqual([...COLLECTION_KEYS].sort());
  });
});

describe.each(CASES)('$key', (c) => {
  const col = COLLECTIONS[c.key]!;
  const listBody = (extra: object = {}) => ({ [c.array]: [c.item], pagination: { count: 42 }, ...extra });

  test('list: plain call, paging params, total from pagination', async () => {
    stub = stubFetch({ [url(c.list[0])]: { body: listBody() } });
    const r = await run(c, '', null);
    expect(r).toEqual({ items: [c.item], total: 42 });
    const call = stub.callsTo(url(c.list[0]))[0]!;
    expect(call.query.get('offset')).toBe('20');
    expect(call.query.get('limit')).toBe('10');
    expect(call.headers['cache-control']).toBeUndefined();
  });

  if (c.list[1]) {
    test('list: the sub-filter picks its own endpoint', async () => {
      stub = stubFetch({ [url(c.list[1]!)]: { body: listBody() } });
      const r = await run(c, c.sub!, null);
      expect(r.items).toEqual([c.item]);
      expect(stub.callsTo(url(c.list[0]))).toHaveLength(0);
    });
  }

  test('list: force sends no-cache; no pagination counts the items; an empty body is empty', async () => {
    stub = stubFetch({ [url(c.list[0])]: { body: { [c.array]: [c.item] } } });
    const forced = await run(c, '', null, true);
    expect(forced.total).toBe(1);
    expect(stub.callsTo(url(c.list[0]))[0]?.headers['cache-control']).toBe('no-cache');
    stub.restore();
    stub = stubFetch({ [url(c.list[0])]: { body: {} } });
    expect(await run(c, '', null)).toEqual({ items: [], total: 0 });
  });

  if (c.detail) {
    test('enrich: loads the row detail', async () => {
      stub = stubFetch({ [url(c.detail!.path)]: { body: c.detail!.body } });
      const load = col.enrich?.(c.item);
      expect(load).toBeTruthy();
      const store = makeStore({ config: { demoKey: false } });
      await load!(store.dispatch);
      expect(stub.callsTo(url(c.detail!.path))).toHaveLength(1);
    });
  } else {
    test('has no enrich (the list has everything)', () => {
      expect(col.enrich).toBeUndefined();
    });
  }
});

test('one record sent as an object is a list of one, counted as one', async () => {
  stub = stubFetch({ [url('/crsreport')]: { body: { CRSReports: { id: 'R1' } } } });
  const r = await COLLECTIONS.crs!.list(makeStore({ config: { demoKey: false } }).dispatch, { congress: 0, sub: '', offset: 0, limit: 50 });
  expect(r).toEqual({ items: [{ id: 'R1' }], total: 1 });
});

describe('enrich variants', () => {
  test('treaties with a suffix load the partition', async () => {
    stub = stubFetch({ [url(`/treaty/${C}/5/A`)]: { body: { treaty: [{}] } } });
    const store = makeStore({ config: { demoKey: false } });
    await COLLECTIONS['treaties']!.enrich?.({ congressReceived: C, number: 5, suffix: 'A' })?.(store.dispatch);
    expect(stub.callsTo(url(`/treaty/${C}/5/A`))).toHaveLength(1);
  });

  test('communications: a missing body becomes {}', async () => {
    stub = stubFetch({ [url(`/house-communication/${C}/ec/7`)]: { body: {} }, [url(`/senate-communication/${C}/ec/7`)]: { body: {} } });
    const store = makeStore({ config: { demoKey: false } });
    const item = { congress: C, number: 7, communicationType: { code: 'EC' } };
    await expect(houseCommRows.enrich?.(item)?.(store.dispatch)).resolves.toEqual({});
    await expect(senateCommRows.enrich?.(item)?.(store.dispatch)).resolves.toEqual({});
  });

  test('exported row configs (nominations, reports) carry their pieces', () => {
    expect(nominationRows.keyOf?.({ congress: C, number: 1272, partNumber: '5' }, 0)).toBe(`${C}-1272-5`);
    expect(typeof reportRows.enrich).toBe('function');
  });
});
