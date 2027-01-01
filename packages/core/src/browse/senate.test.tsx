import { afterEach, describe, expect, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { useNomination, useTreaty } from './senate';

let stub: FetchStub;
afterEach(() => stub?.restore());

const N = '/api/cg/nomination/119/1272-5';
const nomination = (over: object = {}) => ({
  nomination: {
    number: 1272,
    citation: 'PN1272-5',
    description: 'Jane Roe, of Ohio, to be a Judge',
    receivedDate: '2025-01-10',
    authorityDate: '2025-01-09',
    isPrivileged: true,
    latestAction: { actionDate: '2025-03-01', text: 'Confirmed by the Senate by Yea-Nay Vote. 52 - 46. Record Vote Number: 274.' },
    nominationType: { isMilitary: false },
    nominees: [{ ordinal: 1, positionTitle: 'Judge', organization: 'Court', nomineeCount: 2 }, { ordinal: 2 }],
    actions: { count: 4 },
    committees: { count: 1 },
    ...over,
  },
});
const nomRoutes = () => ({
  [N]: { body: nomination() },
  [`${N}/actions`]: {
    body: {
      actions: [
        { actionDate: '2025-01-10', text: 'Received in the Senate and referred to the Committee on the Judiciary.' },
        { actionDate: '2025-02-01', text: 'Committee on the Judiciary. Hearings held.' },
        { actionDate: '2025-02-15', text: 'Reported favorably. Cloture invoked. Record Vote Number: 270.' },
        { actionDate: '2025-03-01', text: 'Confirmed by the Senate. Record Vote Number: 274.' },
        { actionDate: '2025-03-02' },
        { actionDate: '2025-03-03', text: 'Motion to table. Record Vote Number: 275.' },
      ],
    },
  },
  [`${N}/committees`]: { body: { committees: [{ name: 'Judiciary', url: 'https://api.congress.gov/v3/committee/senate/ssju00?format=json' }, {}] } },
  [`${N}/hearings`]: {
    body: {
      hearings: [
        { citation: 'S. Hrg. 1', date: '2025-02-01', partNumber: '2', jacketNumber: 50 },
        { number: 3, url: 'https://api.congress.gov/v3/hearing/119/senate/60?format=json' },
        { jacketNumber: 70 },
        {},
      ],
    },
  },
  [`${N}/1`]: { body: { nominees: [{ prefix: 'Hon.', firstName: 'Jane', middleName: 'Q', lastName: 'Roe', suffix: 'Jr.', state: 'OH', effectiveDate: '2025-03-02', predecessorName: 'John Doe' }, { firstName: 'Solo' }, {}, { prefix: 'Mr.' }, { firstName: 'Far', state: 'ZZ' }] } },
  [`${N}/2`]: { status: 500, body: { error: 'x' } },
});

describe('useNomination', () => {
  test('the page’s links, the cited votes and the nominees', async () => {
    stub = stubFetch(nomRoutes());
    const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-5' }));
    expect(result.current.m).toBeUndefined();
    await waitFor(() => expect(result.current.m).toBeTruthy());
    await waitFor(() => expect(result.current.refs.length).toBe(3));
    await waitFor(() => expect(result.current.nominees).toHaveLength(2));
    await waitFor(() => expect(result.current.m?.linked[0]?.items).toHaveLength(1));
    await waitFor(() => expect(result.current.m?.linked[1]?.items).toHaveLength(4));
    const m = result.current.m!;
    expect(m.site).toBe('https://www.congress.gov/nomination/119th-congress/1272');
    expect(result.current.refs.map((r) => r.roll)).toEqual([275, 274, 270]);
    expect(m.linked.map((g) => g.section)).toEqual(['Committees', 'Hearings']);
    expect(m.linked[1]?.items.map((i) => i.href)).toEqual(['/hearing/119/senate/50', '/hearing/119/senate/60', '/hearing/119/senate/70', null]);
    expect(m.linked[1]?.items[0]?.label).toContain('part 2');
    expect(m.apiPath).toBe('nomination/119/1272-5');
    expect(result.current.nominees[0]).toEqual({
      title: 'Judge',
      failed: false,
      cut: false,
      sub: 'Court · 2 nominees',
      people: [
        { name: 'Hon. Jane Q Roe Jr.', where: 'Ohio · effective Mar 2, 2025', vice: 'Vice John Doe' },
        { name: 'Solo', where: '', vice: '' },
        { name: 'Far', where: 'ZZ', vice: '' },
      ],
    });
    expect(result.current.nominees[1]).toEqual({ title: 'Position', sub: '', people: [], failed: true, cut: false });
  });

  test('committees with no name are left out', async () => {
    stub = stubFetch({
      [N]: { body: nomination({ nominees: undefined, committees: { count: 1 } }) },
      [`${N}/committees`]: { body: { committees: [{ url: 'https://api.congress.gov/v3/committee/senate/ssju00' }] } },
      [`${N}/actions`]: { body: { actions: [] } },
      [`${N}/hearings`]: { body: {} },
    });
    const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-5' }));
    await waitFor(() => expect(stub.callsTo(`${N}/committees`)).toHaveLength(1));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    expect(result.current.m!.linked[0]).toEqual({ section: 'Committees', items: [] });
  });

  test('with no nominees or committees, neither is asked for', async () => {
    stub = stubFetch({
      [N]: { body: nomination({ nominees: undefined, committees: undefined, actions: { count: 1 } }) },
      [`${N}/actions`]: { body: { actions: [] } },
      [`${N}/hearings`]: { body: {} },
    });
    const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-5' }));
    await waitFor(() => expect(result.current.actions.data).toBeTruthy());
    expect(result.current.nominees).toEqual([]);
    expect(stub.callsTo(`${N}/committees`)).toHaveLength(0);
  });

  test('a bare nomination with no action list uses its latest action', async () => {
    stub = stubFetch({ [N]: { body: { nomination: { number: 1272 } } }, [`${N}/hearings`]: { body: {} } });
    const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-5' }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    expect(result.current.page?.title).toBe('PN1272-5');
    expect(result.current.m?.linked.map((g) => g.items.length)).toEqual([0, 0]);
  });

  test('every nominee of a long list is loaded, six positions at a time', async () => {
    const nominees = Array.from({ length: 8 }, (_, i) => ({ ordinal: i + 1, positionTitle: `P${i + 1}` }));
    // 1,500 names under the first position: six pages of 250
    const page = (offset: number) => ({
      body: { nominees: Array.from({ length: 250 }, (_, i) => ({ lastName: `L${offset + i}` })), pagination: { count: 1500, ...(offset < 1250 ? { next: 'more' } : {}) } },
    });
    stub = stubFetch({
      ...nomRoutes(),
      [N]: { body: nomination({ nominees }) },
      [`${N}/1`]: (call) => page(Number(call.query.get('offset') ?? 0)),
      're:/nomination/119/1272-5/[2-8]$': { body: { nominees: [] } },
    });
    const release = stub.hold(/\/1272-5\/\d$/);
    const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-5' }));
    await waitFor(() => expect(stub.callsTo(/\/1272-5\/\d$/)).toHaveLength(6));
    await act(async () => release());
    await waitFor(() => expect(result.current.nominees).toHaveLength(8));
    expect(result.current.nominees[0]!.people).toHaveLength(1500);
    expect(result.current.nominees.map((p) => p.title)).toEqual(nominees.map((p) => p.positionTitle));
  });

  test('a position with more names than are read says it was cut off', async () => {
    stub = stubFetch({
      ...nomRoutes(),
      [N]: { body: nomination({ nominees: [{ ordinal: 1 }] }) },
      // every page says there is another
      [`${N}/1`]: { body: { nominees: [{ lastName: 'West' }], pagination: { next: 'more' } } },
    });
    const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-5' }));
    await waitFor(() => expect(result.current.nominees).toHaveLength(1), { timeout: 15_000 });
    expect(result.current.nominees[0]).toMatchObject({ cut: true });
    expect(result.current.nominees[0]!.people).toHaveLength(40);
  });

  test('failed committees and hearings are named, and each is tried again alone', async () => {
    const boom = { status: 500, body: { error: 'boom' } };
    stub = stubFetch({ ...nomRoutes(), [`${N}/committees`]: boom, [`${N}/hearings`]: boom });
    const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-5' }));
    expect(result.current.failures).toEqual([]);
    await waitFor(() => expect(result.current.failures.map((f) => f.title)).toEqual(['Committees', 'Hearings']));
    const before = stub.callsTo(`${N}/hearings`).length;
    stub.restore();
    stub = stubFetch(nomRoutes());
    await act(async () => result.current.failures[0]!.retry());
    await waitFor(() => expect(result.current.m?.linked[0]?.items).toHaveLength(1));
    expect(result.current.failures.map((f) => f.title)).toEqual(['Hearings']);
    expect(stub.callsTo(`${N}/hearings`).length).toBeLessThanOrEqual(before);
    expect(stub.callsTo(`${N}/hearings`)).toHaveLength(0);
  });

  test('a list the API does not have (404) is no list, not a failure', async () => {
    const gone = { status: 404, body: { error: 'none' } };
    stub = stubFetch({ ...nomRoutes(), [`${N}/committees`]: gone, [`${N}/hearings`]: gone });
    const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-5' }));
    await waitFor(() => expect(stub.callsTo(`${N}/committees`)).toHaveLength(1));
    await waitFor(() => expect(result.current.page).toBeTruthy());
    await act(async () => new Promise((r) => setTimeout(r, 20)));
    expect(result.current.failures).toEqual([]);
  });

  test('refresh refetches the nomination, committees and hearings', async () => {
    stub = stubFetch(nomRoutes());
    const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-5' }));
    await waitFor(() => expect(result.current.m?.linked[0]?.items).toHaveLength(1));
    await waitFor(() => expect(result.current.nominees).toHaveLength(2));
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(N)).toHaveLength(2));
    await waitFor(() => expect(stub.callsTo(`${N}/hearings`)).toHaveLength(2));
    expect(result.current.refreshing).toBe(false);
  });
});

const T = '/api/cg/treaty/118/5';
const treaty = (over: object = {}) => ({
  treaty: [
    {
      titles: [{ titleType: 'Formal Title', title: 'The Formal Title' }, { titleType: 'Short Title', title: 'The Short' }],
      transmittedDate: '2023-01-05',
      congressConsidered: 118,
      topic: 'Trade',
      oldNumberDisplayName: 'Ex. A',
      countriesParties: [{ name: 'France' }, { name: 'Spain' }],
      actions: { count: 3 },
      parts: { count: 2, urls: ['https://api.congress.gov/v3/treaty/118/5/A?format=json', 'https://api.congress.gov/v3/treaty/118/5/B?format=json', 'https://x/none'] },
      indexTerms: [{ name: 'Tax' }, {}],
      resolutionText: '<p>Resolved</p>'.repeat(100),
      relatedDocs: [
        { citation: 'S. Rept. 1', title: 'Report', url: 'https://api.congress.gov/v3/committee-report/118/srpt/1?format=json' },
        { name: 'Doc', url: 'https://api.congress.gov/v3/bill/118/s/1?format=json' },
        {},
      ],
      ...over,
    },
  ],
});
const tRoutes = () => ({
  [T]: { body: treaty() },
  [`${T}/actions`]: {
    body: {
      actions: [
        { actionDate: '2023-02-01', text: 'Referred to the Committee on Foreign Relations.' },
        { actionDate: '2023-03-01', text: 'Reported by Senator Smith. Record Vote Number: 12.' },
        { actionDate: '2023-03-02' },
        { actionDate: '2023-03-03', text: 'Motion. Record Vote Number: 13.' },
        { actionDate: '2023-04-01', text: 'Resolution of advice and consent to ratification agreed to.' },
      ],
    },
  },
  [`${T}/committees`]: { body: { treatyCommittees: [{ name: 'Foreign Relations', url: 'https://api.congress.gov/v3/committee/senate/ssfr00?format=json' }, {}] } },
});

describe('useTreaty', () => {
  test('failed committees are named and tried again', async () => {
    const C = '/api/cg/treaty/119/9/committees';
    stub = stubFetch({ '/api/cg/treaty/119/9': { body: { treaty: [{ number: 9 }] } }, [C]: { status: 500, body: { error: 'boom' } } });
    const { result } = renderHookWithStore(() => useTreaty({ congress: 119, number: 9 }));
    await waitFor(() => expect(result.current.failures.map((f) => f.title)).toEqual(['Committees']));
    await act(async () => result.current.failures[0]!.retry());
    await waitFor(() => expect(stub.callsTo(C)).toHaveLength(2));
  });

  test('whole document: the parts switcher, the texts and the linked records', async () => {
    stub = stubFetch(tRoutes());
    const { result } = renderHookWithStore(() => useTreaty({ congress: 118, number: 5 }));
    expect(result.current.name).toBe('Treaty Doc. 118-5');
    expect(result.current.m).toBeUndefined();
    await waitFor(() => expect(result.current.m).toBeTruthy());
    await waitFor(() => expect(result.current.refs).toHaveLength(2));
    await waitFor(() => expect(result.current.m?.linked[0]?.items).toHaveLength(1));
    const m = result.current.m!;
    expect(m.formal).toBe('The Formal Title');
    expect(m.parts.map((p) => [p.key, p.label, p.current])).toEqual([['', 'Whole document', true], ['A', 'Part A', false], ['B', 'Part B', false]]);
    expect(m.parts[1]?.href).toBe('/treaty/118/5/A');
    expect(m.indexTerms).toEqual(['Tax', '']);
    expect(m.resolutionLong).toBe(true);
    expect(m.actionsCongress).toBe(118);
    expect(m.linked.map((g) => g.section)).toEqual(['Committees', 'Reports', 'Related documents']);
    expect(m.linked[1]?.items).toHaveLength(1);
    expect(m.linked[2]?.items.map((i) => i.label)).toEqual(['Doc', 'Document']);
    expect(m.apiPath).toBe('treaty/118/5');
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(T)).toHaveLength(2));
  });

  test('a part (suffix) loads the partition; refresh also refetches the whole document', async () => {
    stub = stubFetch({
      ...tRoutes(),
      [`${T}/A`]: { body: treaty({ inForceDate: '2024-01-01', resolutionText: 'short', titles: [{ titleType: 'Short Title', title: 'Same' }, { titleType: 'Formal', title: 'Same' }] }) },
      [`${T}/A/actions`]: { body: { actions: [{ actionDate: '2023-02-01', text: 'Referred.' }] } },
    });
    const { result } = renderHookWithStore(() => useTreaty({ congress: 118, number: 5, suffix: 'A' }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    await waitFor(() => expect(result.current.m?.parts).toHaveLength(3));
    const m = result.current.m!;
    expect(result.current.name).toBe('Treaty Doc. 118-5A');
    expect(m.formal).toBeNull();
    expect(m.resolutionLong).toBe(false);
    expect(m.parts.find((p) => p.current)?.key).toBe('A');
    expect(m.apiPath).toBe('treaty/118/5/A');
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(`${T}/A`)).toHaveLength(2));
    await waitFor(() => expect(stub.callsTo(T).length).toBeGreaterThan(1));
  });

  test('a sparse treaty has no parts, resolution or terms', async () => {
    stub = stubFetch({
      '/api/cg/treaty/117/9': { body: treaty({ actions: undefined, parts: undefined, titles: undefined, congressConsidered: undefined, indexTerms: undefined, relatedDocs: undefined, resolutionText: undefined }) },
      '/api/cg/treaty/117/9/committees': { body: {} },
    });
    const { result } = renderHookWithStore(() => useTreaty({ congress: 117, number: 9 }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    const m = result.current.m!;
    expect(m.formal).toBeNull();
    expect(m.parts).toEqual([]);
    expect(m.indexTerms).toEqual([]);
    expect(m.resolution).toBeNull();
    expect(m.actionsCongress).toBe(117);
  });

  test('errors leave no model', async () => {
    stub = stubFetch({ [T]: { status: 500, body: { error: 'x' } } });
    const { result } = renderHookWithStore(() => useTreaty({ congress: 118, number: 5 }));
    await waitFor(() => expect(result.current.q.error).toBeTruthy());
    expect(result.current.m).toBeUndefined();
  });
});

describe('useNomination after a refresh that partly fails', () => {
  test('a position keeps the names read before, and a list of committees is told of with what is kept', async () => {
    const names = (first: string) => ({ body: { nominees: [{ firstName: first }] } });
    stub = stubFetch({ ...nomRoutes(), [`${N}/1`]: names('Jane'), [`${N}/2`]: { status: 500, body: { error: 'x' } } });
    const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-5' }));
    await waitFor(() => expect(result.current.nominees).toHaveLength(2));
    await waitFor(() => expect(result.current.m!.linked[0]!.items).toHaveLength(1));
    const down = { status: 500, body: { error: 'down' } };
    stub.set({ [`${N}/1`]: down, [`${N}/committees`]: down });
    act(() => {
      result.current.positions.retry!();
      result.current.refresh();
    });
    await waitFor(() => expect(result.current.nominees[0]!.failed).toBe(true));
    expect(result.current.nominees[0]!.people.map((p) => p.name)).toEqual(['Jane']);
    expect(result.current.nominees[1]).toMatchObject({ failed: true, people: [] });
    await waitFor(() => expect(result.current.failures).toMatchObject([{ title: 'Committees', kept: true }]));
  });
});

test('a position of 1,000 or more says its number with a comma', async () => {
  stub = stubFetch({ ...nomRoutes(), [N]: { body: nomination({ nominees: [{ ordinal: 1, nomineeCount: 5000 }] }) } });
  const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-5' }));
  await waitFor(() => expect(result.current.nominees).toHaveLength(1));
  expect(result.current.nominees[0]!.sub).toBe('5,000 nominees');
});
