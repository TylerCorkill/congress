import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SECTIONS } from '../sections';
import { fixtureStore, requests } from '../testing/store';
import { COLLECTIONS, houseCommRows, nominationRows, reportRows, senateCommRows, treatyHref, type Collection } from './collections';
import { COLLECTION_KEYS } from './keys';
import { keyFor, listRows } from './rows';

let store: ReturnType<typeof fixtureStore>;
beforeEach(() => {
  store = fixtureStore();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const list = (key: string, a: Partial<Parameters<Collection['list']>[1]> = {}) =>
  COLLECTIONS[key].list(store.dispatch, { congress: 118, sub: '', offset: 0, limit: COLLECTIONS[key].pageSize ?? 50, ...a });

describe('the registry', () => {
  it('is in step with COLLECTION_KEYS', () => {
    expect(Object.keys(COLLECTIONS).sort()).toEqual([...COLLECTION_KEYS].sort());
  });

  it('backs every collection tab of the sections', () => {
    const tabs = SECTIONS.flatMap((s) => s.tabs.map((t) => t.collection).filter(Boolean));
    for (const k of tabs) expect(COLLECTIONS).toHaveProperty([k!]);
  });

  it('describes each collection', () => {
    for (const [k, c] of Object.entries(COLLECTIONS)) {
      expect(c.title, k).toBeTruthy();
      expect(c.head, k).toHaveLength(3);
      expect(c.blurb, k).toBeTruthy();
      if (c.sub) expect(c.sub.options[0][0], k).toBe('');
    }
  });
});

// Each collection's first recorded page (118th Congress): the list call, a row per item
// without its detail, and the first rows as a small snapshot.
const RECORDED = [
  'amendments', 'summaries', 'nominations', 'treaties', 'committees', 'reports', 'prints', 'meetings', 'hearings',
  'house-communications', 'senate-communications', 'requirements', 'daily-record', 'bound-record', 'crs', 'congresses',
];

// house-votes is recorded by session only.
const ARGS: Record<string, Partial<Parameters<Collection['list']>[1]>> = { 'house-votes': { sub: '1', limit: 250 } };

describe.each([...RECORDED, 'house-votes'])('%s', (key) => {
  it('lists the recorded page and makes a row for each item', async () => {
    const c = COLLECTIONS[key];
    const r = await list(key, ARGS[key]);
    expect(r.items.length).toBeGreaterThan(0);
    expect(r.total).toBeGreaterThanOrEqual(r.items.length);
    const items = c.sortPage ? [...r.items].sort(c.sortPage) : r.items;
    const rows = items.map((it, i) => ({ k: keyFor(c, it, i), r: c.row(it, null) }));
    // Keys are unique within the page, except for items congress.gov lists twice (the
    // 118th's committee prints repeat House jacket 57717 verbatim).
    expect(new Set(rows.map((x) => x.k)).size).toBeGreaterThanOrEqual(new Set(items.map((it) => JSON.stringify(it))).size);
    for (const { r: row } of rows) {
      expect(row.href === null || row.href?.startsWith('/')).toBe(true);
      expect(row.num || row.title || row.fallback).toBeTruthy();
    }
    expect(rows.slice(0, 2)).toMatchSnapshot();
  });
});

describe('sub-filters call their own endpoints', () => {
  it.each([
    ['amendments', 'hamdt', '/api/cg/amendment/118/hamdt?limit=50&offset=0'],
    ['summaries', 'hr', '/api/cg/summaries/118/hr?'],
    ['house-votes', '2', '/api/cg/house-vote/118/2?limit=50&offset=0'],
    ['committees', 'joint', '/api/cg/committee/118/joint?limit=250&offset=0'],
    ['reports', 'hrpt', '/api/cg/committee-report/118/hrpt?limit=50&offset=0'],
    ['prints', 'senate', '/api/cg/committee-print/118/senate?limit=50&offset=0'],
    ['meetings', 'house', '/api/cg/committee-meeting/118/house?limit=50&offset=0'],
    ['hearings', 'senate', '/api/cg/hearing/118/senate?limit=50&offset=0'],
    ['house-communications', 'ec', '/api/cg/house-communication/118/ec?limit=50&offset=0'],
    ['senate-communications', 'pom', '/api/cg/senate-communication/118/pom?limit=50&offset=0'],
    ['bound-record', '2024', '/api/cg/bound-congressional-record/2024?limit=50&offset=0'],
  ])('%s with %s', async (key, sub, url) => {
    await list(key, { sub }).catch(() => null);
    expect(requests[0].split('?')[0]).toBe(url.split('?')[0]);
  });

  it('forces a refetch past the caches', async () => {
    await list('crs');
    await list('crs', { force: true });
    expect(requests).toHaveLength(2);
    const init = vi.mocked(fetch).mock.calls[1][0] as Request;
    expect(init.headers.get('Cache-Control')).toBe('no-cache');
  });
});

describe('enrich', () => {
  const first = async (key: string, a: Partial<Parameters<Collection['list']>[1]> = {}) => (await list(key, a)).items[0];

  it('loads details only where the list lacks them', async () => {
    const amendments = (await list('amendments')).items as { description?: string; purpose?: string }[];
    const bare = amendments.find((a) => !a.description && !a.purpose);
    const described = amendments.find((a) => a.description || a.purpose);
    if (bare) expect(COLLECTIONS.amendments.enrich!(bare)).toBeTypeOf('function');
    expect(COLLECTIONS.amendments.enrich!(described ?? { description: 'x' })).toBeNull();
    expect(COLLECTIONS.summaries.enrich).toBeUndefined();
  });

  // Each enrich call goes to the detail endpoint (whether or not it's recorded).
  it.each([
    ['amendments', { congress: 118, type: 'HAMDT', number: 5 }, '/api/cg/amendment/118/hamdt/5'],
    ['house-votes', { congress: 118, sessionNumber: 2, rollCallNumber: 32 }, '/api/cg/house-vote/118/2/32'],
    ['treaties', { congressReceived: 118, number: 2 }, '/api/cg/treaty/118/2'],
    ['treaties', { congressReceived: 118, number: 2, suffix: 'A' }, '/api/cg/treaty/118/2/A'],
    ['reports', { congress: 118, type: 'HRPT', number: 1 }, '/api/cg/committee-report/118/hrpt/1'],
    ['prints', { congress: 118, chamber: 'House', jacketNumber: 1 }, '/api/cg/committee-print/118/house/1'],
    ['meetings', { congress: 118, chamber: 'House', eventId: '1' }, '/api/cg/committee-meeting/118/house/1'],
    ['hearings', { congress: 118, chamber: 'Senate', jacketNumber: 1 }, '/api/cg/hearing/118/senate/1'],
    ['house-communications', { congress: 118, communicationType: { code: 'EC' }, number: 1 }, '/api/cg/house-communication/118/ec/1'],
    ['senate-communications', { congress: 118, communicationType: { code: 'EC' }, number: 1 }, '/api/cg/senate-communication/118/ec/1'],
    ['requirements', { number: 1054 }, '/api/cg/house-requirement/1054'],
    ['daily-record', { volumeNumber: 170, issueNumber: 100 }, '/api/cg/daily-congressional-record/170/100'],
  ])('%s %j', async (key, item, url) => {
    const load = COLLECTIONS[key].enrich!(item);
    await load!(store.dispatch).catch(() => null);
    expect(requests.at(-1)?.split('?')[0]).toBe(url);
  });

  it('treats a detail without its record as empty', async () => {
    const empty = () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    const c = { congress: 118, communicationType: { code: 'EC' }, number: 77 };
    vi.mocked(fetch).mockResolvedValueOnce(empty());
    expect(await houseCommRows.enrich!(c)!(store.dispatch)).toEqual({});
    vi.mocked(fetch).mockResolvedValueOnce(empty());
    expect(await senateCommRows.enrich!(c)!(store.dispatch)).toEqual({});
  });

  it('draws rows with their recorded details', async () => {
    const rows: Record<string, unknown> = {};
    const cases: [string, unknown][] = [
      ['house-votes', { congress: 118, sessionNumber: 2, rollCallNumber: 32, legislationType: 'HR', legislationNumber: '2882', voteType: 'Yea-and-Nay', result: 'Passed', startDate: '2024-02-05T18:56:00-05:00' }],
      ['treaties', await first('treaties')],
      ['requirements', { number: 1054 }],
      ['daily-record', { volumeNumber: 170, issueNumber: 100, congress: 118, sessionNumber: 2, issueDate: '2024-06-12T04:00:00Z' }],
    ];
    for (const [key, item] of cases) {
      const c = COLLECTIONS[key];
      const detail = await c.enrich!(item)!(store.dispatch).catch(() => null);
      expect(detail, key).not.toBeNull();
      rows[key] = c.row(item, detail);
    }
    expect(rows).toMatchSnapshot();
  });
});

describe('rows with details (synthetic)', () => {
  it('amendments: titles from the detail, else the amended measure', () => {
    const a = { congress: 118, type: 'SAMDT', number: 7, latestAction: { actionDate: '2024-01-02', text: 'Amendment SA 7 not agreed to.' } };
    const row = (d: unknown) => COLLECTIONS.amendments.row(a, d);
    expect(row(null)).toMatchObject({ title: null, fallback: 'Amendment 7', side: [{ label: 'Rejected', tone: 'bad' }] });
    expect(row({ amendment: { purpose: 'P' } }).title).toBe('P');
    expect(row({ amendment: { description: 'D' } }).title).toBe('D');
    expect(row({ amendment: { amendedBill: { type: 'HR', number: 1, title: 'T' }, sponsors: [{ fullName: 'Sen. X' }] } })).toMatchObject({
      title: 'Amendment to H.R. 1: T',
      meta: [['Sen. X'], [{ bold: expect.any(String) }, ' · Amendment SA 7 not agreed to.']],
    });
    expect(row({ amendment: { amendedTreaty: { number: 3 } } }).title).toBe('Amendment to  3');
    expect(COLLECTIONS.amendments.row({ ...a, latestAction: undefined, purpose: 'Q' }, null)).toMatchObject({ title: 'Q', side: [] });
  });

  it('reports, prints, meetings, hearings', () => {
    expect(reportRows.row({ congress: 118, type: 'HRPT', number: 1, part: 2, citation: 'H. Rept. 118-1' }, { committeeReports: [{ title: 'T', issueDate: '2023-01-01', committees: [{ name: 'Rules' }], isConferenceReport: true }] } as never)).toMatchObject({
      title: 'T', side: [{ label: 'Conference' }], meta: expect.stringContaining('Rules · part 2'),
    });
    expect(reportRows.row({ congress: 118, type: 'HRPT', number: 1, part: 1 }, null)).toMatchObject({ meta: '', side: [] });
    expect(COLLECTIONS.prints.row({ congress: 118, chamber: 'House', jacketNumber: 9 }, { committeePrint: [{ citation: '118-1', title: 'T', committees: [{ name: 'C' }], associatedBills: [{ type: 'HR', number: 2 }] }] })).toMatchObject({
      num: 'CP 118-1', meta: 'C · H.R. 2',
    });
    expect(COLLECTIONS.prints.row({ congress: 118, chamber: 'House', jacketNumber: 9 }, null)).toMatchObject({ num: 'House print', fallback: 'Jacket 9' });
    expect(COLLECTIONS.meetings.row({ congress: 118, chamber: 'House', eventId: 1 }, { committeeMeeting: { title: 'M', type: 'Hearing', meetingStatus: 'Canceled', committees: [] } })).toMatchObject({
      title: 'M', side: [{ label: 'Canceled', tone: 'bad' }],
    });
    expect(COLLECTIONS.hearings.row({ congress: 118, chamber: 'Senate', jacketNumber: 5, number: 12 }, null)).toMatchObject({ num: 'Senate #12' });
    expect(COLLECTIONS.hearings.row({ congress: 118, chamber: 'Senate', jacketNumber: 5 }, { hearing: { citation: 'S.Hrg. 1', dates: [{ date: '2024-01-02' }], committees: [{ name: 'C' }] } })).toMatchObject({
      num: 'S.Hrg. 1', meta: expect.stringMatching(/ · C$/),
    });
    expect(COLLECTIONS.hearings.row({ congress: 118, chamber: 'Senate', jacketNumber: 5 }, null).num).toBe('Senate');
  });

  it('communications, requirements, CRS, congresses, nominations', () => {
    const c = { congress: 118, number: 3, communicationType: { code: 'EC', name: 'Executive Communication' }, referralDate: '2024-01-02' };
    expect(houseCommRows.row(c, { abstract: 'A', submittingAgency: 'DOE', congressionalRecordDate: '2024-01-01', isRulemaking: 'True', committees: [{ name: 'E&C' }] })).toMatchObject({
      href: '/house-communication/118/ec/3', num: 'EC 3', title: 'A', side: [{ label: 'Rulemaking' }],
    });
    expect(senateCommRows.row(c, { reportNature: 'R', isRulemaking: true }).side).toEqual([{ label: 'Rulemaking' }]);
    expect(senateCommRows.row({}, null)).toMatchObject({ num: ' undefined', title: null, side: [] });
    expect(COLLECTIONS.requirements.row({ number: 5 }, { houseRequirement: { nature: 'N', activeRecord: false } })).toMatchObject({ title: 'N', side: [{ label: 'Inactive' }] });
    expect(COLLECTIONS.requirements.row({ number: 5 }, { houseRequirement: { activeRecord: true } })).toMatchObject({ side: [] });
    expect(COLLECTIONS.crs.row({ id: 'R1', status: 'Archived' }, null).side).toEqual([{ label: 'Archived' }]);
    expect(COLLECTIONS.congresses.row({ name: 'x', url: 'nope', sessions: [{ number: 1, type: 'S', startDate: '2023-01-03' }] }, null)).toMatchObject({ href: null, meta: expect.stringMatching(/^Session 1 \(special\): .* – present$/) });
    expect(nominationRows.row({ congress: 118, number: 5, partNumber: '00', organization: 'Army', nominationType: { isMilitary: true } })).toMatchObject({
      href: '/nomination/118/5', num: 'PN5', fallback: 'Army promotions', side: [{ label: 'Military' }, { label: 'In committee', tone: 'neutral' }],
    });
    expect(nominationRows.row({ congress: 118, number: 5 }).fallback).toBe('Nomination');
    expect(treatyHref(118, 2, 'A')).toBe('/treaty/118/2/A');
  });

  it('treaties, daily record, house votes', () => {
    expect(COLLECTIONS.treaties.row({ congressReceived: 118, number: 1, suffix: 'B', topic: 'Tax' }, { treaty: [{ titles: [{ title: 'Long' }, { title: 'Short', titleType: 'Short Title' }], inForceDate: '2024-01-01', countriesParties: [{ name: 'X' }] }] })).toMatchObject({
      num: 'T.Doc. 118-1B', title: 'Short', side: [{ label: 'In force', tone: 'law' }],
    });
    expect(COLLECTIONS.treaties.row({ congressReceived: 118, number: 1 }, { treaty: [{ titles: [{ title: 'Only' }] }] }).title).toBe('Only');
    expect(COLLECTIONS['daily-record'].row({ volumeNumber: 1, issueNumber: 2, congress: 118, sessionNumber: 1 }, null).meta).toBe('118th Congress, session 1');
    expect(COLLECTIONS['house-votes'].row({ rollCallNumber: 1, result: 'Failed' }, null)).toMatchObject({ side: [{ label: 'Failed', tone: 'bad' }], meta: '' });
    expect(COLLECTIONS['house-votes'].row({ rollCallNumber: 1 }, null).side).toEqual([{ label: '', tone: 'neutral' }]);
  });

  it('sorts committees by chamber, parents first, then name', () => {
    const cs = [
      { chamber: 'Senate', name: 'B' },
      { chamber: 'House', name: 'Z', parent: { name: 'P' } },
      { chamber: 'House', name: 'A' },
      { chamber: 'House', name: 'C' },
    ];
    expect([...cs].sort(COLLECTIONS.committees.sortPage!).map((c) => c.name)).toEqual(['A', 'C', 'Z', 'B']);
    expect(COLLECTIONS.committees.row(cs[1], null).meta).toBe('Subcommittee of P');
    expect([{ startDate: '2024-01-01' }, { startDate: '2024-02-01' }].sort(COLLECTIONS['house-votes'].sortPage!)[0].startDate).toBe('2024-02-01');
  });

  it('pages without pagination fall back to the item count', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ CRSReports: [{ id: 'R1' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    expect(await list('crs', { offset: 999 })).toEqual({ items: [{ id: 'R1' }], total: 1 });
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    expect(await list('crs', { offset: 998 })).toEqual({ items: [], total: 0 });
  });

  it('lists rows through listRows, filtered', async () => {
    const r = await list('crs');
    const rows = listRows(r.items, COLLECTIONS.crs, new Map(), false, '  ');
    expect(rows).toHaveLength(r.items.length);
    expect(rows.every((x) => !x.pending)).toBe(true);
  });
});
