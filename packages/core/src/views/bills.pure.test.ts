import { describe, expect, test } from '@jest/globals';
import type { BillListItem } from '@congress/api/types';
import { BILL_SORTS, billKey, billSortOptions, billTypeOptions, congressGovList } from './bills';

const bill = (type: string, number: string, date?: string): BillListItem => ({ congress: 119, type, number, latestAction: date ? { actionDate: date } : undefined }) as BillListItem;

test('billKey lower-cases the type', () => {
  expect(billKey(bill('HR', '12'))).toBe('119-hr-12');
  expect(billKey(bill('sjres', '3'))).toBe('119-sjres-3');
});

describe('billTypeOptions', () => {
  test('both chambers: All types, Became law, then every type with its code', () => {
    const o = billTypeOptions('both');
    expect(o.slice(0, 2)).toEqual([{ id: '', label: 'All types' }, { id: 'law', label: 'Became law' }]);
    expect(o).toHaveLength(10);
    expect(o[2]).toEqual({ id: 'hr', label: 'House bills', code: 'H.R.' });
  });
  test('house and senate: that chamber\'s types with short labels', () => {
    expect(billTypeOptions('house')).toEqual([
      { id: 'hr', label: 'Bills', code: 'H.R.' },
      { id: 'hjres', label: 'Joint resolutions', code: 'H.J.Res.' },
      { id: 'hconres', label: 'Concurrent resolutions', code: 'H.Con.Res.' },
      { id: 'hres', label: 'Simple resolutions', code: 'H.Res.' },
    ]);
    expect(billTypeOptions('senate').map((x) => x.id)).toEqual(['s', 'sjres', 'sconres', 'sres']);
  });
});

test('billSortOptions disables the supporter sort in demo mode', () => {
  const normal = billSortOptions(false);
  expect(normal.map((o) => o.id)).toEqual(['updated', 'updated-asc', 'action', 'action-asc', 'supporters']);
  expect(normal.every((o) => !o.disabled)).toBe(true);
  const demo = billSortOptions(true);
  expect(demo.find((o) => o.id === 'supporters')).toEqual({ id: 'supporters', label: 'Most supporters (this page) (needs API key)', disabled: true });
  expect(demo.filter((o) => o.disabled)).toHaveLength(1);
});

describe('BILL_SORTS', () => {
  const a = bill('hr', '1', '2025-01-01');
  const b = bill('hr', '2', '2025-02-01');
  const none = bill('hr', '3');
  test('server sorts have no client compare', () => {
    expect(BILL_SORTS.updated.compare).toBeUndefined();
    expect(BILL_SORTS['updated-asc'].api).toBe('updateDate asc');
  });
  test('latest action newest and oldest first (missing dates as empty)', () => {
    expect([a, b, none].sort((x, y) => BILL_SORTS.action.compare!(x, y, new Map())).map((x) => x.number)).toEqual(['2', '1', '3']);
    expect([a, b, none].sort((x, y) => BILL_SORTS['action-asc'].compare!(x, y, new Map())).map((x) => x.number)).toEqual(['3', '1', '2']);
  });
  test('supporters: unknown last, ties by newest action', () => {
    const d = new Map([[billKey(a), { supporters: 5 }], [billKey(b), { supporters: 5 }], [billKey(none), null]]);
    const cmp = BILL_SORTS.supporters.compare!;
    expect([none, a, b].sort((x, y) => cmp(x, y, d)).map((x) => x.number)).toEqual(['2', '1', '3']);
    const knownB = new Map([[billKey(b), { supporters: 1 }]]);
    expect(cmp(a, b, knownB)).toBeGreaterThan(0);
    expect(cmp(b, a, knownB)).toBeLessThan(0);
    const more = new Map([[billKey(a), { supporters: 9 }], [billKey(b), { supporters: 2 }]]);
    expect([b, a].sort((x, y) => cmp(x, y, more)).map((x) => x.number)).toEqual(['1', '2']);
  });
});

describe('congressGovList', () => {
  test('laws', () => {
    expect(congressGovList(119, 'law')).toBe('https://www.congress.gov/public-laws/119th-congress');
  });
  test('a legislation search for the Congress', () => {
    const url = congressGovList(117, '');
    expect(url.startsWith('https://www.congress.gov/search?q=')).toBe(true);
    expect(JSON.parse(decodeURIComponent(url.split('q=')[1]))).toEqual({ congress: ['117'], source: 'legislation' });
    expect(congressGovList(117, 'hr')).toBe(url);
  });
});
