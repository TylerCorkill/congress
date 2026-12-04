import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { COLLECTIONS, houseCommRows, nominationRows, reportRows, senateCommRows, treatyHref } from './collections';
import { COLLECTION_KEYS } from './keys';

const C = COLLECTIONS;

afterEach(() => {
  jest.useRealTimers();
});

describe('registry', () => {
  test.each(Object.keys(C))('%s is well formed', (key) => {
    const c = C[key];
    expect(c.title).toBeTruthy();
    expect(c.blurb).toBeTruthy();
    expect(c.head).toHaveLength(3);
    expect(typeof c.list).toBe('function');
    expect(typeof c.row).toBe('function');
    if (c.sub) {
      expect(c.sub.options.length).toBeGreaterThan(1);
      expect(c.sub.options[0][0]).toBe('');
    }
  });
  test('keys match COLLECTION_KEYS', () => {
    expect(Object.keys(C).sort()).toEqual([...COLLECTION_KEYS].sort());
  });
  test('treatyHref is re-exported', () => {
    expect(treatyHref(117, 1, 'A')).toBe('/treaty/117/1/A');
  });
  test('the summaries sub-filter lists every bill type', () => {
    expect(C.summaries.sub?.options.slice(1).map((o) => o[0])).toEqual(['hr', 's', 'hjres', 'sjres', 'hconres', 'sconres', 'hres', 'sres']);
  });
  test('chamber sub-filters', () => {
    expect(C.committees.sub?.options.map((o) => o[0])).toEqual(['', 'house', 'senate', 'joint']);
    expect(C.prints.sub?.options.map((o) => o[0])).toEqual(['', 'house', 'senate']);
  });
  test('page sizes', () => {
    expect(C.committees.pageSize).toBe(250);
    expect(C.congresses.pageSize).toBe(250);
  });
});

describe('amendments', () => {
  const c = C.amendments;
  test('key', () => {
    expect(c.keyOf?.({ congress: 119, type: 'SAMDT', number: '12' }, 0)).toBe('119-samdt-12');
  });
  test('enrich is skipped when the list already has a purpose or description', () => {
    expect(c.enrich?.({ description: 'd' })).toBeNull();
    expect(c.enrich?.({ purpose: 'p' })).toBeNull();
    expect(c.enrich?.({ congress: 119, type: 'SAMDT', number: 1 })).toEqual(expect.any(Function));
  });
  test('row from the list alone', () => {
    expect(c.row({ congress: 119, type: 'HAMDT', number: '5', description: 'Desc', latestAction: { actionDate: '2025-02-03', text: 'On agreeing to the amendment Agreed to by voice vote.' } })).toEqual({
      href: '/amendment/119/hamdt/5',
      num: 'H.Amdt. 5',
      title: 'Desc',
      fallback: 'Amendment 5',
      meta: [[{ bold: 'Feb 3, 2025' }, ' · On agreeing to the amendment Agreed to by voice vote.']],
      search: [undefined, 'On agreeing to the amendment Agreed to by voice vote.'],
      side: [{ label: 'Adopted', tone: 'law' }],
    });
  });
  test('row titles fall through purpose, detail purpose, detail description, then the target', () => {
    const a = { congress: 119, type: 'SAMDT', number: '5' };
    expect(c.row({ ...a, purpose: 'P' }).title).toBe('P');
    expect(c.row(a, { amendment: { purpose: 'DP' } }).title).toBe('DP');
    expect(c.row(a, { amendment: { description: 'DD' } }).title).toBe('DD');
    expect(c.row(a, { amendment: { amendedBill: { type: 'HR', number: 1, title: 'T' } } }).title).toBe('Amendment to H.R. 1: T');
    expect(c.row(a, { amendment: { amendedAmendment: { type: 'SAMDT', number: 2 } } }).title).toBe('Amendment to S.Amdt. 2');
    expect(c.row(a, { amendment: { amendedTreaty: { number: 3 } } }).title).toBe('Amendment to  3');
    expect(c.row(a, { amendment: {} }).title).toBeNull();
    expect(c.row(a).title).toBeNull();
  });
  test('row with a sponsor and a rejected outcome', () => {
    const r = c.row({ congress: 119, type: 'SAMDT', number: '5', latestAction: { actionDate: '2025-02-03', text: 'Motion to table agreed to; amendment not agreed to' } }, { amendment: { sponsors: [{ fullName: 'Sen. X' }] } });
    expect(r.meta).toEqual([['Sen. X'], [{ bold: 'Feb 3, 2025' }, ' · Motion to table agreed to; amendment not agreed to']]);
    expect(r.side).toEqual([{ label: 'Rejected', tone: 'bad' }]);
    expect(c.row({ congress: 119, type: 'SAMDT', number: '5' }).side).toEqual([]);
  });
});

describe('summaries', () => {
  const c = C.summaries;
  test('key and row', () => {
    const s = { bill: { congress: 119, type: 'HR', number: '1', title: 'Title' }, versionCode: '00', actionDesc: 'Introduced', actionDate: '2025-01-03', text: '<p>Some   <b>text</b></p>' };
    expect(c.keyOf?.(s, 4)).toBe('119-HR-1-00-4');
    expect(c.row(s)).toEqual({
      href: '/bill/119/hr/1',
      num: 'H.R. 1',
      title: 'Title',
      meta: [[{ bold: 'Introduced' }, ' · Jan 3, 2025'], ['Some text']],
      search: ['Introduced', ' Some    text  '],
    });
  });
  test('sparse', () => {
    const r = c.row({});
    expect(r.title).toBeUndefined();
    expect(r.meta).toEqual([[{ bold: '' }, ' · '], ['']]);
  });
});

describe('house-votes', () => {
  const c = C['house-votes'];
  test('enrich returns a loader', () => {
    expect(c.enrich?.({ congress: 119, sessionNumber: 1, rollCallNumber: 7 })).toEqual(expect.any(Function));
  });
  test('key and sort (newest first)', () => {
    expect(c.keyOf?.({ congress: 119, sessionNumber: 1, rollCallNumber: 7 }, 0)).toBe('119-1-7');
    const rows = [{ startDate: '2025-01-01' }, { startDate: '2025-03-01' }, { startDate: '2025-02-01' }];
    expect([...rows].sort(c.sortPage).map((r) => r.startDate)).toEqual(['2025-03-01', '2025-02-01', '2025-01-01']);
  });
  test('row with legislation and detail', () => {
    const v = { congress: 119, sessionNumber: 1, rollCallNumber: 7, legislationType: 'HR', legislationNumber: '3', startDate: '2025-02-03T15:00:00Z', voteType: 'Yea-and-Nay', result: 'Passed' };
    expect(c.row(v, { houseRollCallVote: { voteQuestion: 'On Passage' } })).toEqual({
      href: '/house-vote/119/1/7',
      num: 'Roll 7',
      title: 'On Passage',
      fallback: 'Yea-and-Nay',
      meta: 'H.R. 3 · Feb 3, 2025, 10:00 AM ET · Yea-and-Nay',
      search: ['H.R. 3', 'Yea-and-Nay'],
      side: [{ label: 'Passed', tone: 'law' }],
    });
  });
  test('row without legislation, detail or result', () => {
    const r = c.row({ congress: 119, sessionNumber: 1, rollCallNumber: 7 });
    expect(r.title).toBeUndefined();
    expect(r.side).toEqual([{ label: '', tone: 'neutral' }]);
    expect(r.search).toEqual([undefined, undefined]);
  });
});

describe('nominations', () => {
  const c = C.nominations;
  const n = { congress: 119, number: 1272, partNumber: '05', citation: 'PN1272-5', description: 'D', organization: 'Army', receivedDate: '2025-02-03', latestAction: { actionDate: '2025-02-04', text: 'Confirmed' } };
  test('key and row', () => {
    expect(c.keyOf?.(n, 0)).toBe('119-1272-5');
    expect(c.row(n)).toEqual({
      href: '/nomination/119/1272-5',
      num: 'PN1272-5',
      title: 'D',
      fallback: 'Army',
      meta: [['Army · received Feb 3, 2025'], [{ bold: 'Feb 4, 2025' }, ' · Confirmed']],
      search: ['Army', 'Confirmed'],
      side: [{ label: 'Confirmed', tone: 'law' }],
    });
  });
  test('military and sparse rows', () => {
    const r = c.row({ congress: 119, number: 9, nominationType: { isMilitary: true } });
    expect(r.num).toBe('PN9');
    expect(r.fallback).toBe('Nomination promotions');
    expect(r.side).toEqual([{ label: 'Military' }, { label: 'In committee', tone: 'neutral' }]);
    expect(r.meta).toEqual([]);
  });
  test('shares nominationRows', () => {
    expect(c.row).toBe(nominationRows.row);
  });
});

describe('treaties', () => {
  const c = C.treaties;
  test('key', () => {
    expect(c.keyOf?.({ congressReceived: 117, number: 1, suffix: 'A' }, 0)).toBe('117-1-A');
    expect(c.keyOf?.({ congressReceived: 117, number: 1 }, 0)).toBe('117-1-');
  });
  test('enrich returns a loader', () => {
    expect(c.enrich?.({ congressReceived: 117, number: 1, suffix: 'A' })).toEqual(expect.any(Function));
    expect(c.enrich?.({ congressReceived: 117, number: 1 })).toEqual(expect.any(Function));
  });
  test('row with detail: the short title, parties and in force', () => {
    const t = { congressReceived: 117, number: 1, suffix: 'A', topic: 'Trade', transmittedDate: '2025-01-03' };
    const d = {
      treaty: [{ titles: [{ titleType: 'Treaty - Long Title', title: 'Long' }, { titleType: 'Treaty - Short Title', title: 'Short' }], countriesParties: [{ name: 'France' }, { name: 'Spain' }], inForceDate: '2025-01-01' }],
    };
    expect(c.row(t, d)).toEqual({
      href: '/treaty/117/1/A',
      num: 'T.Doc. 117-1A',
      title: 'Short',
      fallback: 'Trade',
      meta: 'Trade · transmitted Jan 3, 2025 · France, Spain',
      side: [{ label: 'In force', tone: 'law' }],
    });
  });
  test('row falls back to the first title, or nothing', () => {
    const t = { congressReceived: 117, number: 1 };
    expect(c.row(t, { treaty: [{ titles: [{ titleType: 'Long', title: 'First' }] }] }).title).toBe('First');
    const r = c.row(t);
    expect(r).toMatchObject({ num: 'T.Doc. 117-1', title: undefined, meta: '', side: [] });
    expect(c.row(t, { treaty: [{}] }).title).toBeUndefined();
  });
});

describe('committees', () => {
  const c = C.committees;
  test('key and row', () => {
    expect(c.keyOf?.({ systemCode: 'ssju00' }, 0)).toBe('ssju00');
    expect(c.row({ chamber: 'Senate', systemCode: 'ssju00', name: 'Judiciary', committeeTypeCode: 'Standing' })).toEqual({
      href: '/committee/senate/ssju00', num: 'Senate', title: 'Judiciary', meta: 'Standing',
    });
    expect(c.row({ chamber: 'House', systemCode: 'hsju01', name: 'Sub', parent: { name: 'Judiciary' } }).meta).toBe('Subcommittee of Judiciary');
  });
  test('sortPage: chamber, then parents before subcommittees, then name', () => {
    const rows = [
      { chamber: 'Senate', name: 'B', parent: { name: 'x' } },
      { chamber: 'House', name: 'Z' },
      { chamber: 'Senate', name: 'A' },
      { chamber: 'House', name: 'Y' },
      { chamber: 'Senate', name: 'C' },
    ];
    expect([...rows].sort(c.sortPage).map((r) => `${r.chamber[0]}${r.name}`)).toEqual(['HY', 'HZ', 'SA', 'SC', 'SB']);
    const parent = { chamber: 'Senate', name: 'A', parent: {} };
    const top = { chamber: 'Senate', name: 'B' };
    expect(c.sortPage?.(top, parent)).toBeLessThan(0);
    expect(c.sortPage?.(parent, top)).toBeGreaterThan(0);
  });
});

describe('reports', () => {
  const c = C.reports;
  test('key', () => {
    expect(c.keyOf?.({ congress: 119, type: 'HRPT', number: 5, part: 1 }, 0)).toBe('119-hrpt-5-1');
  });
  test('enrich returns a loader', () => {
    expect(c.enrich?.({ congress: 119, type: 'HRPT', number: 5 })).toEqual(expect.any(Function));
  });
  test('row with detail', () => {
    const r = { congress: 119, type: 'HRPT', number: 5, part: 2, citation: 'H. Rept. 119-5' };
    expect(c.row(r, { committeeReports: [{ title: 'T', issueDate: '2025-02-03', committees: [{ name: 'A' }, { name: 'B' }], isConferenceReport: true }] })).toEqual({
      href: '/committee-report/119/hrpt/5', num: 'H. Rept. 119-5', title: 'T', meta: 'Feb 3, 2025 · A, B · part 2', side: [{ label: 'Conference' }],
    });
  });
  test('row without detail', () => {
    expect(c.row({ congress: 119, type: 'SRPT', number: 5, part: 1 })).toMatchObject({ title: undefined, meta: '', side: [] });
  });
  test('shared with reportRows', () => {
    expect(c.row).toBe(reportRows.row);
  });
});

describe('prints', () => {
  const c = C.prints;
  test('key and enrich', () => {
    expect(c.keyOf?.({ congress: 119, chamber: 'House', jacketNumber: 12 }, 0)).toBe('119-house-12');
    expect(c.enrich?.({ congress: 119, chamber: 'House', jacketNumber: 12 })).toEqual(expect.any(Function));
  });
  test('row with and without detail', () => {
    const p = { congress: 119, chamber: 'House', jacketNumber: 12 };
    expect(c.row(p, { committeePrint: [{ citation: '119-1', title: 'T', committees: [{ name: 'A' }], associatedBills: [{ type: 'HR', number: 1 }, { type: 'S', number: 2 }] }] })).toEqual({
      href: '/committee-print/119/house/12', num: 'CP 119-1', title: 'T', fallback: 'Jacket 12', meta: 'A · H.R. 1, S. 2',
    });
    expect(c.row(p, { committeePrint: [{}] })).toMatchObject({ num: 'House print', meta: '' });
    expect(c.row(p)).toMatchObject({ num: 'House print', title: undefined });
  });
});

describe('meetings', () => {
  const c = C.meetings;
  test('key and enrich', () => {
    expect(c.keyOf?.({ eventId: 123 }, 0)).toBe('123');
    expect(c.enrich?.({ congress: 119, chamber: 'House', eventId: 123 })).toEqual(expect.any(Function));
  });
  test('row with and without detail', () => {
    const m = { congress: 119, chamber: 'House', eventId: 123 };
    expect(c.row(m, { committeeMeeting: { title: 'Markup', date: '2025-03-04T15:00:00Z', type: 'Hearing', committees: [{ name: 'A' }], meetingStatus: 'Cancelled' } })).toEqual({
      href: '/committee-meeting/119/house/123',
      num: 'House',
      title: 'Markup',
      fallback: 'Event 123',
      meta: 'Mar 4, 2025, 10:00 AM ET · Hearing · A',
      side: [{ label: 'Cancelled', tone: 'bad' }],
    });
    expect(c.row(m)).toMatchObject({ title: undefined, meta: '', side: [{ label: '', tone: 'neutral' }] });
  });
});

describe('hearings', () => {
  const c = C.hearings;
  test('key and enrich', () => {
    expect(c.keyOf?.({ congress: 119, chamber: 'Senate', jacketNumber: 9 }, 0)).toBe('119-senate-9');
    expect(c.enrich?.({ congress: 119, chamber: 'Senate', jacketNumber: 9 })).toEqual(expect.any(Function));
  });
  test('row', () => {
    const h = { congress: 119, chamber: 'Senate', jacketNumber: 9, number: 4 };
    expect(c.row(h, { hearing: { citation: 'S. Hrg. 119-1', title: 'T', dates: [{ date: '2025-01-03' }, { date: '2025-01-04' }], committees: [{ name: 'A' }] } })).toEqual({
      href: '/hearing/119/senate/9', num: 'S. Hrg. 119-1', title: 'T', fallback: 'Jacket 9', meta: 'Jan 3, 2025, Jan 4, 2025 · A',
    });
    expect(c.row(h).num).toBe('Senate #4');
    expect(c.row({ ...h, number: undefined }).num).toBe('Senate');
    expect(c.row(h, { hearing: {} }).meta).toBe('');
  });
});

describe('communications', () => {
  test.each([
    ['house-communications', 'house-communication', houseCommRows],
    ['senate-communications', 'senate-communication', senateCommRows],
  ] as const)('%s', (key, prefix, rows) => {
    const c = C[key];
    expect(c.row).toBe(rows.row);
    expect(c.keyOf?.({ congress: 119, communicationType: { code: 'EC' }, number: 5 }, 0)).toBe('119-EC-5');
    expect(c.enrich?.({ congress: 119, communicationType: { code: 'EC' }, number: 5 })).toEqual(expect.any(Function));
    const item = { congress: 119, communicationType: { code: 'EC', name: 'Executive Communication' }, number: 5, referralDate: '2025-02-03' };
    expect(c.row(item, { reportNature: 'Nature', submittingAgency: 'Agency', congressionalRecordDate: '2025-02-01', committees: [{ name: 'A' }], isRulemaking: 'True' })).toEqual({
      href: `/${prefix}/119/ec/5`,
      num: 'EC 5',
      title: 'Nature',
      fallback: 'Executive Communication',
      meta: 'Agency · received Feb 1, 2025 · referred Feb 3, 2025 · A',
      side: [{ label: 'Rulemaking' }],
    });
  });
  test('row variants', () => {
    const r = houseCommRows.row;
    const item = { congress: 119, communicationType: { code: 'PM' }, number: 5 };
    expect(r(item, { abstract: 'Abs', isRulemaking: true }).title).toBe('Abs');
    expect(r(item, { isRulemaking: true }).side).toEqual([{ label: 'Rulemaking' }]);
    expect(r(item, { isRulemaking: 'False' }).side).toEqual([]);
    expect(r(item, {}).title).toBe('');
    const bare = r({ congress: 119, number: 5 });
    expect(bare).toMatchObject({ num: ' 5', title: undefined, meta: '', side: [] });
  });
  test('sub filters', () => {
    expect(C['house-communications'].sub?.options.map((o) => o[0])).toEqual(['', 'ec', 'pm', 'ml', 'pt']);
    expect(C['senate-communications'].sub?.options.map((o) => o[0])).toEqual(['', 'ec', 'pm', 'pom']);
  });
});

describe('requirements', () => {
  const c = C.requirements;
  test('key, enrich and row', () => {
    expect(c.keyOf?.({ number: 8070 }, 0)).toBe('8070');
    expect(c.enrich?.({ number: 8070 })).toEqual(expect.any(Function));
    expect(c.row({ number: 8070 }, { houseRequirement: { nature: 'Some nature', submittingAgency: 'Agency', frequency: 'Annual', activeRecord: true } })).toEqual({
      href: '/house-requirement/8070', num: 'Req. 8070', title: 'Some nature', meta: 'Agency · Annual', side: [],
    });
    expect(c.row({ number: 1 }, { houseRequirement: { activeRecord: false } }).side).toEqual([{ label: 'Inactive' }]);
    expect(c.row({ number: 1 })).toMatchObject({ title: undefined, meta: '', side: [] });
  });
});

describe('daily-record', () => {
  const c = C['daily-record'];
  test('key and enrich', () => {
    expect(c.keyOf?.({ volumeNumber: 171, issueNumber: 5 }, 0)).toBe('171-5');
    expect(c.enrich?.({ volumeNumber: 171, issueNumber: 5 })).toEqual(expect.any(Function));
  });
  test('row with and without page counts', () => {
    const r = { volumeNumber: 171, issueNumber: 5, issueDate: '2025-01-03T00:00:00', congress: '119', sessionNumber: 1 };
    const issue = { fullIssue: { sections: [{ name: 'Senate', startPage: 'S1', endPage: 'S10' }, { name: 'House', startPage: 'H1', endPage: 'H5' }] } };
    expect(c.row(r, { issue })).toEqual({
      href: '/daily-congressional-record/171/5', num: 'Vol. 171, No. 5', title: 'Friday, January 3, 2025', meta: '119th Congress, session 1 · 15 pages',
    });
    expect(c.row(r).meta).toBe('119th Congress, session 1');
    expect(c.row(r, { issue: { fullIssue: {} } }).meta).toBe('119th Congress, session 1');
  });
});

describe('bound-record', () => {
  const c = C['bound-record'];
  test('key and row', () => {
    expect(c.keyOf?.({ date: '1995-03-07', volumeNumber: 141 }, 3)).toBe('1995-03-07-141-3');
    expect(c.row({ date: '1995-03-07', volumeNumber: 141, congress: 104, sessionNumber: 1 })).toEqual({
      href: '/bound-congressional-record/1995/3/7', num: 'Vol. 141', title: 'Tuesday, March 7, 1995', meta: '104th Congress, session 1',
    });
  });
  test('year options are computed at load, newest completed year first', async () => {
    jest.useFakeTimers({ now: new Date('2025-06-01T12:00:00Z') });
    let sub: NonNullable<(typeof C)['bound-record']['sub']> | undefined;
    await jest.isolateModulesAsync(async () => {
      sub = (await import('./collections')).COLLECTIONS['bound-record'].sub;
    });
    expect(sub?.options).toHaveLength(1 + 2025 - 1873);
    expect(sub?.options[0]).toEqual(['', 'Any year']);
    expect(sub?.options[1]).toEqual(['2024', '2024']);
    expect(sub?.options.at(-1)).toEqual(['1873', '1873']);
  });
});

describe('crs', () => {
  const c = C.crs;
  test('key and row', () => {
    expect(c.keyOf?.({ id: 'R47175' }, 0)).toBe('R47175');
    expect(c.row({ id: 'R47175', title: 'T', contentType: 'Reports', publishDate: '2025-01-03', version: 2, status: 'Archived' })).toEqual({
      href: '/crsreport/R47175', num: 'R47175', title: 'T', meta: 'Reports · published Jan 3, 2025 · version 2', side: [{ label: 'Archived' }],
    });
    expect(c.row({ id: 'X', status: 'Active' }).side).toEqual([]);
    expect(c.row({ id: 'X' })).toMatchObject({ meta: '', side: [] });
  });
});

describe('congresses', () => {
  const c = C.congresses;
  test('key', () => {
    expect(c.keyOf?.({ name: '119th Congress' }, 0)).toBe('119th Congress');
  });
  test('row with sessions', () => {
    const r = c.row({
      name: '119th Congress',
      startYear: '2025',
      endYear: '2027',
      url: 'https://api.congress.gov/v3/congress/119?format=json',
      sessions: [
        { number: 1, type: 'R', startDate: '2025-01-03', endDate: '2025-12-31' },
        { number: 1, type: 'R', startDate: '2025-01-03' },
        { number: 2, type: 'S', startDate: '2026-01-03' },
      ],
    });
    expect(r).toEqual({
      href: '/?congress=119',
      num: '2025–2027',
      title: '119th Congress',
      meta: 'Session 1: Jan 3, 2025 – Dec 31, 2025 · Session 2 (special): Jan 3, 2026 – present',
    });
  });
  test('a row with no parsable URL or sessions', () => {
    expect(c.row({ name: 'x' })).toMatchObject({ href: null, meta: '' });
  });
});
