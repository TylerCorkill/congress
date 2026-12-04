import { describe, expect, jest, test } from '@jest/globals';
import { allPages, pool, toError } from './fetching';

describe('allPages', () => {
  const pageOf = (n: number, next: boolean) => ({ items: [n], pagination: next ? { next: 'x' } : {} });
  test('walks pages 250 at a time until there is no next', async () => {
    const page = jest.fn(async (offset: number) => pageOf(offset / 250, offset < 500));
    const out = await allPages(page, (r) => r.items);
    expect(out).toEqual([0, 1, 2]);
    expect(page.mock.calls).toEqual([[0, 250], [250, 250], [500, 250]]);
  });
  test('stops at maxPages', async () => {
    const page = jest.fn(async () => pageOf(1, true));
    expect(await allPages(page, (r) => r.items, { maxPages: 2 })).toEqual([1, 1]);
    expect(page).toHaveBeenCalledTimes(2);
  });
  test('defaults to 8 pages', async () => {
    const page = jest.fn(async () => pageOf(1, true));
    await allPages(page, (r) => r.items);
    expect(page).toHaveBeenCalledTimes(8);
  });
  test('an empty or missing pick and a missing pagination end the walk', async () => {
    expect(await allPages(async () => ({}), () => undefined)).toEqual([]);
    expect(await allPages(async () => ({ pagination: undefined }), () => null)).toEqual([]);
  });
  test('an aborted signal stops before the next page', async () => {
    const ctrl = new AbortController();
    const page = jest.fn(async () => {
      ctrl.abort();
      return pageOf(1, true);
    });
    expect(await allPages(page, (r) => r.items, { signal: ctrl.signal })).toEqual([1]);
    expect(page).toHaveBeenCalledTimes(1);
    const none = jest.fn(async () => pageOf(1, false));
    expect(await allPages(none, (r) => r.items, { signal: AbortSignal.abort() })).toEqual([]);
    expect(none).not.toHaveBeenCalled();
  });
  test('a failed page rejects', async () => {
    await expect(allPages(async () => { throw new Error('boom'); }, () => [])).rejects.toThrow('boom');
  });
});

describe('pool', () => {
  test('runs every item with at most n at a time', async () => {
    let running = 0;
    let peak = 0;
    const seen: number[] = [];
    await pool([1, 2, 3, 4, 5, 6, 7], 3, async (x) => {
      running++;
      peak = Math.max(peak, running);
      await Promise.resolve();
      await Promise.resolve();
      seen.push(x);
      running--;
    });
    expect(seen.sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(peak).toBe(3);
  });
  test('a throwing item does not stop the others', async () => {
    const seen: number[] = [];
    await pool([1, 2, 3], 1, async (x) => {
      if (x === 2) throw new Error('bad');
      seen.push(x);
    });
    expect(seen).toEqual([1, 3]);
  });
  test('an empty list resolves', async () => {
    await expect(pool([], 2, async () => {})).resolves.toBeUndefined();
  });
  test('an aborted signal stops taking items', async () => {
    const ctrl = new AbortController();
    const seen: number[] = [];
    await pool([1, 2, 3], 1, async (x) => {
      seen.push(x);
      ctrl.abort();
    }, ctrl.signal);
    expect(seen).toEqual([1]);
  });
});

describe('toError', () => {
  test('keeps an Error', () => {
    const e = new Error('x');
    expect(toError(e)).toBe(e);
  });
  test.each([
    [{ status: 500, data: { error: 'upstream' } }, 'upstream'],
    [{ status: 'FETCH_ERROR', error: 'TypeError: failed' }, 'TypeError: failed'],
    [{ message: 'plain' }, 'plain'],
    [{ status: 404 }, 'Request failed (404)'],
    [{}, '[object Object]'],
    ['text', 'text'],
    [undefined, 'undefined'],
    [null, 'null'],
  ])('%j', (input, msg) => {
    const e = toError(input);
    expect(e).toBeInstanceOf(Error);
    expect(e.message).toBe(msg);
  });
});
