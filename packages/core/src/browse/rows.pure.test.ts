import { describe, expect, test } from '@jest/globals';
import {
  amendmentOutcome, cmteNames, keyFor, latestLine, lines, listRows, meetingStatusTag, meetingStatusTone, nominationId, nominationStatus, recordOf, rowText,
  treatyHref, voteResultTone, type RowConfig, type RowModel,
} from './rows';

describe('recordOf', () => {
  test('the row as a record list takes it', () => {
    const r: RowModel = { href: '/x', num: 'N1', title: 'T', line: 'who', status: 'Reported', date: 'Dec 11' };
    expect(recordOf({ k: 'a', r, pending: false })).toEqual({ key: 'a', number: 'N1', title: 'T', href: '/x', meta: 'who', status: 'Reported', date: 'Dec 11', testID: 'collection-row', loading: false });
  });

  test.each([
    [{ num: 'N1', fallback: 'fb' }, false, 'fb', false],
    [{ num: 'N1', fallback: 'fb' }, true, 'fb', true],
    [{ num: 'N1' }, true, 'N1', true],
    [{ num: 'N1' }, false, 'Untitled', false],
    [{}, true, 'Untitled', true],
    [{ num: 'N1', title: 'T' }, true, 'T', false],
  ])('%j (pending %s) is titled "%s"', (r, pending, title, loading) => {
    expect(recordOf({ k: 'a', r, pending })).toMatchObject({ title, loading, href: undefined, meta: undefined, status: undefined, date: undefined });
  });

  test('a row without a number has an empty one', () => {
    expect(recordOf({ k: 'a', r: {}, pending: false }).number).toBe('');
  });
});

describe('keyFor', () => {
  test('uses keyOf or the index', () => {
    expect(keyFor({ row: () => ({}), keyOf: (x: string, i) => `${x}${i}` }, 'a', 2)).toBe('a2');
    expect(keyFor({ row: () => ({}) }, 'a', 2)).toBe('2');
  });
});

describe('rowText', () => {
  test('joins number, title or fallback, a plain meta line and the search extras, lowercased', () => {
    expect(rowText({ num: 'H.R. 1', title: 'The Title', meta: 'Some Meta', search: ['Extra', null, undefined] })).toBe('h.r. 1 the title    some meta extra  ');
    expect(rowText({ title: 'T', line: 'Amends H.R. 1', status: 'Agreed to', date: 'Dec 11' })).toContain('t amends h.r. 1 agreed to dec 11');
    expect(rowText({ fallback: 'Fallback', meta: [['x']] })).toBe(' fallback    ');
    expect(rowText({})).toBe('     ');
  });
});

describe('listRows', () => {
  type Item = { id: string; name: string };
  const items: Item[] = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }];
  const row = (it: Item, d?: string | null): RowModel => ({ title: it.name, meta: d ?? undefined });
  const plain: RowConfig<Item, string> = { row, keyOf: (it) => it.id };
  const enriched: RowConfig<Item, string> = { ...plain, enrich: (it) => (it.id === 'a' ? async () => 'detail' : null) };

  test('rows without enrich are never pending', () => {
    expect(listRows(items, plain, new Map(), false).map((r) => [r.k, r.pending])).toEqual([['a', false], ['b', false]]);
  });
  test('pending until the detail arrives, except in demo mode or when there is nothing to fetch', () => {
    expect(listRows(items, enriched, new Map(), false).map((r) => r.pending)).toEqual([true, false]);
    expect(listRows(items, enriched, new Map([['a', 'x']]), false)[0]).toMatchObject({ pending: false, r: { meta: 'x' } });
    expect(listRows(items, enriched, new Map([['a', null]]), false)[0].pending).toBe(false);
    expect(listRows(items, enriched, new Map(), true).map((r) => r.pending)).toEqual([false, false]);
  });
  test('filter matches the row text, trimmed and case-insensitive', () => {
    expect(listRows(items, plain, new Map(), false, '  BET ').map((r) => r.k)).toEqual(['b']);
    expect(listRows(items, plain, new Map(), false, '  ').map((r) => r.k)).toEqual(['a', 'b']);
    expect(listRows(items, plain, new Map([['a', 'zed']]), false, 'zed').map((r) => r.k)).toEqual(['a']);
  });
});

describe('meta helpers', () => {
  test('latestLine', () => {
    expect(latestLine({ actionDate: '2025-01-03', text: 'Referred' })).toEqual([{ bold: 'Jan 3, 2025' }, ' · Referred']);
    expect(latestLine({ text: 'x' })).toEqual([{ bold: '' }, ' · x']);
    expect(latestLine({ actionDate: '2025-01-03' })).toEqual([]);
    expect(latestLine(null)).toEqual([]);
    expect(latestLine()).toEqual([]);
  });
  test('lines drops empty parts and wraps strings', () => {
    expect(lines('a', null, undefined, false, '', [], ['b', { bold: 'c' }])).toEqual([['a'], ['b', { bold: 'c' }]]);
    expect(lines()).toEqual([]);
  });
});

describe('nominationStatus', () => {
  test.each([
    ['Confirmed by the Senate', ['Confirmed', 'law']],
    ['Withdrawn by President', ['Withdrawn', 'bad']],
    ['Returned to the President under Rule', ['Returned', 'bad']],
    ['Rejected', ['Rejected', 'bad']],
    ['Cloture failed', ['Rejected', 'bad']],
    ['Reported favorably', ['On calendar', 'passed']],
    ['Placed on Executive Calendar', ['On calendar', 'passed']],
    ['Discharged from committee', ['On calendar', 'passed']],
    ['Referred to committee', ['In committee', 'neutral']],
    ['', ['In committee', 'neutral']],
  ])('%s', (text, out) => {
    expect(nominationStatus({ latestAction: { text } })).toEqual(out);
  });
  test('missing action', () => {
    expect(nominationStatus({})).toEqual(['In committee', 'neutral']);
    expect(nominationStatus({ latestAction: null })).toEqual(['In committee', 'neutral']);
    expect(nominationStatus({ latestAction: {} })).toEqual(['In committee', 'neutral']);
  });
});

test('nominationId', () => {
  expect(nominationId({ url: 'https://api.congress.gov/v3/nomination/119/1272-5?format=json' })).toBe('1272-5');
  expect(nominationId({ number: 1272, partNumber: '05' })).toBe('1272-5');
  expect(nominationId({ number: 1272, partNumber: '00' })).toBe('1272');
  expect(nominationId({ number: 1272 })).toBe('1272');
});

describe('statuses', () => {
  test.each([['Cancelled', 'bad'], ['postponed', 'bad'], ['Rescheduled', 'president'], ['Scheduled', 'neutral'], ['', 'neutral'], [undefined, 'neutral']])('meetingStatusTone(%s)', (s, t) => {
    expect(meetingStatusTone(s)).toBe(t);
  });
  test('meetingStatusTag', () => {
    expect(meetingStatusTag('Cancelled')).toEqual({ label: 'Cancelled', tone: 'bad' });
    expect(meetingStatusTag()).toEqual({ label: '', tone: 'neutral' });
  });
  test.each([
    ['Amendment SA 12 not agreed to', ['Rejected', 'bad']],
    ['Motion tabled', ['Rejected', 'bad']],
    ['Amendment agreed to by voice vote', ['Adopted', 'law']],
    ['Amendment adopted', ['Adopted', 'law']],
    ['Submitted', null],
  ])('amendmentOutcome(%s)', (text, out) => {
    expect(amendmentOutcome(text)).toEqual(out);
  });
  test('amendmentOutcome default', () => {
    expect(amendmentOutcome()).toBeNull();
  });
  test.each([['Passed', 'law'], ['Agreed to', 'law'], ['Failed', 'bad'], ['Tie', 'neutral'], ['', 'neutral'], [undefined, 'neutral']])('voteResultTone(%s)', (r, t) => {
    expect(voteResultTone(r)).toBe(t);
  });
});

test('cmteNames', () => {
  expect(cmteNames([{ name: 'A' }, {}, { name: 'B' }])).toBe('A, B');
  expect(cmteNames()).toBe('');
});

test('treatyHref', () => {
  expect(treatyHref(117, 1)).toBe('/treaty/117/1');
  expect(treatyHref(117, 1, 'A')).toBe('/treaty/117/1/A');
  expect(treatyHref(117, 1, null)).toBe('/treaty/117/1');
});
