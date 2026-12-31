import { afterEach, describe, expect, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { houseVoteMembers, houseVoteMembersEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { rollCall, voteMember } from '@congress/test-utils/fixtures/senate';
import type { VoteRef } from '../votes';
import { PAGE_SIZE } from '../format';
import { neitherSentence, useAll, useCitedRollCall, useSubList } from './details';
import { useRowDetails, type RowConfig } from './rows';

let stub: FetchStub;
afterEach(() => stub?.restore());

describe('useAll', () => {
  test('walks every page; disabled loads nothing', async () => {
    const fetchPage = async (_d: unknown, offset: number) => ({ rows: [offset], pagination: { next: offset === 0 ? 'x' : undefined } });
    const { result } = renderHookWithStore(() => useAll(fetchPage, (r) => r.rows, ['a']));
    await waitFor(() => expect(result.current.data).toEqual([0, 250]));
    const off = renderHookWithStore(() => useAll(fetchPage, (r) => r.rows, ['b'], false));
    expect(off.result.current.loading).toBe(false);
    const capped = renderHookWithStore(() => useAll(async () => ({ rows: [1], pagination: { next: 'x' } }), (r) => r.rows, ['c'], true, 2));
    await waitFor(() => expect(capped.result.current.data).toEqual([1, 1]));
  });
});

type Item = { id: number };
const cfg: RowConfig<Item, string> = { keyOf: (i) => String(i.id), row: (i, d) => ({ num: String(i.id), title: d }), enrich: (i) => async () => `detail ${i.id}` };

describe('useRowDetails', () => {
  test('loads details through the enrich dispatcher; none without enrich or in demo mode', async () => {
    stub = stubFetch();
    const items = [{ id: 1 }, { id: 2 }];
    const { result } = renderHookWithStore(() => useRowDetails(items, cfg));
    await waitFor(() => expect(result.current.size).toBe(2));
    expect(result.current.get('1')).toBe('detail 1');
    const demo = renderHookWithStore(() => useRowDetails(items, cfg), { config: { demoKey: true } });
    expect(demo.result.current.size).toBe(0);
    const plain = renderHookWithStore(() => useRowDetails(items, { row: () => ({}) }));
    expect(plain.result.current.size).toBe(0);
    const skipNull = renderHookWithStore(() => useRowDetails(items, { ...cfg, enrich: (i) => (i.id === 1 ? null : async () => 'x') }));
    await waitFor(() => expect(skipNull.result.current.size).toBe(1));
    expect(skipNull.result.current.has('1')).toBe(false);
  });
});

describe('useSubList', () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i }));

  test('newest-first lists fetch one page at the offset', async () => {
    const calls: [number, number][] = [];
    const fetchPage = async (_d: unknown, offset: number, limit: number) => {
      calls.push([offset, limit]);
      return { items: rows(2), total: 120 };
    };
    stub = stubFetch();
    const { result } = renderHookWithStore(() => useSubList({ fetchPage, cfg, offset: 50, deps: ['x'] }));
    expect(result.current.q.loading).toBe(true);
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    expect(calls).toEqual([[50, PAGE_SIZE]]);
    expect(result.current.total).toBe(120);
    expect(result.current.paged).toBe(true);
    expect(result.current.pagerLabels).toBeUndefined();
    expect(result.current.pageSize).toBe(PAGE_SIZE);
    await waitFor(() => expect(result.current.details.size).toBe(2));
  });

  test('oldest-first lists ask for the total, then page back from the end, reversed', async () => {
    const calls: [number, number][] = [];
    const fetchPage = async (_d: unknown, offset: number, limit: number) => {
      calls.push([offset, limit]);
      return { items: limit === 1 ? rows(1) : rows(limit).map((r, i) => ({ id: offset + i })), total: 70 };
    };
    stub = stubFetch();
    const { result } = renderHookWithStore(() => useSubList({ fetchPage, cfg, oldestFirst: true, offset: 0, deps: [] }));
    await waitFor(() => expect(result.current.items).toHaveLength(PAGE_SIZE));
    expect(calls).toEqual([[0, 1], [70 - PAGE_SIZE, PAGE_SIZE]]);
    expect(result.current.items[0]).toEqual({ id: 70 - PAGE_SIZE + PAGE_SIZE - 1 });
    expect(result.current.pagerLabels).toEqual(['Newer', 'Older']);
    // the next page back holds what's left
    calls.length = 0;
    const second = renderHookWithStore(() => useSubList({ fetchPage, cfg, oldestFirst: true, offset: PAGE_SIZE, deps: [] }));
    await waitFor(() => expect(second.result.current.items).toHaveLength(70 - PAGE_SIZE));
    expect(calls[1]).toEqual([0, 70 - PAGE_SIZE]);
  });

  test('oldest-first past the end is empty', async () => {
    const fetchPage = async () => ({ items: rows(1), total: 5 });
    stub = stubFetch();
    const { result } = renderHookWithStore(() => useSubList({ fetchPage, cfg, oldestFirst: true, offset: 10, deps: [] }));
    await waitFor(() => expect(result.current.q.loading).toBe(false));
    expect(result.current.items).toEqual([]);
    expect(result.current.total).toBe(5);
    expect(result.current.paged).toBe(false);
  });

  test('before the data arrives there are no items and a zero total', () => {
    stub = stubFetch();
    const { result } = renderHookWithStore(() => useSubList({ fetchPage: () => new Promise(() => {}), cfg, offset: 0, deps: [] }));
    expect(result.current.items).toEqual([]);
    expect(result.current.total).toBe(0);
  });
});

const sen: VoteRef = { chamber: 'Senate', congress: 119, session: 1, roll: 372, label: 'x', date: '2025-07-15' };
const house: VoteRef = { chamber: 'House', congress: 119, session: 1, roll: 190, label: 'x' };

test('neitherSentence', () => {
  expect(neitherSentence(0, 0)).toBe('');
  expect(neitherSentence(0, 1204)).toBe('1,204 did not vote.');
  expect(neitherSentence(2, 0)).toBe('2 voted present.');
});

describe('useCitedRollCall', () => {
  test('Senate: tally, party bar and links', async () => {
    stub = stubFetch({
      '/api/vote/senate/119/1/372': {
        body: rollCall({
          members: [
            voteMember({ party: 'D', vote: 'Yes' }),
            voteMember({ party: 'R', vote: 'Yes' }),
            voteMember({ party: 'R', vote: 'No' }),
            voteMember({ party: 'I', vote: 'Present' }),
            voteMember({ party: 'D', vote: 'Not Voting' }),
          ],
        }),
      },
    });
    const { result } = renderHookWithStore(() => useCitedRollCall(sen));
    expect(result.current.bar).toBeNull();
    expect(result.current.total).toBe(1);
    await waitFor(() => expect(result.current.bar).not.toBeNull());
    const v = result.current;
    expect(v.skip).toBe(false);
    expect(v.title).toBe('Senate record vote 372 · Jul 15, 2025');
    expect(v.href).toBe('/vote/senate/119/1/372');
    expect(v.total).toBe(5);
    expect(v.bar?.map((s) => s.k)).toEqual(['yR', 'yD', 'other', 'nR']);
    expect(v.bar?.find((s) => s.k === 'other')?.label).toBe('2 present or not voting');
    expect(v.failure).toBe('The roll call could not be loaded.');
    expect(v.parties.map((p) => p.party)).toEqual(['D', 'I', 'R']);
    expect(v.neither).toBe('1 voted present and 1 did not vote.');
    act(() => v.retry!());
    await waitFor(() => expect(stub.callsTo('/api/vote/senate/119/1/372')).toHaveLength(2));
  });

  test('House: loads the member votes unless in demo mode; old Congresses explain the gap', async () => {
    stub = stubFetch({ '/api/cg/house-vote/119/1/190/members': { body: houseVoteMembersEnvelope(houseVoteMembers()) } });
    const { result } = renderHookWithStore(() => useCitedRollCall(house));
    await waitFor(() => expect(result.current.tally).not.toBeNull());
    expect(result.current.title).toBe('House roll call 190');
    expect(result.current.bar?.length).toBeGreaterThan(0);
    const demo = renderHookWithStore(() => useCitedRollCall({ ...house, congress: 110 }), { config: { demoKey: true } });
    expect(demo.result.current.skip).toBe(true);
    expect(demo.result.current.failure).toContain('115th Congress');
    expect(demo.result.current.retry).toBeUndefined();
    expect(demo.result.current.parties).toEqual([]);
    expect(demo.result.current.neither).toBe('');
    expect(stub.callsTo(/110/)).toHaveLength(0);
    const senDemo = renderHookWithStore(() => useCitedRollCall(sen), { config: { demoKey: true } });
    expect(senDemo.result.current.skip).toBe(false);
    await act(async () => {});
  });
});
