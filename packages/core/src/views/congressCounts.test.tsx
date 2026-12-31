import { afterEach, describe, expect, test } from '@jest/globals';
import { waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub, type StubRoutes } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { billsEnvelope } from '@congress/test-utils/fixtures/bills';
import { currentCongress } from '../format';
import { useCongressCounts } from './congressCounts';

let stub: FetchStub;
afterEach(() => stub?.restore());

const C = currentCongress();
const total = (count: number) => ({ body: billsEnvelope([], { pagination: { count } }) });
const routes = (over: StubRoutes = {}, c = C): StubRoutes => ({ [`/api/cg/bill/${c}`]: total(20654), [`/api/cg/law/${c}`]: total(162), ...over });
const failed = { status: 500, body: { error: 'x' } };

describe('useCongressCounts', () => {
  test('nothing until both totals are in, from two one-row requests', async () => {
    stub = stubFetch(routes());
    const release = stub.hold(`/api/cg/law/${C}`);
    const { result } = renderHookWithStore(() => useCongressCounts(C));
    await waitFor(() => expect(stub.calls).toHaveLength(2));
    expect(result.current).toBeNull();
    release();
    await waitFor(() =>
      expect(result.current).toEqual({
        title: 'This Congress so far',
        counts: [
          { label: 'Introduced', value: 20654 },
          { label: 'Became law', value: 162 },
        ],
      }),
    );
    expect(stub.calls.map((c) => c.query.get('limit'))).toEqual(['1', '1']);
  });

  test('a past Congress is named; no laws is a count', async () => {
    stub = stubFetch(routes({ '/api/cg/law/118': total(0) }, 118));
    stub.set({ '/api/cg/law/118': total(0) });
    const { result } = renderHookWithStore(() => useCongressCounts(118));
    await waitFor(() => expect(result.current?.title).toBe('The 118th Congress'));
    expect(result.current?.counts[1]).toEqual({ label: 'Became law', value: 0 });
  });

  test.each([
    ['laws', { [`/api/cg/law/${C}`]: failed }, ['Introduced']],
    ['bills', { [`/api/cg/bill/${C}`]: failed }, ['Became law']],
  ])('a failed %s total leaves its row out', async (_, over, labels) => {
    stub = stubFetch(routes(over));
    const { result } = renderHookWithStore(() => useCongressCounts(C));
    await waitFor(() => expect(result.current?.counts.map((c) => c.label)).toEqual(labels));
  });

  test.each([
    ['both fail', { [`/api/cg/bill/${C}`]: failed, [`/api/cg/law/${C}`]: failed }],
    ['no bills yet', { [`/api/cg/bill/${C}`]: total(0) }],
  ])('nothing when %s', async (_, over) => {
    stub = stubFetch(routes(over));
    const { result, store } = renderHookWithStore(() => useCongressCounts(C));
    await waitFor(() => expect(Object.values(store.getState().congressApi.queries).filter((q) => q?.status === 'pending' || !q)).toHaveLength(0));
    await waitFor(() => expect(stub.calls).toHaveLength(2));
    expect(result.current).toBeNull();
  });

  test('skipped: no requests', () => {
    stub = stubFetch(routes());
    const { result } = renderHookWithStore(() => useCongressCounts(C, { skip: true }));
    expect(result.current).toBeNull();
    expect(stub.calls).toHaveLength(0);
  });
});
