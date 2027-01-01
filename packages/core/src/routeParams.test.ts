import { describe, expect, test } from '@jest/globals';
import { FIRST_CONGRESS } from './fingerprint';
import { currentCongress } from './format';
import {
  parseAmendmentRoute, parseBillRoute, parseBillsParams, parseBoundRecordRoute, parseCollectionRoute, parseCommitteeMeetingRoute,
  parseCommitteePrintRoute, parseCommitteeReportRoute, parseCommitteeRoute, parseCommunicationRoute, parseCongressParam, parseCrsReportRoute,
  parseDailyRecordRoute, parseFingerprintRoute, parseHearingRoute, parseHouseVoteRoute, parseMemberRoute, parseMembersParams,
  parseNominationRoute, parseRequirementRoute, parseSearchParams, parseSenateVoteRoute, parseTreatyRoute, parseVotesParams,
} from './routeParams';

describe('parseBillsParams', () => {
  test('defaults', () => {
    expect(parseBillsParams({})).toEqual({ congress: currentCongress(), chamber: '', type: '', sort: '', offset: 0, from: '', to: '', limit: 50 });
  });
  test('a full query', () => {
    expect(parseBillsParams({ congress: '117', chamber: 'HOUSE', type: 'SJRES', sort: 'x', offset: '100', from: '2024-01-02', to: '2024-13-45', limit: '100' })).toEqual({
      congress: 117, chamber: 'house', type: 'hjres', sort: 'x', offset: 100, from: '2024-01-02', to: '', limit: 100,
    });
  });
  test('an unknown chamber is Both, so the type stays as given', () => {
    expect(parseBillsParams({ chamber: 'both', type: 'HR', from: '2024-1-2', limit: '7' })).toMatchObject({ chamber: '', type: 'hr', from: '', limit: 50 });
  });
});

describe('parseMembersParams', () => {
  test('defaults', () => {
    expect(parseMembersParams({})).toEqual({ state: '', chamber: '', party: '', status: '', q: '', congress: currentCongress(), offset: 0 });
  });
  test.each([
    [{ state: 'or', chamber: 'senate', party: 'd', current: 'true', congress: '118', offset: '5' }, { state: 'OR', chamber: 'senate', party: 'D', status: 'current', q: '', congress: 118, offset: 5 }],
    [{ state: 'ZZ', chamber: 'both', party: 'X', current: 'false', congress: '9999' }, { state: '', chamber: '', party: '', status: 'former', q: '', congress: currentCongress(), offset: 0 }],
    [{ chamber: 'house', party: 'I', current: 'all', q: ' ann lee ' }, { state: '', chamber: 'house', party: 'I', status: 'all', q: 'ann lee', congress: currentCongress(), offset: 0 }],
    [{ current: 'maybe' }, { state: '', chamber: '', party: '', status: '', q: '', congress: currentCongress(), offset: 0 }],
  ])('%j', (sp, out) => {
    expect(parseMembersParams(sp)).toEqual(out);
  });
});

describe('parseVotesParams', () => {
  test('defaults', () => {
    const r = parseVotesParams({});
    expect(r).toMatchObject({ chamber: '', congress: currentCongress(), session: 0, result: '', sort: '', offset: 0 });
    expect(JSON.parse(r.key)).toEqual({ chamber: '', congress: currentCongress(), session: 0, result: '', sort: '' });
  });
  test('valid values; the key leaves out the offset', () => {
    const a = parseVotesParams({ chamber: 'senate', session: '2', result: 'passed', sort: 'margin', offset: '50', congress: '116' });
    expect(a).toMatchObject({ chamber: 'senate', session: 2, result: 'passed', sort: 'margin', offset: 50, congress: 116 });
    expect(parseVotesParams({ chamber: 'senate', session: '2', result: 'passed', sort: 'margin', offset: '0', congress: '116' }).key).toBe(a.key);
  });
  test('invalid values are dropped', () => {
    expect(parseVotesParams({ chamber: 'x', session: '3', result: 'tied', sort: 'date', congress: '99999' })).toMatchObject({ chamber: '', session: 0, result: '', sort: '', congress: currentCongress() });
    expect(parseVotesParams({ result: 'failed', session: '1', chamber: 'house' })).toMatchObject({ result: 'failed', session: 1, chamber: 'house' });
  });
});

describe('parseCongressParam / parseSearchParams', () => {
  test.each([
    ['117', 117], [String(FIRST_CONGRESS), FIRST_CONGRESS], [String(currentCongress() + 1), currentCongress()], [String(FIRST_CONGRESS - 1), currentCongress()],
    ['1.5', currentCongress()], ['abc', currentCongress()], ['', currentCongress()], [null, currentCongress()], [undefined, currentCongress()],
  ])('%s', (v, out) => {
    expect(parseCongressParam(v)).toBe(out);
  });
  test('parseSearchParams trims q to 300 characters', () => {
    expect(parseSearchParams({ q: 'x'.repeat(400), congress: '117' })).toEqual({ q: 'x'.repeat(300), congress: 117 });
    expect(parseSearchParams({})).toEqual({ q: '', congress: currentCongress() });
    expect(parseSearchParams({ q: 'farm', show: 'titles', offset: '50' })).toMatchObject({ show: 'titles', offset: 50 });
    expect(parseSearchParams({ q: 'farm', show: 'other', offset: '50' })).toStrictEqual({ q: 'farm', congress: currentCongress() });
  });
});

describe('parseFingerprintRoute', () => {
  test('a whole Congress', () => {
    expect(parseFingerprintRoute({ congress: '117' }, {})).toEqual({
      congress: 117, scope: { party: '', state: '', chamber: '' }, area: '', offset: 0, key: '117|||',
    });
  });
  test('every scope part, normalised', () => {
    expect(parseFingerprintRoute({ congress: '117' }, { party: 'd', state: 'or', chamber: 'HOUSE', area: 'Health', offset: '20' })).toEqual({
      congress: 117, scope: { party: 'D', state: 'OR', chamber: 'house' }, area: 'Health', offset: 20, key: '117|D|OR|house',
    });
  });
  test.each([
    [{ congress: 'abc' }, {}],
    [{ congress: '1.5' }, {}],
    [{ congress: String(FIRST_CONGRESS - 1) }, {}],
    [{ congress: String(currentCongress() + 1) }, {}],
    [{ congress: '117' }, { party: 'X' }],
    [{ congress: '117' }, { state: 'ZZ' }],
    [{ congress: '117' }, { chamber: 'joint' }],
    [{}, {}],
  ])('%j %j is not found', (p, sp) => {
    expect(parseFingerprintRoute(p, sp)).toBeNull();
  });
});

describe('parseCollectionRoute', () => {
  test('known key passes every query param on flat', () => {
    expect(parseCollectionRoute({ key: 'amendments' }, { congress: '117', type: ['a', 'b'], empty: undefined })).toEqual({
      colKey: 'amendments', params: { congress: '117', type: 'a', empty: '' }, key: 'amendments?congress=117&type=a&empty=',
    });
  });
  test('an offset that is no offset becomes one, or goes', () => {
    const offset = (o: string) => parseCollectionRoute({ key: 'amendments' }, { offset: o })!.params.offset;
    expect(offset('100')).toBe('100');
    expect(offset('1.5')).toBe('1');
    for (const o of ['-20', '0', 'nope', '', 'Infinity', '0.5']) expect(offset(o)).toBeUndefined();
  });
  test('unknown key', () => {
    expect(parseCollectionRoute({ key: 'nope' }, {})).toBeNull();
    expect(parseCollectionRoute({}, {})).toBeNull();
  });
});

describe('parseBillRoute', () => {
  test('valid', () => {
    expect(parseBillRoute({ congress: '117', type: 'HR', number: '3684' })).toEqual({ congress: 117, type: 'hr', number: 3684, key: '117-hr-3684' });
  });
  test('?tab= names one of the seven tabs, and is left out of the key', () => {
    const p = { congress: '119', type: 'hr', number: '1' };
    for (const tab of ['actions', 'cosponsors', 'votes', 'amendments', 'summaries', 'text', 'related']) expect(parseBillRoute(p, { tab })).toMatchObject({ tab, key: '119-hr-1' });
    expect(parseBillRoute(p, { tab: ['text', 'votes'] })?.tab).toBe('text');
  });
  test.each([{}, { tab: '' }, { tab: 'nonsense' }, { tab: 'Text' }])('no tab, never "not found": %j', (sp) => {
    expect(parseBillRoute({ congress: '119', type: 'hr', number: '1' }, sp)).toEqual({ congress: 119, type: 'hr', number: 1, key: '119-hr-1' });
  });
  test.each([
    [{ congress: 'x', type: 'hr', number: '1' }],
    [{ congress: '117', type: 'hr', number: '1.5' }],
    [{ congress: '117', type: 'zz', number: '1' }],
  ])('%j', (p) => {
    expect(parseBillRoute(p)).toBeNull();
  });
});

describe('parseMemberRoute', () => {
  test('valid, with tab, offset and fp', () => {
    expect(parseMemberRoute({ id: 'w000817' }, { tab: 'cosponsored', offset: '10', fp: '117' })).toEqual({ id: 'W000817', tab: 'cosponsored', offset: 10, fp: 117, key: 'w000817' });
    expect(parseMemberRoute({ id: 'W000817' }, { tab: 'other' })).toMatchObject({ tab: 'sponsored', offset: 0, fp: 0 });
  });
  test('an invalid id', () => {
    expect(parseMemberRoute({ id: 'a/b' }, {})).toBeNull();
    expect(parseMemberRoute({}, {})).toBeNull();
  });
});

describe('vote routes', () => {
  test('senate', () => {
    expect(parseSenateVoteRoute({ congress: '117', session: '3', roll: '12' })).toEqual({ congress: 117, session: 3, roll: 12, key: '117-3-12' });
    expect(parseSenateVoteRoute({ congress: 'x', session: '1', roll: '1' })).toBeNull();
    expect(parseSenateVoteRoute({ congress: '1', session: '4', roll: '1' })).toBeNull();
    expect(parseSenateVoteRoute({ congress: '1', session: '1', roll: 'z' })).toBeNull();
  });
  test('house', () => {
    expect(parseHouseVoteRoute({ congress: '117', session: '2', roll: '12' })).toEqual({ congress: 117, session: 2, roll: 12, key: '117-2-12' });
    expect(parseHouseVoteRoute({ congress: 'x', session: '1', roll: '1' })).toBeNull();
    expect(parseHouseVoteRoute({ congress: '1', session: '3', roll: '1' })).toBeNull();
    expect(parseHouseVoteRoute({ congress: '1', session: '1', roll: 'z' })).toBeNull();
  });
});

describe('record routes', () => {
  test('amendment', () => {
    expect(parseAmendmentRoute({ congress: '117', type: 'SAMDT', number: '12' })).toEqual({ congress: 117, type: 'samdt', number: '12', key: '117-SAMDT-12' });
    expect(parseAmendmentRoute({ congress: '117', type: 'xamdt', number: '12' })).toBeNull();
    expect(parseAmendmentRoute({ congress: '1/', type: 'samdt', number: '12' })).toBeNull();
  });
  test('nomination', () => {
    expect(parseNominationRoute({ congress: '119', id: '1272-5' })).toEqual({ congress: 119, id: '1272-5', key: '119-1272-5' });
    expect(parseNominationRoute({ congress: '119', id: 'a b' })).toBeNull();
  });
  test('treaty', () => {
    expect(parseTreatyRoute({ congress: '117', number: '1' })).toEqual({ congress: 117, number: 1, suffix: undefined, key: '117-1-undefined' });
    expect(parseTreatyRoute({ congress: '117', number: '1', suffix: 'A' })).toMatchObject({ suffix: 'A', key: '117-1-A' });
    expect(parseTreatyRoute({ congress: '117', number: '1', suffix: ['B'] })).toMatchObject({ suffix: 'B' });
    expect(parseTreatyRoute({ congress: '117', number: '1', suffix: ['A', 'B'] })).toBeNull();
    expect(parseTreatyRoute({ congress: '117', number: '1', suffix: 'a/b' })).toBeNull();
    expect(parseTreatyRoute({ congress: '117', number: '1_' })).toBeNull();
  });
  test('committee', () => {
    expect(parseCommitteeRoute({ chamber: 'Senate', code: 'ssju00' }, { tab: 'bills', offset: '5' })).toEqual({ chamber: 'senate', code: 'ssju00', tab: 'bills', offset: 5, key: 'senate-ssju00' });
    expect(parseCommitteeRoute({ chamber: 'senate', code: 'ssju00' }, {})).toMatchObject({ tab: '', offset: 0 });
    expect(parseCommitteeRoute({ chamber: 'nope', code: 'x' }, {})).toBeNull();
    expect(parseCommitteeRoute({ chamber: 'house', code: 'a b' }, {})).toBeNull();
  });
  test('committee report', () => {
    expect(parseCommitteeReportRoute({ congress: '117', type: 'HRPT', number: '9' })).toEqual({ congress: 117, type: 'hrpt', number: 9, key: '117-hrpt-9' });
    expect(parseCommitteeReportRoute({ congress: '117', type: 'xrpt', number: '9' })).toBeNull();
    expect(parseCommitteeReportRoute({ congress: '1 7', type: 'hrpt', number: '9' })).toBeNull();
  });
  test.each([
    ['parseCommitteePrintRoute', parseCommitteePrintRoute, 'jacket'],
    ['parseHearingRoute', parseHearingRoute, 'jacket'],
  ] as const)('%s', (_n, fn, k) => {
    expect(fn({ congress: '117', chamber: 'House', [k]: '5' })).toEqual({ congress: 117, chamber: 'house', jacket: 5, key: '117-house-5' });
    expect(fn({ congress: '117', chamber: 'bad', [k]: '5' })).toBeNull();
    expect(fn({ congress: 'x y', chamber: 'house', [k]: '5' })).toBeNull();
  });
  test('committee meeting', () => {
    expect(parseCommitteeMeetingRoute({ congress: '117', chamber: 'joint', id: '99' })).toEqual({ congress: 117, chamber: 'joint', id: '99', key: '117-joint-99' });
    expect(parseCommitteeMeetingRoute({ congress: '117', chamber: 'x', id: '99' })).toBeNull();
    // A meeting of no one chamber, as the lists link it.
    expect(parseCommitteeMeetingRoute({ congress: '119', chamber: 'NoChamber', id: '338960' })).toEqual({ congress: 119, chamber: 'nochamber', id: '338960', key: '119-nochamber-338960' });
    expect(parseCommitteeMeetingRoute({ congress: '117', chamber: 'house', id: '9 9' })).toBeNull();
  });
  test('communication', () => {
    expect(parseCommunicationRoute('house-communication', { congress: '117', type: 'EC', number: '5' })).toEqual({
      prefix: 'house-communication', congress: 117, type: 'ec', number: 5, key: '117-ec-5',
    });
    expect(parseCommunicationRoute('house-communication', { congress: '117', type: 'pom', number: '5' })).toBeNull();
    expect(parseCommunicationRoute('senate-communication', { congress: '117', type: 'pom', number: '5' })).toMatchObject({ type: 'pom' });
    expect(parseCommunicationRoute('senate-communication', { congress: '117', type: 'ml', number: '5' })).toBeNull();
    expect(parseCommunicationRoute('senate-communication', { congress: '1 7', type: 'ec', number: '5' })).toBeNull();
  });
  test('requirement', () => {
    expect(parseRequirementRoute({ number: '8070' }, { offset: '3' })).toEqual({ number: 8070, offset: 3, key: '8070' });
    expect(parseRequirementRoute({ number: 'x' }, {})).toBeNull();
  });
  test('crs report', () => {
    expect(parseCrsReportRoute({ id: 'R47175' })).toEqual({ id: 'R47175', key: 'R47175' });
    expect(parseCrsReportRoute({ id: 'R 1' })).toBeNull();
  });
  test('daily record', () => {
    expect(parseDailyRecordRoute({ volume: '171', issue: '5' })).toEqual({ volume: 171, issue: 5, key: '171-5' });
    expect(parseDailyRecordRoute({ volume: 'x', issue: '5' })).toBeNull();
    expect(parseDailyRecordRoute({ volume: '1', issue: 'y' })).toBeNull();
  });
  test('bound record', () => {
    expect(parseBoundRecordRoute({ year: '1995', month: '3', day: '7' })).toEqual({ year: 1995, month: 3, day: 7, key: '1995-3-7' });
    expect(parseBoundRecordRoute({ year: '1995', month: 'x', day: '7' })).toBeNull();
  });
});
