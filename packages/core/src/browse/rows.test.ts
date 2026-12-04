import { describe, expect, it } from 'vitest';
import { day } from '../format';
import { congressFixture } from '../testing/fixtures';
import { pageNum, recordPages } from './record';
import {
  amendmentOutcome, cmteNames, keyFor, latestLine, lines, listRows, meetingStatusTag, meetingStatusTone, nominationId, nominationStatus, rowText, treatyHref,
  voteResultTone, type RowConfig,
} from './rows';

describe('rows', () => {
  type It = { id: string; t: string };
  const items: It[] = [{ id: 'a', t: 'Alpha' }, { id: 'b', t: 'Beta' }];
  const cfg: RowConfig<It, { more: string }> = {
    keyOf: (it) => it.id,
    enrich: (it) => (it.id === 'b' ? async () => ({ more: 'x' }) : null),
    row: (it, d) => ({ num: it.id.toUpperCase(), title: d ? `${it.t} ${d.more}` : null, fallback: it.t, meta: [['m']], search: ['needle'] }),
  };

  it('keys rows by keyOf or index', () => {
    expect(keyFor(cfg, items[0], 0)).toBe('a');
    expect(keyFor({ row: cfg.row }, items[0], 3)).toBe('3');
  });

  it('marks rows whose detail is loading, and filters', () => {
    expect(listRows(items, cfg, new Map(), false).map((r) => [r.k, r.pending])).toEqual([['a', false], ['b', true]]);
    expect(listRows(items, cfg, new Map(), true).map((r) => r.pending)).toEqual([false, false]);
    expect(listRows(items, cfg, new Map([['b', { more: 'x' }]]), false)[1]).toEqual({ k: 'b', pending: false, r: expect.objectContaining({ title: 'Beta x' }) });
    expect(listRows(items, cfg, new Map(), false, ' BETA ').map((r) => r.k)).toEqual(['b']);
    expect(listRows(items, cfg, new Map(), false, 'needle')).toHaveLength(2);
    expect(listRows(items, cfg, new Map(), false, 'zzz')).toEqual([]);
  });

  it('matches a row by its number, title, plain meta and search text', () => {
    expect(rowText({ num: 'H.R. 1', title: 'Title', meta: 'Meta', search: ['Extra', null, undefined] })).toBe('h.r. 1 title meta extra  ');
    expect(rowText({ fallback: 'Fallback', meta: [['x']] })).toBe(' fallback ');
  });

  it('writes meta lines', () => {
    expect(latestLine({ actionDate: '2024-01-02', text: 'Referred' })).toEqual([{ bold: day('2024-01-02') }, ' · Referred']);
    expect(latestLine({ actionDate: '2024-01-02' })).toEqual([]);
    expect(latestLine(null)).toEqual([]);
    expect(lines('a', ['b', { bold: 'c' }], [], '', null, undefined, false)).toEqual([['a'], ['b', { bold: 'c' }]]);
  });

  it.each([
    ['Confirmed by the Senate by Voice Vote.', ['Confirmed', 'law']],
    ['Received message of withdrawal of nomination', ['Withdrawn', 'bad']],
    ['Nomination returned to the President under the provisions of Senate Rule XXXI', ['Returned', 'bad']],
    ['Cloture motion rejected', ['Rejected', 'bad']],
    ['Reported by Mr. Durbin', ['On calendar', 'passed']],
    ['Placed on Senate Executive Calendar', ['On calendar', 'passed']],
    ['Committee discharged', ['On calendar', 'passed']],
    ['Received in the Senate and referred to the Committee', ['In committee', 'neutral']],
  ])('nominationStatus(%j)', (text, out) => {
    expect(nominationStatus({ latestAction: { text } })).toEqual(out);
  });

  it('reads nomination IDs', () => {
    expect(nominationStatus({})).toEqual(['In committee', 'neutral']);
    expect(nominationId({ url: 'https://api.congress.gov/v3/nomination/118/1272-5?format=json' })).toBe('1272-5');
    expect(nominationId({ number: 1272, partNumber: '05' })).toBe('1272-5');
    expect(nominationId({ number: 12, partNumber: '00' })).toBe('12');
    expect(nominationId({ number: 12 })).toBe('12');
  });

  it('tones statuses', () => {
    expect(['Canceled', 'Postponed', 'Rescheduled', 'Scheduled', undefined].map(meetingStatusTone)).toEqual(['bad', 'bad', 'president', 'neutral', 'neutral']);
    expect(meetingStatusTag()).toEqual({ label: '', tone: 'neutral' });
    expect(meetingStatusTag('Canceled')).toEqual({ label: 'Canceled', tone: 'bad' });
    expect(['Passed', 'Agreed to', 'Failed', 'Quorum', undefined].map(voteResultTone)).toEqual(['law', 'law', 'bad', 'neutral', 'neutral']);
    expect(amendmentOutcome('Amendment SA 1 not agreed to.')).toEqual(['Rejected', 'bad']);
    expect(amendmentOutcome('Amendment withdrawn.')).toEqual(['Rejected', 'bad']);
    expect(amendmentOutcome('On agreeing to the amendment Agreed to')).toEqual(['Adopted', 'law']);
    expect(amendmentOutcome('Submitted')).toBeNull();
    expect(amendmentOutcome()).toBeNull();
  });

  it('names committees and links treaties', () => {
    expect(cmteNames([{ name: 'A' }, {}, { name: 'B' }])).toBe('A, B');
    expect(cmteNames()).toBe('');
    expect(treatyHref(118, 2)).toBe('/treaty/118/2');
    expect(treatyHref(118, 2, 'A')).toBe('/treaty/118/2/A');
    expect(treatyHref(118, 2, null)).toBe('/treaty/118/2');
  });
});

describe('recordPages', () => {
  it('reads page numbers', () => {
    expect(pageNum('S1234')).toBe(1234);
    expect(pageNum('H12')).toBe(12);
    expect(pageNum(undefined)).toBe(0);
    expect(pageNum('x')).toBe(0);
  });

  it('counts pages by part', () => {
    type Issue = Parameters<typeof recordPages>[0];
    expect(
      recordPages({
        fullIssue: {
          sections: [
            { name: 'Senate Section', startPage: 'S100', endPage: 'S120' },
            { name: 'House Section', startPage: 'H50', endPage: 'H50' },
            { name: 'Extensions of Remarks Section', startPage: 'E1', endPage: 'E9' },
            { name: 'Daily Digest', startPage: 'D10', endPage: 'D5' },
            { name: 'Other', startPage: 'X1', endPage: 'X2' },
            { name: 'Senate', startPage: 'S1' },
            {},
          ],
        },
      } as Issue),
    ).toEqual({ senate: 21, house: 1, ext: 9, digest: 1 });
    expect(recordPages({} as Issue)).toEqual({ senate: 0, house: 0, ext: 0, digest: 0 });
    expect(recordPages(undefined as unknown as Issue)).toEqual({ senate: 0, house: 0, ext: 0, digest: 0 });
  });

  it('counts a recorded issue', () => {
    const { issue } = congressFixture<{ issue: Parameters<typeof recordPages>[0] }>('daily-congressional-record/170/100');
    const p = recordPages(issue);
    expect(p.senate + p.house + p.ext + p.digest).toBeGreaterThan(0);
  });
});
