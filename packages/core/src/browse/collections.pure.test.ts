import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { COLLECTIONS, houseCommRows, nominationRows, reportRows, senateCommRows, treatyHref } from './collections';
import { COLLECTION_KEYS } from './keys';

const C = COLLECTIONS;

// The year is left off a date of the current calendar year.
beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-06-01T12:00:00Z') });
});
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
  test('every row loads its detail, for what it amends', () => {
    expect(c.enrich?.({ description: 'd' })).toEqual(expect.any(Function));
    expect(c.enrich?.({ congress: 119, type: 'SAMDT', number: 1 })).toEqual(expect.any(Function));
  });
  test('the line says what it amends, unless the title does', () => {
    const a = { congress: 119, type: 'SAMDT', number: '5', purpose: 'To improve the bill.' };
    const bill = { type: 'HR', number: '1', title: 'T' };
    expect(c.row(a, { amendment: { amendedBill: bill } }).line).toBe('Amends H.R. 1');
    expect(c.row(a, { amendment: { amendedBill: bill, amendedAmendment: { type: 'SAMDT', number: '2' } } }).line).toBe('Amends S.Amdt. 2');
    expect(c.row(a, { amendment: { amendedTreaty: { congress: 119, treatyNumber: 3 } } }).line).toBe('Amends Treaty Doc. 119-3');
    expect(c.row({ ...a, purpose: undefined }, { amendment: { amendedBill: bill } }).line).toBeUndefined();
    expect(c.row(a).line).toBeUndefined();
  });
  test('row from the list alone', () => {
    expect(c.row({ congress: 119, type: 'HAMDT', number: '5', description: 'Desc', latestAction: { actionDate: '2025-02-03', text: 'On agreeing to the amendment Agreed to by voice vote.' } })).toEqual({
      href: '/amendment/119/hamdt/5',
      num: 'H.Amdt. 5',
      title: 'Desc',
      fallback: 'Amendment 5',
      line: undefined,
      status: 'Agreed to',
      date: 'Feb 3, 2025',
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
    expect(c.row(a, { amendment: { amendedTreaty: { congress: 119, number: 3 } } }).title).toBe('Amendment to Treaty Doc. 119-3');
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
      line: 'Some text',
      status: 'Introduced',
      date: 'Jan 3, 2025',
      meta: [[{ bold: 'Introduced' }, ' · Jan 3, 2025'], ['Some text']],
      search: ['Introduced', ' Some    text  '],
    });
  });
  test('sparse', () => {
    const r = c.row({});
    expect(r.title).toBeUndefined();
    expect(r).toMatchObject({ line: '', status: undefined, date: '' });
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
      line: 'Army',
      status: 'Confirmed',
      date: 'Feb 4, 2025',
      meta: [['Army · received Feb 3, 2025'], [{ bold: 'Feb 4, 2025' }, ' · Confirmed']],
      search: ['Army', 'Confirmed'],
      side: [{ label: 'Confirmed', tone: 'law' }],
    });
  });
  test('military and sparse rows', () => {
    const r = c.row({ congress: 119, number: 9, nominationType: { isMilitary: true } });
    expect(r.num).toBe('PN9');
    expect(r).toMatchObject({ title: 'Nomination', line: 'military', status: undefined, date: '' });
    expect(r.side).toEqual([{ label: 'Military' }, { label: 'In committee', tone: 'neutral' }]);
    expect(r.meta).toEqual([]);
    expect(c.row({ congress: 119, number: 9, organization: 'Coast Guard', nominationType: { isMilitary: true }, latestAction: { actionDate: '2026-02-04', text: 'Considered by Senate.' } })).toMatchObject({
      title: 'Coast Guard nominations, list of officers',
      line: 'Coast Guard, military',
      status: 'Considered by Senate.',
      date: 'Feb 4',
    });
    // The organization isn't repeated under itself.
    expect(c.row({ congress: 119, number: 9, organization: 'Army' })).toMatchObject({ title: 'Army', line: undefined });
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
      num: 'Treaty Doc. 117-1A',
      title: 'Short',
      fallback: 'Trade',
      line: 'Trade',
      status: 'In force',
      date: 'Jan 1, 2025',
      meta: 'Trade · transmitted Jan 3, 2025 · France, Spain',
      side: [{ label: 'In force', tone: 'law' }],
    });
  });
  test('row falls back to the first title, or nothing', () => {
    const t = { congressReceived: 117, number: 1 };
    expect(c.row(t, { treaty: [{ titles: [{ titleType: 'Long', title: 'First' }] }] }).title).toBe('First');
    const r = c.row(t);
    expect(r).toMatchObject({ num: 'Treaty Doc. 117-1', title: undefined, meta: '', side: [], line: undefined, status: 'Received', date: '' });
  });
  test('"not yet published" only after a detail loaded with no title', () => {
    const t = { congressReceived: 119, number: 9, topic: 'Taxation', transmittedDate: '2026-09-14T00:00:00Z' };
    const unpublished = 'Title not yet published on congress.gov';
    // Still loading, and a failed load: the topic, once.
    expect(c.row(t)).toMatchObject({ fallback: 'Taxation', line: undefined, status: 'Transmitted', date: 'Sep 14' });
    expect(c.row(t, null).fallback).toBe('Taxation');
    expect(c.row(t, { treaty: [{}] })).toMatchObject({ title: undefined, fallback: unpublished, line: 'Taxation' });
    expect(c.row({ congressReceived: 119, number: 9 }, { treaty: [{ titles: [], transmittedDate: '2026-09-14' }] })).toMatchObject({ fallback: unpublished, status: 'Transmitted', date: 'Sep 14' });
  });
});

describe('bill summaries', () => {
  test('the start of a summary leaves out the bold title CRS opens it with', () => {
    const line = (text?: string) => C.summaries.row({ bill: {}, text }).line;
    expect(line('<p><strong>A Bill Act</strong></p> <p>This bill does a thing.</p>')).toBe('This bill does a thing.');
    expect(line('<p><b>A Bill Act</b></p><p>This bill does a thing.</p>')).toBe('This bill does a thing.');
    expect(line('<p>This <strong>bill</strong> does a thing.</p>')).toBe('This bill does a thing.');
    expect(line()).toBe('');
  });
});

describe('committees', () => {
  const c = C.committees;
  test('key and row', () => {
    expect(c.keyOf?.({ systemCode: 'ssju00' }, 0)).toBe('ssju00');
    expect(c.row({ chamber: 'Senate', systemCode: 'ssju00', name: 'Judiciary', committeeTypeCode: 'Standing' })).toEqual({
      href: '/committee/senate/ssju00', num: 'Senate', title: 'Judiciary', line: undefined, meta: 'Standing', chamber: 'Senate', standing: true,
    });
    expect(c.row({ chamber: 'Senate', name: 'Finance Committee', parent: { name: 'Judiciary Committee' } })).toMatchObject({ title: 'Finance', line: 'Subcommittee of Judiciary' });
    expect(c.row({ chamber: 'Joint' }).title).toBe('');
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
    const associatedBill = [{ type: 'HRES', number: '1700' }, { type: 'HR', number: '1' }, { type: 'HR', number: '1' }];
    expect(c.row(r, { committeeReports: [{ title: 'T', issueDate: '2025-02-03', committees: [{ name: 'A' }, { name: 'B' }], isConferenceReport: true, associatedBill }] })).toEqual({
      href: '/committee-report/119/hrpt/5', num: 'H. Rept. 119-5', title: 'T', fallback: 'Report 5', line: 'Accompanies H.Res. 1700 and H.R. 1, conference report, part 2', date: 'Feb 3, 2025', meta: 'Feb 3, 2025 · A, B · part 2', side: [{ label: 'Conference' }],
    });
  });
  test('row without detail', () => {
    expect(c.row({ congress: 119, type: 'SRPT', number: 5, part: 1 })).toMatchObject({ title: undefined, fallback: 'Report 5', meta: '', side: [], line: '', date: '' });
    expect(c.row({ congress: 119, type: 'HRPT', number: 5 }, { committeeReports: [{ isConferenceReport: true }] }).line).toBe('Conference report');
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
      href: '/committee-print/119/house/12', num: '119-1', title: 'T', fallback: 'Jacket 12', line: 'House', date: '119th Congress', meta: 'A · H.R. 1, S. 2',
    });
    expect(c.row(p, { committeePrint: [{}] })).toMatchObject({ num: 'House print', meta: '' });
    expect(c.row(p)).toMatchObject({ num: 'House print', title: undefined, line: 'House' });
    expect(c.row({ jacketNumber: 1 }).date).toBeUndefined();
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
      num: '10:00\u00a0a.m.',
      title: 'Markup',
      fallback: 'Event 123',
      line: 'A',
      status: 'Canceled',
      date: 'Mar 4, 2025',
      day: '2025-03-04',
      at: Date.parse('2025-03-04T15:00:00Z'),
      search: ['House'],
      meta: 'Mar 4, 2025, 10:00 AM ET · Hearing · A',
      side: [{ label: 'Cancelled', tone: 'bad' }],
    });
    expect(c.row(m)).toMatchObject({ num: undefined, title: undefined, meta: '', side: [{ label: '', tone: 'neutral' }], line: '', status: undefined, date: '' });
    const status = (meetingStatus: string) => c.row(m, { committeeMeeting: { type: 'Markup', meetingStatus } }).status;
    expect(['Postponed', 'Rescheduled', 'Cancelled', 'Scheduled'].map(status)).toEqual(['Postponed', 'Rescheduled', 'Canceled', 'Markup']);
    // Late evening in Washington is still that day.
    expect(c.row(m, { committeeMeeting: { date: '2026-03-05T02:30:00Z' } })).toMatchObject({ num: '9:30\u00a0p.m.', date: 'Mar 4' });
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
      href: '/hearing/119/senate/9', num: 'S. Hrg. 119-1', title: 'T', fallback: 'Jacket 9', line: 'Senate, jacket 9', date: 'Jan 4, 2025', meta: 'Jan 3, 2025, Jan 4, 2025 · A',
    });
    expect(c.row(h)).toMatchObject({ num: 'Senate #4', line: 'Senate, jacket 9', date: '' });
    expect(c.row({ chamber: 'House' }, { hearing: { dates: [{}] } })).toMatchObject({ line: 'House', date: '' });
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
    const committees = [{ name: 'Health, Education, Labor, and Pensions Committee' }, { name: 'Finance Committee' }];
    expect(c.row(item, { reportNature: 'Nature', submittingOfficial: 'Secretary', submittingAgency: 'Agency', congressionalRecordDate: '2025-02-01', committees: [{ name: 'A' }], isRulemaking: 'True' })).toEqual({
      href: `/${prefix}/119/ec/5`,
      num: 'EC-5',
      title: 'Nature',
      fallback: 'Executive Communication',
      line: 'Secretary, Agency, rulemaking',
      status: 'A',
      date: 'Feb 1, 2025',
      meta: 'Agency · received Feb 1, 2025 · referred Feb 3, 2025 · A',
      side: [{ label: 'Rulemaking' }],
    });
    expect(c.row(item, { committees })).toMatchObject({ line: '', status: 'Health, Education, Labor, and Pensions; Finance', date: 'Feb 3, 2025' });
  });
  test('row variants', () => {
    const r = houseCommRows.row;
    const item = { congress: 119, communicationType: { code: 'PM' }, number: 5 };
    expect(r(item, { abstract: 'Abs', isRulemaking: true }).title).toBe('Abs');
    expect(r(item, { isRulemaking: true }).side).toEqual([{ label: 'Rulemaking' }]);
    expect(r(item, { isRulemaking: 'False' }).side).toEqual([]);
    expect(r(item, {}).title).toBe('');
    const bare = r({ congress: 119, number: 5 });
    expect(bare).toMatchObject({ num: '5', title: undefined, meta: '', side: [], line: '', status: '', date: '' });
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
      href: '/house-requirement/8070', num: '8070', title: 'Some nature', fallback: 'Requirement 8070', line: 'Agency', status: 'Active', meta: 'Agency · Annual', side: [],
    });
    expect(c.row({ number: 1 }, { houseRequirement: { activeRecord: false } })).toMatchObject({ status: 'Inactive', side: [{ label: 'Inactive' }] });
    expect(c.row({ number: 1 })).toMatchObject({ title: undefined, fallback: 'Requirement 1', meta: '', side: [], line: undefined, status: undefined });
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
      href: '/daily-congressional-record/171/5', num: 'Vol. 171, No. 5', title: 'Friday, January 3, 2025', line: 'House 5 pages, Senate 10 pages', meta: '119th Congress, session 1 · 15 pages',
    });
    const one = { fullIssue: { sections: [{ name: 'House', startPage: 'H1', endPage: 'H1' }] } };
    expect(c.row(r, { issue: one }).line).toBe('House 1 page');
    expect(c.row(r)).toMatchObject({ meta: '119th Congress, session 1', line: '' });
    expect(c.row(r, { issue: { fullIssue: {} } }).meta).toBe('119th Congress, session 1');
  });
});

describe('bound-record', () => {
  const c = C['bound-record'];
  test('key and row', () => {
    expect(c.keyOf?.({ date: '1995-03-07', volumeNumber: 141 }, 3)).toBe('1995-03-07-141-3');
    expect(c.row({ date: '1995-03-07', volumeNumber: 141, congress: 104, sessionNumber: 1 })).toEqual({
      href: '/bound-congressional-record/1995/3/7', num: 'Vol. 141', title: 'Tuesday, March 7, 1995', line: '104th Congress, session 1', meta: '104th Congress, session 1',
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
      href: '/crsreport/R47175', num: 'R47175', title: 'T', line: 'Report', status: 'Archived', date: 'Jan 3, 2025', meta: 'Reports · published Jan 3, 2025 · version 2', side: [{ label: 'Archived' }],
    });
    expect(c.row({ id: 'X', status: 'Active' }).side).toEqual([]);
    expect(c.row({ id: 'X' })).toMatchObject({ meta: '', side: [], line: undefined, status: undefined, date: '' });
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
      num: '2025 to 2027',
      title: '119th Congress',
      line: 'One regular session, one special',
      status: 'Current',
      // "Number or year" matches these alone, not the sessions' dates.
      match: '119th Congress 2025 to 2027',
      meta: 'Session 1: Jan 3, 2025 – Dec 31, 2025 · Session 2 (special): Jan 3, 2026 – present',
    });
  });
  test('a row with no parsable URL or sessions', () => {
    expect(c.row({ name: 'x' })).toMatchObject({ href: null, meta: '', line: '', status: undefined });
    // Each chamber lists its own sessions; old Congresses had more than two.
    const sessions = [1, 2, 3].flatMap((number) => [{ number, type: 'R', chamber: 'House' }, { number, type: 'R', chamber: 'Senate' }]);
    expect(c.row({ name: 'x', url: '/congress/1', sessions })).toMatchObject({ line: 'Three regular sessions', status: undefined });
    expect(c.row({ name: 'x', sessions: [{ type: 'S', startDate: '1791-03-04' }, { type: 'S', startDate: '1793-03-04' }] }).line).toBe('Two special');
    const many = Array.from({ length: 11 }, (_, number) => ({ number, type: 'R' }));
    expect(c.row({ name: 'x', sessions: many }).line).toBe('11 regular sessions');
  });
});

describe('report and print rows', () => {
  test('a title written in capitals reads in title case, as on its page', () => {
    const report = COLLECTIONS.reports!.row({ congress: 119, type: 'HRPT', number: 5, citation: 'H. Rept. 119-5' } as never, { committeeReports: [{ title: 'THE CLEAN WATER ACT OF 2025' }] } as never);
    const print = COLLECTIONS.prints!.row({ congress: 119, chamber: 'House', jacketNumber: 12 } as never, { committeePrint: [{ title: 'ORGANIZATIONAL MEETING' }] } as never);
    expect([report.title, print.title]).toEqual(['The Clean Water Act of 2025', 'Organizational Meeting']);
  });
});
