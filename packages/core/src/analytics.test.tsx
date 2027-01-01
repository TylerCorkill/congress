import { describe, expect, jest, test } from '@jest/globals';
import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { TrackProvider, useTrack, useTrackText, type Track } from './analytics';
import { COLLECTIONS } from './browse/collections';
import { COLLECTION_KEYS } from './browse/keys';

describe('useTrack', () => {
  test('without a provider it does nothing, and is the same function on each render', () => {
    const { result, rerender } = renderHook(() => useTrack());
    const first = result.current;
    expect(first('copy-link')).toBeUndefined();
    rerender();
    expect(result.current).toBe(first);
  });

  test('with a provider it returns the tracker it was given', () => {
    const track = jest.fn<Track>();
    const wrapper = ({ children }: { children?: ReactNode }) => createElement(TrackProvider, { track }, children);
    const { result } = renderHook(() => useTrack(), { wrapper });
    expect(result.current).toBe(track);
  });
});

describe('useTrackText', () => {
  test('once a list: not for an empty box, nor for more typing; again for another list', () => {
    const track = jest.fn<Track>();
    const wrapper = ({ children }: { children?: ReactNode }) => createElement(TrackProvider, { track }, children);
    const { result, rerender } = renderHook(({ list }: { list: 'hearings' | 'prints' }) => useTrackText(list), { wrapper, initialProps: { list: 'hearings' } });
    result.current('');
    expect(track).not.toHaveBeenCalled();
    result.current('secret');
    result.current('secrets');
    rerender({ list: 'prints' });
    result.current('secret');
    expect(track.mock.calls).toEqual([['filter', { list: 'hearings', name: 'text' }], ['filter', { list: 'prints', name: 'text' }]]);
  });
});

// Never called: `tsc --noEmit` checks it (every @ts-expect-error must be an error).
export function typeChecks(track: Track, text: string) {
  for (const kind of ['bill', 'amendment', 'nomination', 'treaty', 'vote', 'link', 'external', 'state', 'member', 'unknown'] as const) track('search', { kind, result: 'opened' });
  for (const result of ['opened', 'listed', 'none', 'error'] as const) track('search', { kind: 'bill', result });
  for (const list of ['bills', 'members', 'votes', 'fingerprint', 'search', ...COLLECTION_KEYS] as const) track('filter', { list, name: 'congress' });
  for (const name of ['congress', 'chamber', 'type', 'sort', 'dates', 'state', 'party', 'status', 'session', 'result', 'year', 'page-size', 'text'] as const) {
    track('filter', { list: 'bills', name });
  }
  for (const key of COLLECTION_KEYS) {
    const sub = COLLECTIONS[key]?.sub;
    if (sub) track('filter', { list: key, name: sub.param });
  }
  for (const tab of ['actions', 'cosponsors', 'votes', 'amendments', 'summaries', 'text', 'related'] as const) track('tab', { page: 'bill', tab });
  for (const tab of ['sponsored', 'cosponsored'] as const) track('tab', { page: 'member', tab });
  for (const tab of ['bills', 'reports', 'nominations', 'communications'] as const) track('tab', { page: 'committee', tab });
  for (const chart of [
    'bill-progress', 'bill-support', 'bill-votes', 'vote-seats', 'party-map', 'vote-margins', 'nomination-stages', 'nomination-votes', 'meeting-calendar',
    'record-pages', 'policy-areas', 'bills-by-month', 'bills-by-congress',
  ] as const) {
    track('chart', { chart, action: 'open' });
    track('chart', { chart, action: 'table' });
  }
  track('copy-link');
  track('outbound', { host: text });
  track('rate-limit');
  for (const endpoint of ['getBill', 'getSenateVote', 'getSenateVoteList', 'fingerprint', 'bill-titles'] as const) track('load-error', { endpoint, status: 500 });
  track('load-error', { endpoint: 'getBill', status: 'network' });

  // @ts-expect-error unknown event
  track('login');
  // @ts-expect-error unknown value
  track('search', { kind: 'bill', result: 'maybe' });
  // @ts-expect-error unknown endpoint
  track('load-error', { endpoint: 'getNothing', status: 500 });
  // @ts-expect-error a plain string as a value
  track('filter', { list: text, name: 'state' });
  // @ts-expect-error a plain string as a status
  track('load-error', { endpoint: 'getBill', status: text });
  // @ts-expect-error missing property
  track('filter', { list: 'members' });
  // @ts-expect-error missing values
  track('search');
  // @ts-expect-error extra property
  track('filter', { list: 'members', name: 'state', value: 'OR' });
  // @ts-expect-error another page's tab
  track('tab', { page: 'bill', tab: 'sponsored' });
  // @ts-expect-error values on copy-link
  track('copy-link', { host: 'example.com' });
  // @ts-expect-error values on rate-limit
  track('rate-limit', {});
}
