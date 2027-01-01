import { afterEach, describe, expect, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { memberDetail, memberDetailSparse, memberEnvelope, sponsoredEnvelope, sponsoredItem, sponsoredItemSparse, sponsoredCareer, FOURTEEN_SUBJECTS } from '@congress/test-utils/fixtures/members';
import { FILTER_PAGE, useMember, useMemberFingerprint } from './member';

let stub: FetchStub;
afterEach(() => stub?.restore());

const M = '/api/cg/member/W000779';
const params = (o: Partial<Parameters<typeof useMember>[0]> = {}) => ({ id: 'W000779', tab: 'sponsored' as const, offset: 0, fp: 0, ...o });

describe('useMember', () => {
  test('loads the member and the sponsored list', async () => {
    stub = stubFetch({
      [M]: { body: memberEnvelope() },
      [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([sponsoredItem(), sponsoredItemSparse(), { congress: 119, title: 'amendment' }], { pagination: { count: 3 } }) },
    });
    const { result } = renderHookWithStore(() => useMember(params()));
    expect(result.current.status).toBe('loading');
    expect(result.current.member).toBeNull();
    await waitFor(() => expect(result.current.status).toBe('ready'));
    await waitFor(() => expect(result.current.member?.bills).toHaveLength(2));
    const m = result.current.member!;
    expect(m.bills.every((b) => 'status' in b)).toBe(true);
    act(() => result.current.pick('Health', [sponsoredItem()], 'note'));
    expect(result.current.filtered?.bills[0]).toHaveProperty('status');
    expect(result.current.filtered?.rows[0]).toMatchObject({ number: 'S. 100', href: '/bill/119/s/100', key: '119-s-100' });
    expect(result.current.member!.rows.map((r) => r.number)).toEqual(['S. 100', 'S.Res. 5']);
    act(() => result.current.clearPick());
    expect(m.name).toBe('Ron Wyden');
    expect(m.partyKey).toBe('D');
    expect(m.stateCode).toBe('OR');
    expect(m.sponsoredCount).toBe(1200);
    expect(m.tabCounts).toEqual({ sponsored: 1200, cosponsored: 3400 });
    expect(m.seat).toBe('Senator, Oregon');
    expect(m.service).toBe('Democratic, in the Senate since 2025');
    expect(m.facts.map((f) => f.label)).toContain('Delegation');
    expect(m.terms.map((t) => t.chamber)).toEqual(['Senate', 'House']);
    expect(m.total).toBe(3);
    expect(result.current.refreshing).toBe(false);
    expect(stub.callsTo(`${M}/cosponsored-legislation`)).toHaveLength(0);
  });

  test('a page with only amendments says so, not that there are no bills; the counts say what they count', async () => {
    const amendments = Array.from({ length: 50 }, (_, i) => ({ congress: 119, amendmentNumber: String(i) }) as never);
    stub = stubFetch({ [M]: { body: memberEnvelope() }, [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(amendments, { pagination: { count: 200 } }) } });
    const { result } = renderHookWithStore(() => useMember(params({ offset: 50 })));
    await waitFor(() => expect(result.current.listQ.data).toBeTruthy());
    await waitFor(() => expect(result.current.member).toBeTruthy());
    expect(result.current.member!.rows).toEqual([]);
    expect(result.current.member!.emptyText).toBe('This page of the list has only amendments.');
    expect(result.current.member!.countNote).toBe('Counts and pages include amendments. Only bills and resolutions are listed.');
    expect(result.current.member!.total).toBe(200);
  });

  test('while another page loads, the old rows are kept and marked stale', async () => {
    stub = stubFetch({ [M]: { body: memberEnvelope() }, [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([sponsoredItem()], { pagination: { count: 200 } }) } });
    const { result, rerender } = renderHookWithStore((offset: number) => useMember(params({ offset })), { initialProps: 0 });
    await waitFor(() => expect(result.current.member?.rows).toHaveLength(1));
    expect(result.current.stale).toBe(false);
    const release = stub.hold();
    rerender(50);
    expect(result.current.stale).toBe(true);
    expect(result.current.refreshing).toBe(false);
    expect(result.current.member!.rows).toHaveLength(1);
    release();
    await waitFor(() => expect(result.current.stale).toBe(false));
  });

  test('cosponsored tab and a sparse former House member', async () => {
    stub = stubFetch({
      '/api/cg/member/X000001': { body: memberEnvelope(memberDetailSparse()) },
      '/api/cg/member/X000001/cosponsored-legislation': { body: { cosponsoredLegislation: [sponsoredItem()], pagination: { count: 1 } } },
    });
    const { result } = renderHookWithStore(() => useMember(params({ id: 'X000001', tab: 'cosponsored', offset: 50, fp: 118 })));
    await waitFor(() => expect(result.current.member?.bills).toHaveLength(1));
    const m = result.current.member!;
    expect(m.name).toBe('Jane Doe');
    expect(m.partyKey).toBeNull();
    expect(m.photo).toBeUndefined();
    expect(m.sponsoredCount).toBe(0);
    expect(result.current.tabHref('cosponsored', 0, 0)).toBe('/member/X000001?tab=cosponsored');
    expect(result.current.tabHref('sponsored', 50)).toBe('/member/X000001?offset=50&fp=118');
  });

  test('a name without directOrderName, a member without state', async () => {
    stub = stubFetch({
      [M]: { body: memberEnvelope(memberDetail({ directOrderName: undefined, state: undefined, terms: [{ chamber: 'House of Representatives', startYear: 2001 }], leadership: [{ type: 'Whip' }] })) },
      [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([]) },
    });
    const { result } = renderHookWithStore(() => useMember(params()));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const m = result.current.member!;
    expect(m.name).toBe('Ron Wyden');
    expect(m.seat).toBe('Representative');
  });

  test('terms without start years or a member type; party history without a start year', async () => {
    stub = stubFetch({
      [M]: { body: memberEnvelope(memberDetail({ terms: [{ chamber: 'Senate' }, { chamber: 'Senate' }], partyHistory: [{ partyName: 'Independent', partyAbbreviation: 'I' }] })) },
      [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope([]) },
    });
    const { result } = renderHookWithStore(() => useMember(params()));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.member?.service).toBe('Independent');
  });

  test('errors: failed request and member missing from the envelope', async () => {
    stub = stubFetch({ [M]: { status: 404, body: { error: 'nope' } }, [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope() } });
    const { result } = renderHookWithStore(() => useMember(params()));
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).not.toBe('Member not found.');
    stub.restore();
    stub = stubFetch({ '/api/cg/member/Q1': { body: {} } });
    const q = renderHookWithStore(() => useMember(params({ id: 'Q1', tab: 'cosponsored' })));
    await waitFor(() => expect(q.result.current.status).toBe('error'));
    expect(q.result.current.error).toBe('Member not found.');
  });

  test('picks, show more, tab and congress navigation', async () => {
    stub = stubFetch({ [M]: { body: memberEnvelope() }, [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope() } });
    const { result, navigator } = renderHookWithStore(() => useMember(params({ fp: 118 })));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const list = [sponsoredItem()];
    act(() => result.current.pick('Taxation', list, 'note'));
    expect(result.current.fpPick).toBe('Taxation');
    expect(result.current.filtered).toMatchObject({ bills: list, note: 'note', shown: FILTER_PAGE });
    act(() => result.current.showMore());
    expect(result.current.filtered?.shown).toBe(2 * FILTER_PAGE);
    act(() => result.current.pick(null, [], ''));
    expect(result.current.filtered).toBeNull();
    act(() => result.current.showMore());
    expect(result.current.filtered).toBeNull();
    act(() => result.current.pick('A', list, 'n'));
    act(() => result.current.clearPick());
    expect(result.current.fpPick).toBeNull();
    act(() => result.current.pick('A', list, 'n'));
    act(() => result.current.setFingerprintCongress(117));
    expect(result.current.filtered).toBeNull();
    expect(navigator.push).toHaveBeenLastCalledWith('/member/W000779?fp=117', { scroll: false });
    act(() => result.current.setTab('cosponsored'));
    expect(navigator.push).toHaveBeenLastCalledWith('/member/W000779?tab=cosponsored&fp=118', { scroll: false });
  });

  test('refresh refetches the member and list, and reports refreshing', async () => {
    stub = stubFetch({ [M]: { body: memberEnvelope() }, [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope() } });
    const { result } = renderHookWithStore(() => useMember(params()));
    await waitFor(() => expect(result.current.member?.bills).toHaveLength(2));
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(M)).toHaveLength(2));
    await waitFor(() => expect(result.current.refreshing).toBe(false));
    expect(stub.callsTo(`${M}/sponsored-legislation`)).toHaveLength(2);
  });

  test('refresh with an uninitialised list only refetches the member', async () => {
    stub = stubFetch({ [M]: { body: memberEnvelope() } });
    const { result } = renderHookWithStore(() => useMember(params({ tab: 'cosponsored' })));
    await waitFor(() => expect(result.current.status).toBe('ready'));
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(M)).toHaveLength(2));
  });
});

const items = (congress: number, n: number, over = {}) =>
  Array.from({ length: n }, (_, i) => sponsoredItem({ congress, number: String(congress * 1000 + i), policyArea: { name: i % 2 ? 'Health' : 'Taxation' }, latestAction: i === 0 ? { actionDate: '2025-01-01', text: 'Became Public Law No: 1.' } : undefined, ...over }));

describe('the subjects', () => {
  const bill = (congress: number, number: number, area?: string) => sponsoredItem({ congress, number: String(number), policyArea: area ? { name: area } : undefined, latestAction: undefined });
  const list = [bill(119, 1, 'Health'), bill(119, 2, 'Health'), bill(119, 3, 'Taxation'), bill(119, 4), bill(118, 5, 'Taxation'), bill(118, 6, 'Health')];

  test.each([
    [0, [['Health', 3], ['Taxation', 2]], 'from the 118th to the 119th Congress'],
    [119, [['Health', 2], ['Taxation', 1]], 'in the 119th Congress'],
  ])('fp=%i: each bar matches its list, and the bars and the rest make the total', async (fp, bars, when) => {
    stub = stubFetch({ [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(list, { pagination: { count: list.length } }) } });
    const { result } = renderHookWithStore(() => useMemberFingerprint({ id: 'W000779', total: 6, state: 'OR', party: 'D', fp }));
    await waitFor(() => expect(result.current.items.length).toBeGreaterThan(0));
    const f = result.current;
    expect(f.subjects.map((s) => [s.label, s.count])).toEqual(bars);
    for (const s of f.subjects) expect(f.areaList(s.label).list).toHaveLength(s.count);
    expect(f.subjects.reduce((n, s) => n + s.count, 0) + f.noArea.count).toBe(f.items.length);
    expect(f.noArea.list).toHaveLength(1);
    expect(f.noArea.listNote).toBe(`1 bill or resolution with no policy area yet, ${when}.`);
    expect(f.areaList('Health').listNote).toBe(`${bars[0]![1]} bills and resolutions on Health ${when}.`);
    expect(f.note).toBe(`${f.items.length} bills and resolutions introduced ${when}, by policy area. 1 has no policy area yet.`);
    expect(f.noteAll).toBe(f.note);
  });
});

describe('useMemberFingerprint', () => {
  test('a refresh of the member loads the subjects’ bills again, keeping them meanwhile', async () => {
    stub = stubFetch({ [M]: { body: memberEnvelope() }, [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope() } });
    const { result } = renderHookWithStore(() => {
      const v = useMember(params());
      return { v, f: useMemberFingerprint({ id: 'W000779', total: 2, state: 'OR', party: 'D', fp: 0, refreshKey: v.refreshKey }) };
    });
    await waitFor(() => expect(result.current.f.q.data).toBeTruthy());
    const loads = () => stub.callsTo(`${M}/sponsored-legislation`).filter((c) => c.query.get('limit') === '250').length;
    expect(loads()).toBe(1);
    act(() => result.current.v.refresh());
    expect(result.current.f.q).toMatchObject({ loading: false, refreshing: true });
    await waitFor(() => expect(result.current.f.q.refreshing).toBe(false));
    expect(loads()).toBe(2);
  });

  const route = (list: ReturnType<typeof items>, pagination: Record<string, unknown> = { count: list.length }) => ({
    [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(list, { pagination }) },
  });
  const run = (o: Partial<Parameters<typeof useMemberFingerprint>[0]> = {}) =>
    renderHookWithStore(() => useMemberFingerprint({ id: 'W000779', total: 40, state: 'OR', party: 'D', fp: 0, ...o }));

  test('career view: options, compare links, area list', async () => {
    stub = stubFetch(route([...items(119, 10), ...items(118, 10), { congress: 118, title: 'amendment' } as never]));
    const { result } = run();
    expect(result.current.q.loading).toBe(true);
    expect(result.current.usable).toEqual([]);
    await waitFor(() => expect(result.current.usable).toEqual([119, 118]));
    const f = result.current;
    expect(f.congress).toBeNull();
    expect(f.items).toHaveLength(20);
    expect(f.congressOptions[0]).toEqual({ id: 'all', label: 'All congresses (118th–119th)' });
    expect(f.congressOptions.map((o) => o.id)).toEqual(['all', '119', '118']);
    expect(f.compare?.lead).toBe('In the 119th Congress, compare with ');
    expect(f.compare?.links.map((l) => l.label)).toEqual(['Oregon', 'Oregon Democrats', 'all Democrats', 'the whole 119th Congress']);
    const a = f.areaList('Health');
    expect(a.list).toHaveLength(10);
    expect(a.listNote).toBe('10 bills and resolutions on Health from the 118th to the 119th Congress.');
    expect(typeof f.now).toBe('number');
  });

  test('one Congress chosen', async () => {
    stub = stubFetch(route([...items(119, 3), ...items(118, 3)]));
    const { result } = run({ fp: 118, party: null });
    await waitFor(() => expect(result.current.usable).toHaveLength(2));
    expect(result.current.congress).toBe(118);
    expect(result.current.items).toHaveLength(3);
    expect(result.current.compare?.lead).toBe('Compare with ');
    expect(result.current.compare?.links.map((l) => l.label)).toEqual(['Oregon', 'the whole 118th Congress']);
    expect(result.current.areaList('Taxation').listNote).toBe('2 bills and resolutions on Taxation in the 118th Congress.');
  });

  test('single Congress, no laws, unknown state: no compare', async () => {
    stub = stubFetch(route([sponsoredItem({ congress: 119, latestAction: undefined })]));
    const { result } = run({ state: '', party: null });
    await waitFor(() => expect(result.current.usable).toEqual([119]));
    expect(result.current.compare).toBeNull();
    const unknown = run({ state: 'ZZ', fp: 0 });
    await waitFor(() => expect(unknown.result.current.usable).toEqual([119]));
    expect(unknown.result.current.compare?.links[0]?.label).toBe('ZZ');
  });

  test('empty list: no compare, congress options only "all"', async () => {
    stub = stubFetch(route([]));
    const { result } = run({ total: 0 });
    await waitFor(() => expect(result.current.q.loading).toBe(false));
    expect(result.current.compare).toBeNull();
    expect(result.current.congress).toBeNull();
  });

  test('a capped load drops the oldest, possibly incomplete Congress', async () => {
    const page = (offset: number) => ({ body: sponsoredEnvelope(items(offset ? 118 : 119, 250).map((b, i) => ({ ...b, number: `${offset}-${i}` })), { pagination: { count: 2000, next: 'x' } }) });
    stub = stubFetch({ [`${M}/sponsored-legislation`]: (c) => page(Number(c.query.get('offset'))) });
    const { result } = run({ total: 5000 });
    await waitFor(() => expect(result.current.usable).toEqual([119]));
    expect(result.current.note).toContain('Older ones are not counted.');
  });
});

// What the member page promises: a bar's number is the number of bills it lists.
describe('every subject bar matches its list', () => {
  const run = (fp = 0, total = 200) => renderHookWithStore(() => useMemberFingerprint({ id: 'W000779', total, state: 'OR', party: 'D', fp }));
  const check = (f: ReturnType<typeof useMemberFingerprint>) => {
    for (const s of f.subjects) {
      expect(f.areaList(s.label).list).toHaveLength(s.count);
      expect(f.areaList(s.label).listNote.startsWith(`${s.count.toLocaleString('en-US')} `)).toBe(true);
    }
    expect(f.noArea.list).toHaveLength(f.noArea.count);
    expect(f.subjects.reduce((n, s) => n + s.count, 0) + f.noArea.count).toBe(f.items.length);
  };

  test.each([
    ['a House member', [...sponsoredCareer([['Taxation', 9], ['Health', 4], [null, 2]], 119), ...sponsoredCareer([['Health', 8]], 118, 100)]],
    ['a senator', [...sponsoredCareer(FOURTEEN_SUBJECTS, 119), ...sponsoredCareer(FOURTEEN_SUBJECTS, 117, 500)]],
    ['a former member', sponsoredCareer([['Congress', 11], [null, 6], ['Taxation', 5]], 118)],
  ])('%s, the career and each Congress', async (_, list) => {
    stub = stubFetch({ [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope(list, { pagination: { count: list.length } }) } });
    const congresses = [...new Set(list.map((b) => b.congress!))];
    for (const fp of [0, ...congresses]) {
      const { result, unmount } = run(fp, list.length);
      await waitFor(() => expect(result.current.items.length).toBeGreaterThan(0));
      check(result.current);
      await unmount?.();
    }
  });

  test('a career past the load limit says so, and its bars still match', async () => {
    // 250 to a page: twelve pages of the 4,000, the oldest Congress cut off part way
    const page = (offset: number) => sponsoredCareer([['Taxation', 150], ['Health', 90], [null, 10]], 119 - Math.floor(offset / 1000), offset);
    stub = stubFetch({ [`${M}/sponsored-legislation`]: (c) => ({ body: sponsoredEnvelope(page(Number(c.query.get('offset'))), { pagination: { count: 4000, next: 'x' } }) }) });
    const { result } = run(0, 4000);
    await waitFor(() => expect(result.current.items.length).toBeGreaterThan(0), { timeout: 20_000 });
    const f = result.current;
    expect(f.usable).toEqual([119, 118]);
    expect(f.items).toHaveLength(2000);
    expect(f.note).toContain('The most recent 2,000 bills and resolutions, from the 118th to the 119th Congress');
    expect(f.note).toContain('Older ones are not counted.');
    check(f);
  }, 30_000);
});

describe('a picked list goes with its tab and Congress', () => {
  test('a change from outside (Back, a link) drops it for good', async () => {
    stub = stubFetch({ [M]: { body: memberEnvelope() } });
    let props = params();
    const { result, rerender } = renderHookWithStore(() => useMember(props));
    for (const other of [params({ fp: 119 }), params({ tab: 'cosponsored' })]) {
      act(() => result.current.pick('Health', [sponsoredItem()], 'note'));
      expect(result.current.fpPick).toBe('Health');
      props = other;
      await rerender(undefined as never);
      expect(result.current.filtered).toBeNull();
      expect(result.current.fpPick).toBeNull();
      props = params();
      await rerender(undefined as never);
      expect(result.current.filtered).toBeNull();
    }
  });
});

describe('useMember tab events', () => {
  const view = (o: Parameters<typeof params>[0] = {}) => {
    stub = stubFetch({ [M]: { body: memberEnvelope() }, [`${M}/sponsored-legislation`]: { body: sponsoredEnvelope() } });
    return renderHookWithStore(() => useMember(params(o)));
  };

  test('choosing the other tab sends one event before the address changes; the open one sends none', () => {
    const { result, navigator, track } = view();
    act(() => result.current.setTab('sponsored'));
    expect(track).not.toHaveBeenCalled();
    expect(navigator.push).toHaveBeenCalledTimes(1);
    act(() => result.current.setTab('cosponsored'));
    expect(track.mock.calls).toEqual([['tab', { page: 'member', tab: 'cosponsored' }]]);
    expect(track.mock.invocationCallOrder[0]!).toBeLessThan(navigator.push.mock.invocationCallOrder[1]!);
  });

  test('a picked policy area shows Sponsored, whatever the address says', () => {
    const { result, track } = view({ tab: 'cosponsored' });
    act(() => result.current.pick('Taxation', [sponsoredItem()], 'note'));
    act(() => result.current.setTab('sponsored'));
    expect(track).not.toHaveBeenCalled();
    act(() => result.current.pick('Taxation', [sponsoredItem()], 'note'));
    act(() => result.current.setTab('cosponsored'));
    expect(track.mock.calls).toEqual([['tab', { page: 'member', tab: 'cosponsored' }]]);
  });
});
