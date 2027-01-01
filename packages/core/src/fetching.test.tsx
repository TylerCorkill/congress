import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useAsync, useKeyedPool, useNow, usePooledDetails, useRefresh, useThrottled } from './fetching';

afterEach(() => {
  jest.useRealTimers();
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}

describe('useAsync', () => {
  test('loads, then reports data', async () => {
    const { result } = renderHook(() => useAsync(async () => 5, []));
    expect(result.current).toEqual({ data: undefined, error: undefined, loading: true, refreshing: false, retry: expect.any(Function) });
    await waitFor(() => expect(result.current).toEqual({ data: 5, error: undefined, loading: false, refreshing: false, retry: expect.any(Function) }));
  });

  test('errors become Error objects', async () => {
    const { result } = renderHook(() => useAsync(() => Promise.reject({ status: 500, data: { error: 'boom' } }), []));
    await waitFor(() => expect(result.current.error?.message).toBe('boom'));
    expect(result.current.loading).toBe(false);
  });

  test('disabled: no load, not loading', () => {
    const load = jest.fn(async () => 1);
    const { result } = renderHook(() => useAsync(load, [], false));
    expect(result.current).toEqual({ data: undefined, error: undefined, loading: false, refreshing: false, retry: expect.any(Function) });
    expect(load).not.toHaveBeenCalled();
  });

  test('new deps are loading again, and a stale result is aborted and discarded', async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const signals: AbortSignal[] = [];
    const { result, rerender } = renderHook(
      ({ id }) =>
        useAsync((signal) => {
          signals.push(signal);
          return id === 1 ? first.promise : second.promise;
        }, [id]),
      { initialProps: { id: 1 } },
    );
    rerender({ id: 2 });
    expect(signals[0]?.aborted).toBe(true);
    expect(result.current.loading).toBe(true);
    await act(async () => first.resolve('late'));
    expect(result.current.data).toBeUndefined();
    await act(async () => second.resolve('fresh'));
    expect(result.current).toMatchObject({ data: 'fresh', loading: false });
  });

  test('a refresh keeps the data until the new result, and after one that fails; other deps start empty', async () => {
    const runs: ReturnType<typeof deferred<string>>[] = [];
    const kept: (string | undefined)[] = [];
    const { result, rerender } = renderHook(
      ({ id, n }) =>
        useAsync((_, last: string | undefined) => {
          kept.push(last);
          runs.push(deferred<string>());
          return runs.at(-1)!.promise;
        }, [id], true, n),
      { initialProps: { id: 1, n: 0 } },
    );
    await act(async () => runs[0]!.resolve('one'));
    rerender({ id: 1, n: 1 });
    expect(result.current).toMatchObject({ data: 'one', loading: false, refreshing: true });
    await act(async () => runs[1]!.resolve('one again'));
    expect(result.current).toMatchObject({ data: 'one again', refreshing: false });
    rerender({ id: 1, n: 2 });
    await act(async () => runs[2]!.reject(new Error('offline')));
    expect(result.current).toMatchObject({ data: 'one again', loading: false, refreshing: false });
    expect(result.current.error?.message).toBe('offline');
    // trying again keeps the data and says why it is there until the answer
    await act(async () => result.current.retry!());
    expect(result.current).toMatchObject({ data: 'one again', loading: false, refreshing: true });
    expect(result.current.error?.message).toBe('offline');
    await act(async () => runs[3]!.resolve('back'));
    expect(result.current).toMatchObject({ data: 'back', error: undefined, refreshing: false });
    // another subject, with a refresh at the same time or not, keeps nothing
    rerender({ id: 2, n: 3 });
    expect(result.current).toMatchObject({ data: undefined, loading: true, refreshing: false });
    expect(kept).toEqual([undefined, 'one', 'one again', 'one again', undefined]);
  });

  test('with nothing loaded, trying again is a plain load', async () => {
    const runs: ReturnType<typeof deferred<string>>[] = [];
    const { result } = renderHook(() =>
      useAsync(() => {
        runs.push(deferred<string>());
        return runs.at(-1)!.promise;
      }, []),
    );
    await act(async () => runs[0]!.reject(new Error('offline')));
    await act(async () => result.current.retry!());
    expect(result.current).toMatchObject({ data: undefined, error: undefined, loading: true });
    await act(async () => runs[1]!.resolve('here'));
    expect(result.current).toMatchObject({ data: 'here', loading: false });
  });

  test('a late rejection after abort is ignored', async () => {
    const first = deferred<string>();
    const { result, unmount } = renderHook(() => useAsync(() => first.promise, []));
    unmount();
    await act(async () => first.reject(new Error('late')));
    expect(result.current.error).toBeUndefined();
  });

  test('uses the latest load function without re-running', async () => {
    const a = jest.fn(async () => 'a');
    const b = jest.fn(async () => 'b');
    const { rerender, result } = renderHook(({ f }) => useAsync(f, ['same']), { initialProps: { f: a } });
    await waitFor(() => expect(result.current.data).toBe('a'));
    rerender({ f: b });
    expect(b).not.toHaveBeenCalled();
  });
});

describe('useNow / useRefresh', () => {
  test('useNow is fixed at mount', () => {
    jest.useFakeTimers({ now: 1234 });
    const { result, rerender } = renderHook(() => useNow());
    jest.setSystemTime(9999);
    rerender();
    expect(result.current).toBe(1234);
  });

  test('useRefresh counts up', () => {
    const { result } = renderHook(() => useRefresh());
    expect(result.current[0]).toBe(0);
    act(() => result.current[1]());
    expect(result.current[0]).toBe(1);
  });
});

describe('useThrottled', () => {
  test('updates at most once per interval', () => {
    jest.useFakeTimers({ now: 10_000 });
    const { result, rerender } = renderHook(({ v }) => useThrottled(v, 300), { initialProps: { v: 1 } });
    expect(result.current).toBe(1);
    act(() => jest.advanceTimersByTime(0));
    rerender({ v: 2 });
    act(() => jest.advanceTimersByTime(100));
    expect(result.current).toBe(1);
    act(() => jest.advanceTimersByTime(250));
    expect(result.current).toBe(2);
  });
});

describe('usePooledDetails', () => {
  test('loads each keyed item, null on failure, skips null keys', async () => {
    const load = jest.fn(async (n: number) => {
      if (n === 2) throw new Error('x');
      return n * 10;
    });
    const { result } = renderHook(() => usePooledDetails([1, 2, 3], (n) => (n === 3 ? null : String(n)), load));
    await waitFor(() => expect(result.current.size).toBe(2));
    expect(result.current.get('1')).toBe(10);
    expect(result.current.get('2')).toBeNull();
    expect(load).toHaveBeenCalledTimes(2);
  });

  test('disabled does nothing; results after abort are dropped', async () => {
    const load = jest.fn(async () => 1);
    const off = renderHook(() => usePooledDetails([1], String, load, false));
    expect(off.result.current.size).toBe(0);
    const d = deferred<number>();
    const on = renderHook(() => usePooledDetails([1], String, () => d.promise));
    on.unmount();
    await act(async () => d.resolve(1));
    expect(on.result.current.size).toBe(0);
  });
});

describe('useKeyedPool', () => {
  test('grows the map, never refetches a started key', async () => {
    const load = jest.fn(async (k: string) => {
      if (k === 'bad') throw new Error('x');
      return k.toUpperCase();
    });
    const { result, rerender } = renderHook(({ keys }) => useKeyedPool(keys, load, true), { initialProps: { keys: ['a', 'bad'] } });
    await waitFor(() => expect(result.current.size).toBe(2));
    expect(result.current.get('bad')).toBeNull();
    rerender({ keys: ['a', 'bad', 'c'] });
    await waitFor(() => expect(result.current.get('c')).toBe('C'));
    expect(load).toHaveBeenCalledTimes(3);
    rerender({ keys: [] });
  });

  test('disabled loads nothing', () => {
    const load = jest.fn(async () => 1);
    renderHook(() => useKeyedPool(['a'], load, false));
    expect(load).not.toHaveBeenCalled();
  });
});
