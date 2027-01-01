import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { holdDate } from '@congress/test-utils/clock';
import { fingerprint, fingerprintEmpty, fingerprintPending, fpMember } from '@congress/test-utils/fixtures/fingerprint';
import type { Track } from '../analytics';
import type { FPScope } from '../fingerprint';
import { currentCongress } from '../format';
import { makeStore, pageChanged } from '../store';
import { loadFingerprint, useFingerprintView } from './fingerprint';

let stub: FetchStub;
afterEach(() => {
  stub?.restore();
  jest.useRealTimers();
});

const none: FPScope = { party: '', state: '', chamber: '' };
const settled = (r: { result: { current: { q: { loading: boolean } } } }) => waitFor(() => expect(r.result.current.q.loading).toBe(false));
const props = (congress: number, scope: Partial<FPScope> = {}, area = '', offset = 0) => ({ congress, scope: { ...none, ...scope }, area, offset });

describe('loadFingerprint', () => {
  test('loads once per Congress, then serves the module cache; X-Fetched-At or now', async () => {
    stub = stubFetch({ '/api/fingerprint/101': { body: fingerprint(), headers: { 'X-Fetched-At': '1700000000000' } }, '/api/fingerprint/102': { body: fingerprint() } });
    const a = await loadFingerprint(101);
    expect(a.at).toBe(1700000000000);
    expect(await loadFingerprint(101)).toBe(a);
    expect(stub.callsTo('/api/fingerprint/101')).toHaveLength(1);
    const b = await loadFingerprint(102);
    expect(b.at).toBeGreaterThan(1700000000000);
    // fresh bypasses the cache and asks for a rebuild on the first request only
    await loadFingerprint(101, { fresh: true });
    expect(stub.callsTo('/api/fingerprint/101')[1]?.query.get('fresh')).toBe('1');
  });

  test('polls while the server answers 202, reporting progress', async () => {
    jest.useFakeTimers();
    let n = 0;
    stub = stubFetch({
      '/api/fingerprint/103': () => (++n < 3 ? { status: 202, body: fingerprintPending({ done: n }) } : { body: fingerprint() }),
    });
    const seen: number[] = [];
    const p = loadFingerprint(103, { fresh: true, onProgress: (x) => seen.push(x.done) });
    await jest.advanceTimersByTimeAsync(5000);
    await expect(p).resolves.toMatchObject({ data: { congress: 119 } });
    expect(seen).toEqual([1, 2]);
    // fresh=1 only on the first request
    expect(stub.callsTo('/api/fingerprint/103').map((c) => c.query.get('fresh'))).toEqual(['1', null, null]);
  });

  test('202 without onProgress still polls', async () => {
    jest.useFakeTimers();
    let n = 0;
    stub = stubFetch({ '/api/fingerprint/104': () => (++n < 2 ? { status: 202, body: fingerprintPending() } : { body: fingerprint() }) });
    const p = loadFingerprint(104);
    await jest.advanceTimersByTimeAsync(2500);
    await expect(p).resolves.toBeTruthy();
  });

  test('aborting while waiting rejects with AbortError', async () => {
    jest.useFakeTimers();
    stub = stubFetch({ '/api/fingerprint/105': { status: 202, body: fingerprintPending() } });
    const ctrl = new AbortController();
    const p = loadFingerprint(105, { signal: ctrl.signal });
    const assertion = expect(p).rejects.toMatchObject({ name: 'AbortError' });
    await jest.advanceTimersByTimeAsync(100);
    ctrl.abort();
    await assertion;
  });

  test('error bodies: JSON error, and a non-JSON body falls back to the status', async () => {
    stub = stubFetch({
      '/api/fingerprint/106': { status: 403, body: { error: 'Needs an API key' } },
      '/api/fingerprint/107': { status: 502, text: '<html>bad gateway</html>' },
      '/api/fingerprint/108': { status: 500, body: {} },
    });
    await expect(loadFingerprint(106)).rejects.toThrow('Needs an API key');
    await expect(loadFingerprint(107)).rejects.toThrow('Request failed (502)');
    await expect(loadFingerprint(108)).rejects.toThrow('Request failed (500)');
  });
});

describe('useFingerprintView', () => {
  test('whole Congress: head, crumbs, kpis, split', async () => {
    stub = stubFetch({ '/api/fingerprint/109': { body: fingerprint() } });
    const { result } = renderHookWithStore(() => useFingerprintView(props(109)));
    expect(result.current.q.loading).toBe(true);
    expect(result.current.view).toBeNull();
    expect(result.current.head.title).toBe('Legislative fingerprint');
    expect(result.current.head.action).toEqual(['Open the bills list', '/?congress=109']);
    expect(result.current.scopeLabel).toBe('Whole Congress');
    expect(result.current.crumbs).toEqual([['Members', '/members'], ['Fingerprints', `/fingerprint/${currentCongress()}`], ['109th Congress', null]]);
    await waitFor(() => expect(result.current.view).toBeTruthy());
    const v = result.current.view!;
    expect(v.total).toBe(6);
    expect(v.split).toBe(true);
    expect(v.kpis[0]).toEqual(['6', 'Bills and resolutions', 'introduced']);
    expect(v.kpis[1]).toEqual(['4', 'Members who sponsored', 'of 4 who served']);
    expect(v.picked).toBeNull();
    expect(v.partyBase).toBe(v.congressBills);
    expect(result.current.at).toBeGreaterThan(0);
    expect(result.current.congressOptions[0]?.id).toBe(String(currentCongress()));
  });

  test('the current Congress reads "introduced so far" and drops the congress param', async () => {
    stub = stubFetch({ [`/api/fingerprint/${currentCongress()}`]: { body: fingerprint() } });
    const { result } = renderHookWithStore(() => useFingerprintView(props(currentCongress())));
    await waitFor(() => expect(result.current.view).toBeTruthy());
    expect(result.current.view?.kpis[0]?.[2]).toBe('introduced so far');
    expect(result.current.head.action[1]).toBe('/');
    expect(result.current.crumbs[1]).toEqual(['Fingerprints', null]);
  });

  test('a party, with a chamber: head, base and kpi sub-lines', async () => {
    stub = stubFetch({ '/api/fingerprint/110': { body: fingerprint() } });
    const { result } = renderHookWithStore(() => useFingerprintView(props(110, { party: 'R', chamber: 'house' })));
    await waitFor(() => expect(result.current.view).toBeTruthy());
    expect(result.current.head.title).toBe('Republican fingerprint');
    expect(result.current.head.eyebrow).toBe('110th Congress · Republicans · House');
    expect(result.current.head.blurb).toContain('in the House of the 110th Congress');
    expect(result.current.head.action[1]).toBe('/members?party=R&chamber=house&congress=110&current=all');
    expect(result.current.view?.split).toBe(false);
    expect(result.current.view?.kpis[0]?.[2]).toContain('of the House’s');
    expect(result.current.view?.kpis[1]?.[1]).toBe('Republicans who sponsored');
    expect(result.current.scopeLabel).toBe('Republicans · House');
    expect(result.current.crumbs.at(-1)).toEqual(['Republicans', null]);
  });

  test('a party in the current Congress links to current members', async () => {
    stub = stubFetch({});
    const { result } = renderHookWithStore(() => useFingerprintView(props(currentCongress(), { party: 'D' })));
    await settled({ result });
    expect(result.current.head.action[1]).toBe('/members?party=D');
    expect(result.current.head.blurb).toContain(`with a Democratic sponsor in the ${currentCongress()}`);
  });

  test('a state and a state party; delegation wording', async () => {
    stub = stubFetch({ '/api/fingerprint/111': { body: fingerprint() } });
    const s = renderHookWithStore(() => useFingerprintView(props(111, { state: 'TX' })));
    await waitFor(() => expect(s.result.current.view).toBeTruthy());
    expect(s.result.current.head.title).toBe('Texas’s legislative fingerprint');
    expect(s.result.current.head.blurb).toContain('senators and representatives');
    expect(s.result.current.view?.kpis[1]?.[2]).toBe('the whole delegation');
    const sp = renderHookWithStore(() => useFingerprintView(props(111, { state: 'TX', party: 'R', chamber: 'senate' })));
    await waitFor(() => expect(sp.result.current.view).toBeTruthy());
    expect(sp.result.current.head.title).toBe('Texas Republicans');
    expect(sp.result.current.head.blurb).toContain('senators in the');
    expect(sp.result.current.crumbs.map((c) => c[0])).toEqual(['Members', 'Fingerprints', '111th Congress', 'Texas', 'Republicans']);
    expect(sp.result.current.view?.partyBase.length).toBeGreaterThan(0);
    const sh = renderHookWithStore(() => useFingerprintView(props(111, { state: 'TX', party: 'D', chamber: 'house' })));
    await settled(sh);
    expect(sh.result.current.head.blurb).toContain('representatives');
    const sc = renderHookWithStore(() => useFingerprintView(props(111, { state: 'TX', chamber: 'senate' })));
    await settled(sc);
    expect(sc.result.current.head.blurb).toContain('senators in the');
    const sch = renderHookWithStore(() => useFingerprintView(props(111, { state: 'TX', chamber: 'house' })));
    await settled(sch);
    expect(sch.result.current.head.eyebrow).toContain('House');
    expect(sch.result.current.head.blurb).toContain('representatives');
    const sd = renderHookWithStore(() => useFingerprintView(props(111, { state: 'TX', party: 'D' })));
    await settled(sd);
    expect(sd.result.current.head.blurb).toContain('senators and representatives');
  });

  test('a partial delegation and a picked area', async () => {
    stub = stubFetch({ '/api/fingerprint/112': { body: fingerprint() } });
    const { result } = renderHookWithStore(() => useFingerprintView(props(112, { state: 'OR' }, 'Taxation')));
    await waitFor(() => expect(result.current.view).toBeTruthy());
    expect(result.current.view?.picked).toBe('Taxation');
    expect(result.current.view?.areaBills.length).toBeGreaterThan(0);
    expect(result.current.view?.kpis[1]?.[2]).toBe('the whole delegation');
    const none2 = renderHookWithStore(() => useFingerprintView(props(112, { state: 'OR' }, 'Nonexistent')));
    await waitFor(() => expect(none2.result.current.view).toBeTruthy());
    expect(none2.result.current.view?.picked).toBeNull();
    expect(none2.result.current.view?.areaBills).toEqual([]);
    const base = fingerprint();
    stub.set({ '/api/fingerprint/90': { body: { ...base, members: [...base.members, fpMember({ bioguideId: 'Z1', state: 'TX', name: 'Idle, Ivy' })] } } });
    const partial = renderHookWithStore(() => useFingerprintView(props(90, { state: 'TX' })));
    await waitFor(() => expect(partial.result.current.view).toBeTruthy());
    expect(partial.result.current.view?.kpis[1]?.[2]).toBe('of 3 in the delegation');
    stub.set({ '/api/fingerprint/91': { body: base } });
    const ch = renderHookWithStore(() => useFingerprintView(props(91, { chamber: 'senate' })));
    expect(ch.result.current.head.eyebrow).toMatch(/^91st Congress · \d{4}–\d{4} · Senate$/);
    expect(ch.result.current.head.blurb).toContain('in the Senate in the 91st Congress');
    await settled(ch);
  });

  test('an empty Congress has zero percentages', async () => {
    stub = stubFetch({ '/api/fingerprint/113': { body: fingerprintEmpty() } });
    const { result } = renderHookWithStore(() => useFingerprintView(props(113, { party: 'D' })));
    await waitFor(() => expect(result.current.view).toBeTruthy());
    expect(result.current.view?.kpis[2]).toEqual(['0', 'Passed a chamber', '0% of them']);
  });

  test('demo key: nothing is loaded', () => {
    stub = stubFetch({});
    const { result } = renderHookWithStore(() => useFingerprintView(props(114)), { config: { demoKey: true } });
    expect(result.current.demo).toBe(true);
    expect(result.current.q.loading).toBe(false);
    expect(stub.calls).toHaveLength(0);
  });

  test('errors, retry and rebuild', async () => {
    let calls = 0;
    stub = stubFetch({ '/api/fingerprint/115': () => (++calls === 1 ? { status: 500, body: { error: 'oops' } } : { body: fingerprint() }) });
    const { result } = renderHookWithStore(() => useFingerprintView(props(115)));
    await waitFor(() => expect(result.current.q.error?.message).toBe('oops'));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.view).toBeTruthy());
    act(() => result.current.rebuild());
    expect(result.current.progress).toBeNull();
    await waitFor(() => expect(stub.callsTo('/api/fingerprint/115').some((c) => c.query.get('fresh') === '1')).toBe(true));
  });

  test('progress while building', async () => {
    jest.useFakeTimers();
    let n = 0;
    stub = stubFetch({ '/api/fingerprint/116': () => (++n < 2 ? { status: 202, body: fingerprintPending({ done: 7, total: 9 }) } : { body: fingerprint() }) });
    const { result } = renderHookWithStore(() => useFingerprintView(props(116)));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10);
    });
    expect(result.current.progress).toEqual({ building: true, done: 7, total: 9 });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2500);
    });
    expect(result.current.view).toBeTruthy();
  });

  test("one Congress's progress is not shown for the next, which the view stays for", async () => {
    stub = stubFetch({ '/api/fingerprint/108': { status: 202, body: fingerprintPending({ done: 7, total: 9 }) } });
    stub.hold('/api/fingerprint/107');
    const { result, rerender, unmount } = renderHookWithStore((congress: number) => useFingerprintView(props(congress)), { initialProps: 108 });
    await waitFor(() => expect(result.current.progress).toMatchObject({ done: 7 }));
    rerender(107);
    expect(result.current.progress).toBeNull();
    unmount();
  });

  test('navigator actions', async () => {
    stub = stubFetch({ '/api/fingerprint/117': { body: fingerprint() } });
    const { result, navigator } = renderHookWithStore(() => useFingerprintView(props(117, { state: 'TX', chamber: 'house' }, 'Health', 100)));
    await waitFor(() => expect(result.current.view).toBeTruthy());
    const opts = { scroll: false };
    act(() => result.current.go({ party: 'R' }));
    expect(navigator.push).toHaveBeenLastCalledWith('/fingerprint/117?party=R&state=TX&chamber=house', opts);
    act(() => result.current.go({ congress: 116 }));
    expect(navigator.push).toHaveBeenLastCalledWith('/fingerprint/116?state=TX&chamber=house', opts);
    act(() => result.current.pickArea('Health'));
    expect(navigator.push).toHaveBeenLastCalledWith('/fingerprint/117?state=TX&chamber=house', opts);
    act(() => result.current.pickArea('Taxation'));
    expect(navigator.push).toHaveBeenLastCalledWith('/fingerprint/117?state=TX&chamber=house&area=Taxation', opts);
    expect(result.current.href({ offset: 20 })).toContain('offset=20');
  });

  test('pickArea before load', async () => {
    stub = stubFetch({});
    const { result, navigator } = renderHookWithStore(() => useFingerprintView(props(118)));
    await settled({ result });
    act(() => result.current.pickArea('Taxation'));
    expect(navigator.push).toHaveBeenCalledWith('/fingerprint/118?area=Taxation', { scroll: false });
  });

  test('the redesigned page: title, filters, tiles, subjects and the chosen bills', async () => {
    holdDate();
    stub = stubFetch({ '/api/fingerprint/119': { body: fingerprint() } });
    const { result, navigator } = renderHookWithStore(() => useFingerprintView(props(119, {}, 'Taxation')));
    expect(result.current.title).toBe('What this Congress works on');
    expect(result.current.sentence).toContain('in the 119th Congress');
    expect(result.current.filters.congress[0]).toEqual({ id: '119', label: '119th, 2025 to 2026' });
    expect(result.current.filters.state[0]).toEqual({ id: '', label: 'All states' });
    expect(result.current.filters.state).toContainEqual({ id: 'GU', label: 'Guam' });
    await waitFor(() => expect(result.current.view).toBeTruthy());
    const v = result.current.view!;
    expect(v.tiles.map((t) => t.value)).toEqual(v.kpis.map((k) => k[0]));
    expect(v.summary).toBe('4 of the 4 members who served introduced one. 50% of the bills passed a chamber and 16.7% became law.');
    expect(v.empty).toBeNull();
    expect(v.subjects.items.map((r) => [r.label, r.value])).toEqual([['Taxation', 3], ['Health', 2]]);
    expect(v.subjects.note.noArea).toEqual({ text: '1 bill has no area yet.', href: '/fingerprint/119?area=No+policy+area+yet' });
    expect(v.list).toMatchObject({ title: 'Taxation', count: '3 bills', total: 3 });
    expect(v.list!.rows[0]).toEqual({
      key: 'hr202',
      number: 'H.R. 202',
      title: 'A tax bill',
      href: '/bill/119/hr/202',
      sponsor: { name: 'Ida Indie', href: '/member/I000001', letters: '(I-VT)' },
      status: 'Became law',
      date: 'Jan 15, 2025',
    });
    expect(v.partyCounts).toEqual({ D: 2, R: 3, I: 1 });
    expect(v.partyLinks[0]).toEqual({ party: 'D', label: 'Democrats’ fingerprint', href: '/fingerprint/119?party=D' });
    expect(v.independents).toEqual({ text: 'Independents sponsored 1 bill, not shown here.', link: { label: 'Independents’ fingerprint', href: '/fingerprint/119?party=I' } });
    expect(v.delegation).toBeNull();
    act(() => result.current.selectArea('Health'));
    expect(navigator.push).toHaveBeenLastCalledWith('/fingerprint/119?area=Health', { scroll: false });
    act(() => result.current.selectArea(null));
    expect(navigator.push).toHaveBeenLastCalledWith('/fingerprint/119', { scroll: false });
  });

  test('a choice with no bills, and a state’s members', async () => {
    holdDate();
    stub = stubFetch({ '/api/fingerprint/92': { body: fingerprint() } });
    const none2 = renderHookWithStore(() => useFingerprintView(props(92, { state: 'OR', party: 'R' })));
    await waitFor(() => expect(none2.result.current.view).toBeTruthy());
    expect(none2.result.current.view).toMatchObject({ summary: null, empty: 'No bills or resolutions for this choice.', list: null, independents: { link: null } });
    expect(none2.result.current.view?.delegation).toEqual([]);
    const tx = renderHookWithStore(() => useFingerprintView(props(92, { state: 'TX' })));
    await settled(tx);
    expect(tx.result.current.view?.delegation?.map((r) => r.line)).toEqual(['House, District 19, most in Health', 'Senate, most in Taxation']);
  });

  test('every choice: the tiles give today’s counts, and the bars and the note add up to the total', async () => {
    holdDate();
    stub = stubFetch({ '/api/fingerprint/94': { body: fingerprint() } });
    for (const party of ['', 'D', 'R', 'I'] as const)
      for (const state of ['', 'OR', 'TX', 'VT'])
        for (const chamber of ['', 'house', 'senate'] as const) {
          const r = renderHookWithStore(() => useFingerprintView(props(94, { party, state, chamber })));
          await waitFor(() => expect(r.result.current.view).toBeTruthy());
          const v = r.result.current.view!;
          expect(v.tiles.map((t) => t.value)).toEqual(v.kpis.map((k) => k[0]));
          const without = v.subjects.note.noArea ? Number(v.subjects.note.noArea.text.split(' ')[0]) : 0;
          expect(v.subjects.items.reduce((n, s) => n + s.value, without)).toBe(v.total);
          expect(v.partyCounts.D + v.partyCounts.R + v.partyCounts.I).toBe(v.total);
          r.unmount();
        }
  });
});

describe('useFingerprintView filter events', () => {
  test('each control sends its name once when it changes, and nothing for the value shown', () => {
    stub = stubFetch({});
    const { result, track, navigator } = renderHookWithStore(() => useFingerprintView(props(119, { state: 'TX' })), { config: { demoKey: true } });
    act(() => {
      result.current.go({ congress: 119 });
      result.current.go({ state: 'TX' });
      result.current.go({ party: '' });
      result.current.go({ chamber: '' });
      result.current.pickArea('Health');
    });
    expect(track).not.toHaveBeenCalled();
    // Choosing the value shown still does what the control did.
    expect(navigator.push).toHaveBeenCalledTimes(5);
    for (const [change, name] of [[{ congress: 118 }, 'congress'], [{ state: '' }, 'state'], [{ party: 'D' }, 'party'], [{ chamber: 'senate' }, 'chamber']] as const) {
      track.mockClear();
      act(() => result.current.go(change));
      expect(track.mock.calls).toEqual([['filter', { list: 'fingerprint', name }]]);
    }
  });

  test('the event is sent before the address changes', () => {
    stub = stubFetch({});
    const { result, track, navigator } = renderHookWithStore(() => useFingerprintView(props(119)), { config: { demoKey: true } });
    act(() => result.current.go({ party: 'R' }));
    expect(track.mock.invocationCallOrder[0]).toBeLessThan(navigator.push.mock.invocationCallOrder[0]!);
  });
});

describe('useFingerprintView load errors', () => {
  const failures = () => {
    const track = jest.fn<Track>();
    return { track, store: makeStore({ config: { demoKey: false } }, track) };
  };
  const event = (status: number | 'network') => ['load-error', { endpoint: 'fingerprint', status }];

  test('a failure is sent once per status on a page, and again on the next', async () => {
    stub = stubFetch({ '/api/fingerprint/70': { status: 500, body: { error: 'oops' } } });
    const { track, store } = failures();
    const { result } = renderHookWithStore(() => useFingerprintView(props(70)), { store });
    const retry = async () => {
      act(() => result.current.retry());
      await settled({ result });
    };
    await settled({ result });
    expect(result.current.q.error?.message).toBe('oops');
    await retry();
    expect(track.mock.calls).toEqual([event(500)]);
    store.dispatch(pageChanged());
    await retry();
    expect(stub.calls).toHaveLength(3);
    expect(track.mock.calls).toEqual([event(500), event(500)]);
  });

  test.each([
    ['a network failure', 71, { error: new TypeError('offline') }, 'network'],
    ['a 429, which is not a rate-limit', 72, { status: 429, body: { error: 'slow' } }, 429],
    ['an unreadable reply', 73, { text: '<html></html>' }, 200],
    ['an unreadable 202', 74, { status: 202, text: '<html></html>' }, 202],
  ] as const)('%s', async (_, congress, reply, status) => {
    stub = stubFetch({ [`/api/fingerprint/${congress}`]: reply });
    const { track, store } = failures();
    const { result } = renderHookWithStore(() => useFingerprintView(props(congress)), { store });
    await settled({ result });
    expect(result.current.q.error).toBeDefined();
    expect(track.mock.calls).toEqual([event(status)]);
  });

  test.each([
    [75, { body: fingerprint() }, []],
    [76, { status: 502, body: { error: 'bad' } }, [event(502)]],
  ])('a 202 then a reply (Congress %i)', async (congress, reply, sent) => {
    jest.useFakeTimers();
    let n = 0;
    stub = stubFetch({ [`/api/fingerprint/${congress}`]: () => (++n < 2 ? { status: 202, body: fingerprintPending() } : reply) });
    const { track, store } = failures();
    const { result } = renderHookWithStore(() => useFingerprintView(props(congress)), { store });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2500);
    });
    expect(result.current.q.loading).toBe(false);
    expect(track.mock.calls).toEqual(sent);
  });

  test('leaving midway sends nothing', async () => {
    jest.useFakeTimers();
    stub = stubFetch({ '/api/fingerprint/77': { status: 202, body: fingerprintPending() } });
    const { track, store } = failures();
    const { unmount } = renderHookWithStore(() => useFingerprintView(props(77)), { store });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(100);
    });
    unmount();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(5000);
    });
    expect(track).not.toHaveBeenCalled();
  });
});
