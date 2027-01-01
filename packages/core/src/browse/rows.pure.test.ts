import { describe, expect, test } from '@jest/globals';
import {
  cmteNames, keyFor, listRows, meetingStatusTag, meetingStatusTone, nominationId, recordOf, rowText,
  treatyHref, type RowConfig, type RowModel,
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

  test('a status of official text loses its period, which would sit before the date', () => {
    const status = (s: string) => recordOf({ k: 'a', r: { status: s }, pending: false }).status;
    expect(status('Referred to the Committee.')).toBe('Referred to the Committee');
    expect(status('Held...')).toBe('Held...');
    expect(status('Agreed to, 51 to 50')).toBe('Agreed to, 51 to 50');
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
  test('joins number, title or fallback, line, status, date and the search extras, lowercased, without the empty ones', () => {
    expect(rowText({ num: 'H.R. 1', title: 'The Title', search: ['Extra', null, undefined, false, 0] })).toBe('h.r. 1 the title extra');
    expect(rowText({ title: 'T', line: 'Amends H.R. 1', status: 'Agreed to', date: 'Dec 11' })).toContain('t amends h.r. 1 agreed to dec 11');
    expect(rowText({ fallback: 'Fallback' })).toBe('fallback');
    expect(rowText({ title: 'T', match: 'Only This' })).toBe('only this');
    expect(rowText({})).toBe('');
  });
});

describe('listRows', () => {
  type Item = { id: string; name: string };
  const items: Item[] = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }];
  const row = (it: Item, d?: string | null): RowModel => ({ title: it.name, line: d ?? undefined });
  const plain: RowConfig<Item, string> = { row, keyOf: (it) => it.id };
  const enriched: RowConfig<Item, string> = { ...plain, enrich: (it) => (it.id === 'a' ? async () => 'detail' : null) };

  test('rows without enrich are never pending', () => {
    expect(listRows(items, plain, new Map(), false).map((r) => [r.k, r.pending])).toEqual([['a', false], ['b', false]]);
  });
  test('pending until the detail arrives, except in demo mode or when there is nothing to fetch', () => {
    expect(listRows(items, enriched, new Map(), false).map((r) => r.pending)).toEqual([true, false]);
    expect(listRows(items, enriched, new Map([['a', 'x']]), false)[0]).toMatchObject({ pending: false, r: { line: 'x' } });
    expect(listRows(items, enriched, new Map([['a', null]]), false)[0].pending).toBe(false);
    expect(listRows(items, enriched, new Map(), true).map((r) => r.pending)).toEqual([false, false]);
  });
  test('filter matches the row text, trimmed and case-insensitive', () => {
    expect(listRows(items, plain, new Map(), false, '  BET ').map((r) => r.k)).toEqual(['b']);
    expect(listRows(items, plain, new Map(), false, '  ').map((r) => r.k)).toEqual(['a', 'b']);
    expect(listRows(items, plain, new Map([['a', 'zed']]), false, 'zed').map((r) => r.k)).toEqual(['a']);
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
