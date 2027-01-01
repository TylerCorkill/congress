import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { createTracker, createViewFilter, QUEUE_LIMIT, type Umami } from './analytics';

const fakeUmami = () => {
  const track = jest.fn<Umami['track']>();
  window.umami = { track };
  return track;
};
/** The payloads a queued event would send, given the script's own payload. */
const built = (track: ReturnType<typeof fakeUmami>, page: object = {}) =>
  track.mock.calls.map(([first]) => (typeof first === 'function' ? first(page) : first));
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  window.history.replaceState(null, '', '/search?q=secret#top');
});
afterEach(() => {
  delete window.umami;
});

describe('createTracker', () => {
  test('once loaded, an event goes straight to Umami', () => {
    const tracker = createTracker();
    const track = fakeUmami();
    tracker.ready();
    tracker.track('filter', { list: 'members', name: 'state' });
    tracker.track('copy-link');
    expect(track.mock.calls).toEqual([['filter', { list: 'members', name: 'state' }], ['copy-link']]);
  });

  test('earlier events are sent once, in order, with the address each came from', () => {
    const tracker = createTracker();
    tracker.track('search', { kind: 'bill', result: 'opened' });
    window.history.replaceState(null, '', '/bill/117/hr/3684?tab=text');
    tracker.track('copy-link');
    const track = fakeUmami();
    tracker.ready();
    tracker.ready();
    const origin = window.location.origin;
    expect(built(track, { website: 'id', url: '/later' })).toEqual([
      { website: 'id', name: 'search', data: { kind: 'bill', result: 'opened' }, url: `${origin}/search` },
      { website: 'id', name: 'copy-link', data: undefined, url: `${origin}/bill/117/hr/3684` },
    ]);
  });

  test('only the first events wait', () => {
    const tracker = createTracker();
    for (let i = 0; i <= QUEUE_LIMIT; i++) tracker.track('outbound', { host: `${i}.example` });
    const track = fakeUmami();
    tracker.ready();
    expect(QUEUE_LIMIT).toBe(20);
    expect(built(track)).toHaveLength(20);
    expect(built(track).at(-1)).toMatchObject({ data: { host: '19.example' } });
  });

  test('a script that fails drops what waited and what follows', () => {
    const tracker = createTracker();
    tracker.track('copy-link');
    tracker.failed();
    tracker.track('rate-limit');
    const track = fakeUmami();
    tracker.ready();
    expect(track).not.toHaveBeenCalled();
  });

  test('a loaded script without window.umami counts as failed', () => {
    const tracker = createTracker();
    tracker.track('copy-link');
    tracker.ready();
    const track = fakeUmami();
    tracker.track('rate-limit');
    tracker.ready();
    expect(track).not.toHaveBeenCalled();
  });

  test('window.umami going away later is harmless', () => {
    const tracker = createTracker();
    fakeUmami();
    tracker.ready();
    delete window.umami;
    expect(() => tracker.track('copy-link')).not.toThrow();
  });

  test('a throw or a rejection is swallowed, and the rest of the queue still goes', async () => {
    const logs = [jest.spyOn(console, 'error'), jest.spyOn(console, 'warn'), jest.spyOn(console, 'log')];
    const tracker = createTracker();
    tracker.track('copy-link');
    tracker.track('rate-limit');
    tracker.track('copy-link');
    const track = fakeUmami();
    track.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    track.mockImplementationOnce(() => Promise.reject(new Error('boom')));
    tracker.ready();
    expect(track).toHaveBeenCalledTimes(3);
    track.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    expect(() => tracker.track('copy-link')).not.toThrow();
    track.mockImplementationOnce(() => Promise.reject(new Error('boom')));
    tracker.track('copy-link');
    await settle();
    for (const log of logs) {
      expect(log).not.toHaveBeenCalled();
      log.mockRestore();
    }
  });
});

describe('createViewFilter', () => {
  const view = (url: string) => ({ website: 'id', url });

  test('drops a view of the address last sent, not a later return to it', () => {
    const filter = createViewFilter();
    const bill = view('https://x.test/bill/117/hr/3684');
    expect(filter('event', bill)).toBe(bill);
    expect(filter('event', view(bill.url))).toBe(false);
    const list = view('https://x.test/');
    expect(filter('event', list)).toBe(list);
    expect(filter('event', bill)).toBe(bill);
  });

  test('named events pass untouched and are not remembered', () => {
    const filter = createViewFilter();
    const page = view('/a');
    const event = { ...page, name: 'copy-link' };
    expect(filter('event', event)).toBe(event);
    expect(filter('event', page)).toBe(page);
    expect(filter('event', event)).toBe(event);
  });

  test.each(['Search: my secret | Congress', 'Bills matching “my secret” | Congress'])('the words searched for are taken out of the title %s', (title) => {
    const filter = createViewFilter();
    for (const type of ['event', 'identify']) {
      for (const payload of [{ ...view(`/${type}`), title }, { ...view('/search'), title, name: 'search' }]) {
        expect(filter(type, payload)).toEqual({ ...payload, title: 'Search | Congress' });
      }
    }
  });

  test('any other title is sent as it is', () => {
    const page = { ...view('/bill/119/hr/1'), title: 'H.R. 1, 119th Congress | Congress' };
    expect(createViewFilter()('event', page)).toBe(page);
  });

  test('anything unexpected passes through', () => {
    const filter = createViewFilter();
    const page = view('/a');
    filter('event', page);
    expect(filter('identify', page)).toBe(page);
    for (const odd of [undefined, null, 'text', {}, { url: 1 }, { title: 1 }]) {
      expect(filter('event', odd)).toBe(odd);
      expect(filter('event', odd)).toBe(odd);
    }
  });
});
