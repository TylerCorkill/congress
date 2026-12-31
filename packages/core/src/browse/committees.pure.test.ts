import { describe, expect, test } from '@jest/globals';
import { COLLECTIONS, houseCommRows, nominationRows, reportRows, senateCommRows } from './collections';
import { committeeBillRows, committeeSubList, meetingArg, shownText } from './committees';

describe('committeeBillRows', () => {
  test('key and enrich', () => {
    const b = { congress: 119, type: 'HR', number: '12' };
    expect(committeeBillRows.keyOf?.(b, 0)).toBe('119-hr-12');
    expect(committeeBillRows.enrich?.(b)).toEqual(expect.any(Function));
  });
  test('a row without a Congress has no line', () => {
    expect(committeeBillRows.row({ type: 'S', number: '1' }).line).toBeUndefined();
  });
  test('row', () => {
    const b = { congress: 119, type: 'HR', number: '12', relationshipType: 'Referred to', actionDate: '2025-02-03T00:00:00Z' };
    expect(committeeBillRows.row(b, { bill: { title: 'T' } })).toEqual({
      href: '/bill/119/hr/12', num: 'H.R. 12', title: 'T', meta: 'Referred to · Feb 3, 2025 · 119th Congress',
      line: '119th Congress', status: 'Referred to', date: expect.stringMatching(/^Feb 3/),
    });
    expect(committeeBillRows.row({ congress: 119, type: 'S', number: '1' })).toEqual({ href: '/bill/119/s/1', num: 'S. 1', title: undefined, meta: '119th Congress', line: '119th Congress', date: '' });
  });
});

test('shownText keeps only http(s) links', () => {
  expect(shownText([{ url: 'https://a' }, { url: 'ftp://b' }, {}, { url: 'http://c', type: 'PDF' }])).toEqual([{ url: 'https://a' }, { url: 'http://c', type: 'PDF' }]);
  expect(shownText([])).toEqual([]);
});

describe('committeeSubList', () => {
  test.each([
    ['bills', committeeBillRows, true],
    ['reports', reportRows, true],
    ['nominations', nominationRows, false],
  ] as const)('%s', (tab, cfg, oldestFirst) => {
    const r = committeeSubList(tab, 'house', 'hsag00');
    expect(r.cfg).toBe(cfg);
    expect(r.oldestFirst).toBe(oldestFirst);
    expect(r.deps).toEqual(['house', 'hsag00']);
    expect(r.refresh).toBe(0);
    expect(typeof r.fetchPage).toBe('function');
  });
  test('communications follow the committee\'s chamber', () => {
    expect(committeeSubList('communications', 'senate', 'ssju00', 3)).toMatchObject({ cfg: senateCommRows, oldestFirst: true, deps: ['senate', 'ssju00'], refresh: 3 });
    expect(committeeSubList('communications', 'house', 'hsag00').cfg).toBe(houseCommRows);
    expect(committeeSubList('communications', 'joint', 'jsec00').cfg).toBe(houseCommRows);
  });
  test('the collections registry is the source of the shared rows', () => {
    expect(COLLECTIONS.reports.row).toBe(reportRows.row);
  });
});

test('meetingArg reads the Congress, chamber and event from the url', () => {
  expect(meetingArg('https://api.congress.gov/v3/committee-meeting/119/Senate/338900?format=json')).toEqual({ congress: 119, chamber: 'senate', eventId: '338900' });
  expect(meetingArg('https://api.congress.gov/v3/committee-meeting/119/joint/1/')).toEqual({ congress: 119, chamber: 'joint', eventId: '1' });
  expect(meetingArg('https://api.congress.gov/v3/committee-meeting/119/house/1x')).toBeNull();
  expect(meetingArg('https://api.congress.gov/v3/hearing/119/house/1')).toBeNull();
  expect(meetingArg(undefined)).toBeNull();
});
