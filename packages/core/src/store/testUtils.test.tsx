// Smoke test for the shared test infrastructure (@congress/test-utils): the jsdom preset, stubFetch
// (a fetchBaseQuery Request, response headers), renderHookWithStore, the Navigator and the fixtures.
import { afterEach, describe, expect, test } from '@jest/globals';
import { waitFor } from '@testing-library/react';
import { useGetBillQuery } from '@congress/api/generated';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { billEnvelope } from '@congress/test-utils/fixtures/bills';
import { useNavigator } from '../nav';
import { useAppSelector } from './index';

let stub: FetchStub;
afterEach(() => stub.restore());

describe('test utils', () => {
  test('runs in UTC with the jsdom stubs', () => {
    stub = stubFetch();
    expect(new Date(2025, 0, 1).getTimezoneOffset()).toBe(0);
    expect(document.body.clientWidth).toBe(600);
    expect(window.matchMedia('(min-width: 1px)').matches).toBe(false);
  });

  test('stubFetch answers a generated hook and the store reads X-Fetched-At', async () => {
    stub = stubFetch({
      '/api/cg/bill/119/hr/1': { body: billEnvelope(), headers: { 'X-Fetched-At': '1700000000000', 'X-Cache-TTL': '1800' } },
    });
    const { result, store } = renderHookWithStore(() => useGetBillQuery({ congress: 119, billType: 'hr', billNumber: 1 }));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.bill?.title).toBe('One Big Beautiful Bill Act');
    expect(stub.calls[0]).toMatchObject({ path: '/api/cg/bill/119/hr/1', method: 'GET' });
    expect(store.getState().config.lastFetchedAt).toBe(1700000000000);
    expect(stub.unmatched).toEqual([]);
  });

  test('renderHookWithStore provides the store config and a jest.fn navigator', () => {
    stub = stubFetch();
    const { result, navigator } = renderHookWithStore(() => ({ nav: useNavigator(), demo: useAppSelector((s) => s.config.demoKey) }), { config: { demoKey: true } });
    expect(result.current.demo).toBe(true);
    result.current.nav.push('/x');
    expect(navigator.push).toHaveBeenCalledWith('/x');
  });
});
