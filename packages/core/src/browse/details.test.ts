// The pure helpers of the detail pages (details.ts, records.ts). Their hooks are #47's.
import { describe, expect, it, vi } from 'vitest';
import { day } from '../format';
import {
  collectionCrumbs, committeeItems, congressCrumb, firstDate, legItems, opts, refetchAll, sectionCrumbs, textFormats, treatyItems, uniqActions, voteItems,
} from './details';
import { RECORD_SHORT, isPdf, pageRange, recordSectionCards, recordSectionKey } from './records';

describe('crumbs', () => {
  it('builds a collection record\'s crumbs', () => {
    expect(collectionCrumbs('nominations', 118, 'PN12')).toEqual([
      ['Senate', '/browse/nominations'],
      ['Nominations', '/browse/nominations'],
      ['118th Congress', '/browse/nominations?congress=118'],
      ['PN12', null],
    ]);
    // No Congress crumb for collections without a Congress, or without one given.
    expect(collectionCrumbs('crs', 118)).toEqual([['Record', '/browse/daily-record'], ['CRS reports', '/browse/crs']]);
    expect(collectionCrumbs('treaties', null)).toHaveLength(2);
    expect(collectionCrumbs('house-votes', 118)).toEqual([['Votes', '/votes'], ['House roll-call votes', '/browse/house-votes'], ['118th Congress', '/browse/house-votes?congress=118']]);
  });

  it('builds section crumbs, skipping a tab named like its section', () => {
    expect(sectionCrumbs('reports', [['X', null]])).toEqual([['Committees', '/browse/committees'], ['Reports', '/browse/reports'], ['X', null]]);
    expect(sectionCrumbs('committees', [])).toEqual([['Committees', '/browse/committees']]);
    expect(sectionCrumbs('house-votes', [])).toEqual([['Votes', '/votes']]);
    expect(sectionCrumbs('nope', [['X', null]])).toEqual([['X', null]]);
    expect(congressCrumb('treaties', 117)).toEqual(['117th Congress', '/browse/treaties?congress=117']);
  });
});

describe('linked records', () => {
  it('lists cited roll calls', () => {
    expect(voteItems([{ chamber: 'Senate', congress: 118, session: 1, roll: 5, date: '2023-05-04' }, { chamber: 'House', congress: 118, session: 2, roll: 32 }], (v) => `#${v.roll}`)).toEqual([
      { label: `Record vote 5 · ${day('2023-05-04')} · #5`, href: '/vote/senate/118/1/5' },
      { label: 'Roll call 32 · #32', href: '/house-vote/118/2/32' },
    ]);
    expect(voteItems([{ chamber: 'House', congress: 118, session: 2, roll: 1 }])[0].label).toBe('Roll call 1');
  });

  it('lists committees, measures and treaties', () => {
    expect(committeeItems([
      { url: 'https://api.congress.gov/v3/committee/house/hsju00', name: 'Judiciary', chamber: 'House', referralDate: '2024-01-02', activities: [{ name: 'Referred to', date: '2024-01-02' }] },
      { systemCode: 'ssfi00' },
    ])).toEqual([
      { href: '/committee/house/hsju00', label: 'Judiciary', sub: `House · referred ${day('2024-01-02')} · Referred to · ${day('2024-01-02')}` },
      { href: null, label: 'SSFI00', sub: '' },
    ]);
    expect(committeeItems()).toEqual([]);
    expect(legItems([{ congress: 118, type: 'HR', number: 1, title: 'x'.repeat(100) }, { url: 'https://api.congress.gov/v3/bill/118/s/2' }])).toEqual([
      { href: '/bill/118/hr/1', label: 'H.R. 1', sub: `${'x'.repeat(89)}… · 118th Congress` },
      { href: '/bill/118/s/2', label: ' ', sub: '' },
    ]);
    expect(legItems()).toEqual([]);
    expect(treatyItems([{ url: 'https://api.congress.gov/v3/treaty/117/1', congress: 117, number: 1, part: 'A' }])).toEqual([{ href: '/treaty/117/1', label: 'Treaty Doc. 117-1A' }]);
    expect(treatyItems()).toEqual([]);
  });

  it('flattens text formats', () => {
    expect(textFormats([{ formats: [{ type: 'PDF', url: 'a' }, { type: 'HTML', url: 'b' }] }, { type: 'TXT', url: 'c' }])).toEqual([
      { type: 'PDF', url: 'a' }, { type: 'HTML', url: 'b' }, { type: 'TXT', url: 'c' },
    ]);
    expect(textFormats()).toEqual([]);
  });
});

describe('actions', () => {
  const actions = [
    { actionDate: '2024-03-01', text: 'Confirmed' },
    { actionDate: '2024-01-01', text: 'Received' },
    { actionDate: '2024-01-01', text: 'Received' },
    { text: 'Undated confirmed' },
    { actionDate: '2024-02-01' },
  ];
  it('dedupes actions', () => {
    expect(uniqActions(actions)).toHaveLength(4);
    expect(uniqActions(null)).toEqual([]);
  });
  it('finds the earliest date whose text passes', () => {
    expect(firstDate(actions, (t) => /confirmed/i.test(t))).toBe('2024-03-01');
    expect(firstDate(actions, () => true)).toBe('2024-01-01');
    expect(firstDate(actions, () => false)).toBeUndefined();
  });
  it('makes request options and refetches what was started', () => {
    expect(opts()).toEqual({ subscribe: false, forceRefetch: false });
    expect(opts(2)).toEqual({ subscribe: false, forceRefetch: true });
    const a = { refetch: vi.fn() };
    const b = { isUninitialized: true, refetch: vi.fn() };
    refetchAll(a, b);
    expect(a.refetch).toHaveBeenCalledOnce();
    expect(b.refetch).not.toHaveBeenCalled();
  });
});

describe('Congressional Record sections', () => {
  it('keys sections by name', () => {
    expect(['Senate Section', 'House', 'Extensions of Remarks', 'Daily Digest', 'Other', undefined].map(recordSectionKey)).toEqual(['senate', 'house', 'ext', 'digest', null, null]);
    expect(RECORD_SHORT.ext).toBe('Extensions');
    expect([isPdf({ type: 'PDF' }), isPdf({ type: 'Formatted Text' }), isPdf({})]).toEqual([true, false, false]);
    expect([pageRange('S1', 'S9'), pageRange('S1', 'S1'), pageRange('S1'), pageRange()]).toEqual(['S1–S9', 'S1', 'S1', '']);
  });

  it('merges parts into one card per section', () => {
    const cards = recordSectionCards([
      { name: 'Senate Section', startPage: 'S1', endPage: 'S10', text: [{ type: 'PDF', url: 'https://x/s1.pdf' }, { type: 'Formatted Text', url: 'https://x/s1.htm' }] },
      { name: 'Senate Section', startPage: 'S11', endPage: 'S20', text: [{ type: 'PDF', url: 'https://x/s2.pdf' }, { type: 'PDF', url: 'https://x/s1.pdf' }, { type: 'PDF', url: 'javascript:x' }] },
      { name: 'House Section', startPage: 'H1', endPage: 'H5', text: null },
      { name: 'Appendix', startPage: 'A1' },
      { startPage: 'Z1', endPage: 'Z1' },
    ]);
    expect(cards).toEqual([
      {
        key: 'senate', name: 'Senate', range: 'S1–S20', pages: 20, share: 1, color: 'var(--accent)',
        pdf: [{ url: 'https://x/s1.pdf', label: 'PDF 1' }, { url: 'https://x/s2.pdf', label: 'PDF 2' }],
        text: [{ url: 'https://x/s1.htm', label: 'Text' }],
      },
      { key: 'house', name: 'House', range: 'H1–H5', pages: 5, share: 0.25, color: 'var(--c-house)', pdf: [], text: [] },
      { key: null, name: 'Appendix', range: 'A1', pages: 0, share: 0, color: 'var(--c-other)', pdf: [], text: [] },
      { key: null, name: 'Section', range: 'Z1', pages: 1, share: 0.05, color: 'var(--c-other)', pdf: [], text: [] },
    ]);
    expect(recordSectionCards([{ name: 'Daily Digest', text: [{ type: 'PDF', url: 'https://x/d.pdf' }] }])[0]).toMatchObject({ pages: 0, share: 0, pdf: [{ label: 'PDF' }] });
  });
});
