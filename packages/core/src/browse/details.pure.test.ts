import { describe, expect, jest, test } from '@jest/globals';
import {
  collectionCrumbs, committeeItems, congressCrumb, firstDate, legItems, opts, refetchAll, run, sectionCrumbs, sub0, textFormats, treatyItems, uniqActions,
  voteItems,
} from './details';
import type { AppDispatch } from '../store';
import { COLLECTIONS } from './collections';

test('constants and opts', () => {
  expect(sub0).toEqual({ subscribe: false });
  expect(opts()).toEqual({ subscribe: false, forceRefetch: false });
  expect(opts(2)).toEqual({ subscribe: false, forceRefetch: true });
});

test('run dispatches the action and unwraps it', async () => {
  const dispatch = jest.fn((a: unknown) => ({ unwrap: async () => ({ got: a }) })) as unknown as AppDispatch;
  await expect(run(dispatch, 'act')).resolves.toEqual({ got: 'act' });
});

describe('collectionCrumbs', () => {
  test('section, tab, Congress and tail', () => {
    expect(collectionCrumbs('nominations', 119, 'PN12')).toEqual([
      ['Senate', '/browse/nominations'], ['Nominations', '/browse/nominations'], ['119th Congress', '/browse/nominations?congress=119'], ['PN12', null],
    ]);
  });
  test('no Congress, tail, or section', () => {
    expect(collectionCrumbs('amendments')).toEqual([['Bills', '/'], ['Amendments', '/browse/amendments']]);
    expect(collectionCrumbs('amendments', 0, null)).toHaveLength(2);
    // house-votes has no tab of its own: falls back to the collection title
    const hv = collectionCrumbs('house-votes');
    expect(hv[0][0]).toBe('Votes');
    expect(hv[1][1]).toBe('/browse/house-votes');
  });
  test('a collection that belongs to no section has no section crumb', () => {
    COLLECTIONS.orphan = { ...COLLECTIONS.crs, title: 'Orphans' };
    try {
      expect(collectionCrumbs('orphan')).toEqual([['Orphans', '/browse/orphan']]);
    } finally {
      delete COLLECTIONS.orphan;
    }
  });
  test('a collection with no minCongress shows no Congress crumb', () => {
    expect(collectionCrumbs('daily-record', 119).map((c) => c[0])).toEqual(['Record', 'Daily Record']);
  });
});

describe('sectionCrumbs / congressCrumb', () => {
  test('section, then the tab unless it repeats the section name', () => {
    expect(sectionCrumbs('reports', [['x', null]])).toEqual([['Committees', '/browse/committees'], ['Reports', '/browse/reports'], ['x', null]]);
    expect(sectionCrumbs('committees', [['x', null]])).toEqual([['Committees', '/browse/committees'], ['x', null]]);
  });
  test('a collection with no section, or no tab', () => {
    expect(sectionCrumbs('nope', [['x', null]])).toEqual([['x', null]]);
    expect(sectionCrumbs('house-votes', [['x', null]])).toEqual([['Votes', '/votes'], ['x', null]]);
  });
  test('congressCrumb', () => {
    expect(congressCrumb('reports', 117)).toEqual(['117th Congress', '/browse/reports?congress=117']);
  });
});

describe('voteItems', () => {
  test('labels by chamber with date and extra text', () => {
    const refs = [
      { chamber: 'Senate' as const, congress: 119, session: 1, roll: 5, date: '2025-02-01' },
      { chamber: 'House' as const, congress: 119, session: 1, roll: 6 },
    ];
    expect(voteItems(refs)).toEqual([
      { label: 'Record vote 5 · Feb 1, 2025', href: '/vote/senate/119/1/5' },
      { label: 'Roll call 6', href: '/house-vote/119/1/6' },
    ]);
    expect(voteItems(refs, (v) => `r${v.roll}`).map((i) => i.label)).toEqual(['Record vote 5 · Feb 1, 2025 · r5', 'Roll call 6 · r6']);
  });
});

describe('record item lists', () => {
  test('committeeItems', () => {
    expect(
      committeeItems([
        { url: 'https://api.congress.gov/v3/committee/senate/ssju00', name: 'Judiciary', chamber: 'Senate', referralDate: '2025-01-03', activities: [{ name: 'Referred to', date: '2025-01-03' }] },
        { systemCode: 'hsag00' },
      ]),
    ).toEqual([
      { href: '/committee/senate/ssju00', label: 'Judiciary', sub: 'Senate · referred Jan 3, 2025 · Referred to · Jan 3, 2025' },
      { href: null, label: 'HSAG00', sub: '' },
    ]);
    expect(committeeItems()).toEqual([]);
    expect(committeeItems([{}])[0].label).toBe('');
  });
  test('legItems', () => {
    expect(
      legItems([
        { url: 'https://api.congress.gov/v3/bill/119/hr/1', congress: 119, type: 'HR', number: 1, title: 'A title' },
        { congress: 119, type: 'SAMDT', number: '2' },
        { type: 'zz', number: 3 },
      ]),
    ).toEqual([
      { href: '/bill/119/hr/1', label: 'H.R. 1', sub: 'A title · 119th Congress' },
      { href: '/amendment/119/samdt/2', label: 'S.Amdt. 2', sub: '119th Congress' },
      { href: null, label: 'ZZ 3', sub: '' },
    ]);
    expect(legItems()).toEqual([]);
  });
  test('treatyItems', () => {
    expect(treatyItems([{ url: 'https://api.congress.gov/v3/treaty/117/1/A', congress: 117, number: 1, part: 'A' }, { congress: 116, number: '2' }])).toEqual([
      { href: '/treaty/117/1/A', label: 'Treaty Doc. 117-1A' },
      { href: null, label: 'Treaty Doc. 116-2' },
    ]);
    expect(treatyItems()).toEqual([]);
  });
});

test('textFormats flattens nested and flat lists', () => {
  expect(textFormats([{ formats: [{ url: 'a' }, { url: 'b' }] }, { url: 'c', type: 'PDF' }])).toEqual([{ url: 'a' }, { url: 'b' }, { url: 'c', type: 'PDF' }]);
  expect(textFormats()).toEqual([]);
});

test('uniqActions keeps the first of each date and text', () => {
  const a = { actionDate: '1', text: 'x' };
  expect(uniqActions([a, { ...a }, { actionDate: '2', text: 'x' }])).toHaveLength(2);
  expect(uniqActions(null)).toEqual([]);
  expect(uniqActions(undefined)).toEqual([]);
});

test('firstDate', () => {
  const actions = [{ actionDate: '2025-03-01', text: 'passed' }, { actionDate: '2025-02-01', text: 'passed' }, { text: 'passed' }, { actionDate: '2025-01-01' }, { actionDate: '2025-01-05', text: 'other' }];
  expect(firstDate(actions, (t) => t === 'passed')).toBe('2025-02-01');
  expect(firstDate(actions, (t) => t === 'nothing')).toBeUndefined();
  expect(firstDate(actions, (t) => t === '')).toBe('2025-01-01');
});

test('refetchAll skips uninitialized queries', () => {
  const a = { refetch: jest.fn() };
  const b = { isUninitialized: true, refetch: jest.fn() };
  const c = { isUninitialized: false, refetch: jest.fn() };
  refetchAll(a, b, c);
  expect(a.refetch).toHaveBeenCalled();
  expect(b.refetch).not.toHaveBeenCalled();
  expect(c.refetch).toHaveBeenCalled();
  refetchAll();
});
