import { describe, expect, it } from 'vitest';
import { CURRENT_CONGRESS, PAGE_SIZE } from './format';
import {
  parseAmendmentRoute, parseBillRoute, parseBillsParams, parseBoundRecordRoute, parseCollectionRoute, parseCommitteeMeetingRoute,
  parseCommitteePrintRoute, parseCommitteeReportRoute, parseCommitteeRoute, parseCommunicationRoute, parseCongressParam, parseCrsReportRoute,
  parseDailyRecordRoute, parseFingerprintRoute, parseHearingRoute, parseHouseVoteRoute, parseMemberRoute, parseMembersParams,
  parseNominationRoute, parseRequirementRoute, parseSearchParams, parseSenateVoteRoute, parseTreatyRoute, parseVotesParams,
} from './routeParams';

describe('list params', () => {
  it('parses the bills list', () => {
    expect(parseBillsParams({})).toEqual({ congress: CURRENT_CONGRESS, chamber: '', type: '', sort: '', offset: 0, from: '', to: '', limit: PAGE_SIZE });
    expect(parseBillsParams({ congress: '118', chamber: 'House', type: 'SJRES', sort: 'x', offset: '50', from: '2024-01-01', to: '2024-02-30x', limit: '100' })).toEqual({
      congress: 118, chamber: 'house', type: 'hjres', sort: 'x', offset: 50, from: '2024-01-01', to: '', limit: 100,
    });
    expect(parseBillsParams({ chamber: 'joint', type: 'sjres', limit: '7', to: '2024-13-45' })).toMatchObject({ chamber: '', type: 'sjres', limit: PAGE_SIZE, to: '' });
  });

  it('parses the members list', () => {
    expect(parseMembersParams({})).toEqual({ state: '', chamber: '', party: '', status: '', congress: CURRENT_CONGRESS, offset: 0 });
    expect(parseMembersParams({ state: 'or', chamber: 'senate', party: 'd', current: 'true', congress: '118', offset: '5' })).toEqual({
      state: 'OR', chamber: 'senate', party: 'D', status: 'current', congress: 118, offset: 5,
    });
    expect(parseMembersParams({ state: 'zz', chamber: 'joint', party: 'x', current: 'false', congress: '999' })).toMatchObject({
      state: '', chamber: '', party: '', status: 'former', congress: CURRENT_CONGRESS,
    });
    expect(parseMembersParams({ chamber: 'house', current: 'all' })).toMatchObject({ chamber: 'house', status: 'all' });
  });

  it('parses the votes list, keyed without offset', () => {
    const v = parseVotesParams({ chamber: 'house', session: '2', result: 'passed', sort: 'margin', congress: '118', offset: '50' });
    expect(v).toMatchObject({ chamber: 'house', congress: 118, session: 2, result: 'passed', sort: 'margin', offset: 50 });
    expect(v.key).toBe(JSON.stringify({ chamber: 'house', congress: 118, session: 2, result: 'passed', sort: 'margin' }));
    expect(parseVotesParams({ chamber: 'senate', session: '1', result: 'failed' })).toMatchObject({ chamber: 'senate', session: 1, result: 'failed', sort: '' });
    expect(parseVotesParams({ chamber: 'x', session: '3', result: 'x', sort: 'x' })).toMatchObject({ chamber: '', session: 0, result: '', sort: '' });
  });

  it('parses the Congress param', () => {
    expect(parseCongressParam('118')).toBe(118);
    expect(parseCongressParam('93')).toBe(93);
    expect(parseCongressParam('92')).toBe(CURRENT_CONGRESS);
    expect(parseCongressParam(String(CURRENT_CONGRESS + 1))).toBe(CURRENT_CONGRESS);
    expect(parseCongressParam('118.5')).toBe(CURRENT_CONGRESS);
    expect(parseCongressParam(null)).toBe(CURRENT_CONGRESS);
  });

  it('parses search params', () => {
    expect(parseSearchParams({ q: 'x'.repeat(400), congress: '117' })).toEqual({ q: 'x'.repeat(300), congress: 117 });
    expect(parseSearchParams({})).toEqual({ q: '', congress: CURRENT_CONGRESS });
  });

  it('parses the fingerprint route', () => {
    expect(parseFingerprintRoute({ congress: '118' }, {})).toEqual({ congress: 118, scope: { party: '', state: '', chamber: '' }, area: '', offset: 0, key: '118|||' });
    expect(parseFingerprintRoute({ congress: '118' }, { party: 'r', state: 'tx', chamber: 'House', area: 'Health', offset: '20' })).toEqual({
      congress: 118, scope: { party: 'R', state: 'TX', chamber: 'house' }, area: 'Health', offset: 20, key: '118|R|TX|house',
    });
    for (const [c, sp] of [
      ['x', {}], ['92', {}], [String(CURRENT_CONGRESS + 1), {}],
      ['118', { party: 'Q' }], ['118', { state: 'ZZ' }], ['118', { chamber: 'joint' }],
    ] as const) expect(parseFingerprintRoute({ congress: c }, sp)).toBeNull();
  });

  it('parses collection routes', () => {
    expect(parseCollectionRoute({ key: 'treaties' }, { congress: '118', offset: ['50', '100'] })).toEqual({
      colKey: 'treaties', params: { congress: '118', offset: '50' }, key: 'treaties?congress=118&offset=50',
    });
    expect(parseCollectionRoute({ key: 'nope' }, {})).toBeNull();
  });
});

describe('record routes', () => {
  it('parses bills', () => {
    expect(parseBillRoute({ congress: '118', type: 'HR', number: '2882' })).toEqual({ congress: 118, type: 'hr', number: 2882, key: '118-hr-2882' });
    expect(parseBillRoute({ congress: '118', type: 'xx', number: '1' })).toBeNull();
    expect(parseBillRoute({ congress: '1.5', type: 'hr', number: '1' })).toBeNull();
    expect(parseBillRoute({ congress: '118', type: 'hr', number: 'a' })).toBeNull();
  });

  it('parses members', () => {
    expect(parseMemberRoute({ id: 'c001133' }, { tab: 'cosponsored', offset: '50', fp: '118' })).toEqual({ id: 'C001133', tab: 'cosponsored', offset: 50, fp: 118, key: 'c001133' });
    expect(parseMemberRoute({ id: 'X' }, { tab: 'other' })).toMatchObject({ tab: 'sponsored', offset: 0, fp: 0 });
    expect(parseMemberRoute({ id: 'a/b' }, {})).toBeNull();
  });

  it('parses roll calls', () => {
    expect(parseSenateVoteRoute({ congress: '118', session: '3', roll: '12' })).toEqual({ congress: 118, session: 3, roll: 12, key: '118-3-12' });
    expect(parseSenateVoteRoute({ congress: '118', session: '4', roll: '12' })).toBeNull();
    expect(parseSenateVoteRoute({ congress: 'x', session: '1', roll: '1' })).toBeNull();
    expect(parseHouseVoteRoute({ congress: '118', session: '2', roll: '32' })).toEqual({ congress: 118, session: 2, roll: 32, key: '118-2-32' });
    expect(parseHouseVoteRoute({ congress: '118', session: '3', roll: '1' })).toBeNull();
    expect(parseHouseVoteRoute({ congress: '118', session: '1', roll: '1a' })).toBeNull();
  });

  it('parses amendments and nominations', () => {
    expect(parseAmendmentRoute({ congress: '118', type: 'SAMDT', number: '5' })).toEqual({ congress: 118, type: 'samdt', number: '5', key: '118-SAMDT-5' });
    expect(parseAmendmentRoute({ congress: '118', type: 'hr', number: '5' })).toBeNull();
    expect(parseAmendmentRoute({ congress: '118', type: 'samdt', number: '5/6' })).toBeNull();
    expect(parseNominationRoute({ congress: '118', id: '1272-5' })).toEqual({ congress: 118, id: '1272-5', key: '118-1272-5' });
    expect(parseNominationRoute({ congress: '118', id: '1 2' })).toBeNull();
  });

  it('parses treaties with an optional suffix', () => {
    expect(parseTreatyRoute({ congress: '117', number: '1' })).toEqual({ congress: 117, number: 1, suffix: undefined, key: '117-1-undefined' });
    expect(parseTreatyRoute({ congress: '117', number: '1', suffix: 'A' })).toMatchObject({ suffix: 'A', key: '117-1-A' });
    expect(parseTreatyRoute({ congress: '117', number: '1', suffix: ['B'] })).toMatchObject({ suffix: 'B' });
    expect(parseTreatyRoute({ congress: '117', number: '1', suffix: ['A', 'B'] })).toBeNull();
    expect(parseTreatyRoute({ congress: '117', number: '1', suffix: '?' })).toBeNull();
  });

  it('parses committee routes', () => {
    expect(parseCommitteeRoute({ chamber: 'Senate', code: 'ssju00' }, { tab: 'bills', offset: '10' })).toEqual({
      chamber: 'senate', code: 'ssju00', tab: 'bills', offset: 10, key: 'senate-ssju00',
    });
    expect(parseCommitteeRoute({ chamber: 'other', code: 'x' }, {})).toBeNull();
    expect(parseCommitteeRoute({ chamber: 'house', code: 'a.b' }, {})).toBeNull();
    expect(parseCommitteeReportRoute({ congress: '118', type: 'HRPT', number: '5' })).toEqual({ congress: 118, type: 'hrpt', number: 5, key: '118-hrpt-5' });
    expect(parseCommitteeReportRoute({ congress: '118', type: 'xrpt', number: '5' })).toBeNull();
    expect(parseCommitteeReportRoute({ congress: '118', type: 'srpt', number: '' })).toBeNull();
    expect(parseCommitteePrintRoute({ congress: '118', chamber: 'joint', jacket: '123' })).toEqual({ congress: 118, chamber: 'joint', jacket: 123, key: '118-joint-123' });
    expect(parseCommitteePrintRoute({ congress: '118', chamber: 'x', jacket: '1' })).toBeNull();
    expect(parseCommitteeMeetingRoute({ congress: '118', chamber: 'house', id: '115538' })).toEqual({ congress: 118, chamber: 'house', id: '115538', key: '118-house-115538' });
    expect(parseCommitteeMeetingRoute({ congress: '118', chamber: 'house', id: '' })).toBeNull();
    expect(parseHearingRoute({ congress: '118', chamber: 'senate', jacket: '52' })).toEqual({ congress: 118, chamber: 'senate', jacket: 52, key: '118-senate-52' });
    expect(parseHearingRoute({ congress: '118', chamber: 'senate', jacket: '%' })).toBeNull();
  });

  it('parses communications per chamber', () => {
    expect(parseCommunicationRoute('house-communication', { congress: '118', type: 'ML', number: '3' })).toEqual({
      prefix: 'house-communication', congress: 118, type: 'ml', number: 3, key: '118-ml-3',
    });
    expect(parseCommunicationRoute('house-communication', { congress: '118', type: 'pom', number: '3' })).toBeNull();
    expect(parseCommunicationRoute('senate-communication', { congress: '118', type: 'pom', number: '3' })).toMatchObject({ type: 'pom' });
    expect(parseCommunicationRoute('senate-communication', { congress: '118', type: 'ml', number: '3' })).toBeNull();
    expect(parseCommunicationRoute('senate-communication', { congress: '1/1', type: 'ec', number: '3' })).toBeNull();
  });

  it('parses Record and reference routes', () => {
    expect(parseRequirementRoute({ number: '8070' }, { offset: '50' })).toEqual({ number: 8070, offset: 50, key: '8070' });
    expect(parseRequirementRoute({ number: 'x' }, {})).toBeNull();
    expect(parseCrsReportRoute({ id: 'R47175' })).toEqual({ id: 'R47175', key: 'R47175' });
    expect(parseCrsReportRoute({ id: 'R 1' })).toBeNull();
    expect(parseDailyRecordRoute({ volume: '170', issue: '54' })).toEqual({ volume: 170, issue: 54, key: '170-54' });
    expect(parseDailyRecordRoute({ volume: '170', issue: 'x' })).toBeNull();
    expect(parseBoundRecordRoute({ year: '2024', month: '3', day: '23' })).toEqual({ year: 2024, month: 3, day: 23, key: '2024-3-23' });
    expect(parseBoundRecordRoute({ year: '2024', month: 'march', day: '23' })).toBeNull();
  });
});
