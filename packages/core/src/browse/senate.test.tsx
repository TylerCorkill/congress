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
  [`${N}/1`]: { body: { nominees: [{ prefix: 'Hon.', firstName: 'Jane', middleName: 'Q', lastName: 'Roe', suffix: 'Jr.', state: 'OH', effectiveDate: '2025-03-02', predecessorName: 'John Doe' }, { firstName: 'Solo' }, { firstName: 'Far', state: 'ZZ' }] } },
  [`${N}/2`]: { status: 500, body: { error: 'x' } },
});

describe('useNomination', () => {
  test('model, progress steps, votes, nominees and linked records', async () => {
    stub = stubFetch(nomRoutes());
    const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-5' }));
    expect(result.current.m).toBeUndefined();
    await waitFor(() => expect(result.current.m).toBeTruthy());
    await waitFor(() => expect(result.current.refs.length).toBe(3));
    await waitFor(() => expect(result.current.nominees).toHaveLength(2));
    await waitFor(() => expect(result.current.m?.linked[1]?.items).toHaveLength(2));
    await waitFor(() => expect(result.current.m?.linked[2]?.items).toHaveLength(4));
    const m = result.current.m!;
    expect(m.status).toEqual({ label: 'Confirmed', tone: 'law' });
    expect(m.privileged).toBe(true);
    expect(m.eyebrow).toBe('PN1272-5 · 119th Congress · Civilian');
    expect(m.title).toBe('Jane Roe, of Ohio, to be a Judge');
    expect(m.site).toBe('https://www.congress.gov/nomination/119th-congress/1272');
    expect(m.steps.map((s) => [s.label, s.done])).toEqual([['Received', true], ['In committee', true], ['Hearing', true], ['Reported', true], ['Confirmed', true]]);
    expect(m.steps[0]?.date).toBeTruthy();
    expect(m.steps.at(-1)?.final).toBe(true);
    expect(m.facts.find((f) => f.k === 'Referred to')?.v).toBe('Judiciary');
    expect(m.linked[0]?.items.map((i) => i.label)).toEqual(['Record vote 275 · Mar 3, 2025', expect.stringContaining('Record vote 274'), expect.stringContaining('Record vote 270')]);
    expect(m.linked[0]?.items[2]?.label).toContain('cloture');
    expect(m.linked[0]?.items[1]?.label).toContain('confirmation');
    expect(result.current.refs.map((r) => r.roll)).toEqual([275, 274, 270]);
    expect(m.linked[2]?.items.map((i) => i.href)).toEqual(['/hearing/119/senate/50', '/hearing/119/senate/60', '/hearing/119/senate/70', null]);
    expect(m.linked[2]?.items[0]?.label).toContain('part 2');
    expect(m.apiPath).toBe('nomination/119/1272-5');
    expect(result.current.votesTitle).toBe('Confirmation votes');
    expect(result.current.votesNote).toContain('Record Vote Number');
    expect(result.current.nominees[0]).toEqual({
      title: 'Judge',
      failed: false,
      sub: 'Court · 2 nominees',
      people: [
        { name: 'Hon. Jane Q Roe Jr.', where: 'Ohio · effective Mar 2, 2025', vice: 'Vice John Doe' },
        { name: 'Solo', where: '', vice: '' },
        { name: 'Far', where: 'ZZ', vice: '' },
      ],
    });
    expect(result.current.nominees[1]).toEqual({ title: 'Position', sub: '', people: [], failed: true });
  });

  test('a withdrawn military nomination halts the strip at the next stage', async () => {
    stub = stubFetch({
      [N]: { body: nomination({ latestAction: { actionDate: '2025-02-01', text: 'Withdrawn by the President.' }, nominationType: { isMilitary: true }, isPrivileged: undefined, description: undefined, nominees: undefined, committees: undefined, actions: { count: 1 }, receivedDate: undefined, authorityDate: undefined }) },
      [`${N}/actions`]: { body: { actions: [{ actionDate: '2025-01-10', text: 'Received in the Senate and referred to the Committee on the Judiciary.' }, { actionDate: '2025-01-10', text: 'Received in the Senate and referred to the Committee on the Judiciary.' }] } },
      [`${N}/hearings`]: { body: {} },
    });
    const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-5' }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    await waitFor(() => expect(result.current.actions.data).toBeTruthy());
    const m = result.current.m!;
    expect(m.eyebrow).toBe('PN1272-5 · 119th Congress · Military');
    expect(m.status.label).toBe('Withdrawn');
    expect(m.steps.find((s) => s.halted)?.label).toBe('Withdrawn');
    expect(m.privileged).toBe(false);
    expect(m.title).toBe('PN1272-5');
    expect(m.steps[0]?.date).toBeFalsy();
    expect(result.current.votesTitle).toBe('Confirmation vote');
    expect(result.current.nominees).toEqual([]);
    expect(stub.callsTo(`${N}/committees`)).toHaveLength(0);
  });

  test('a bare nomination with no action list uses its latest action', async () => {
    stub = stubFetch({ [N]: { body: { nomination: { number: 1272 } } }, [`${N}/hearings`]: { body: {} } });
    const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-5' }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    expect(result.current.m?.title).toBe('');
    expect(result.current.m?.crumbs.at(-1)).toEqual(['PN1272-5', null]);
    expect(result.current.m?.steps[0]).toMatchObject({ done: false });
    expect(result.current.m?.status.label).toBe('In committee');
    expect(result.current.m?.facts.find((f) => f.k === 'Latest action')?.v).toBeFalsy();
  });

  test('refresh refetches the nomination, committees and hearings', async () => {
    stub = stubFetch(nomRoutes());
    const { result } = renderHookWithStore(() => useNomination({ congress: 119, id: '1272-5' }));
    await waitFor(() => expect(result.current.m?.linked[1]?.items).toHaveLength(2));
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
  test('whole document: steps, status, parts switcher, linked records', async () => {
    stub = stubFetch(tRoutes());
    const { result } = renderHookWithStore(() => useTreaty({ congress: 118, number: 5 }));
    expect(result.current.name).toBe('Treaty Doc. 118-5');
    expect(result.current.m).toBeUndefined();
    await waitFor(() => expect(result.current.m).toBeTruthy());
    await waitFor(() => expect(result.current.refs).toHaveLength(2));
    await waitFor(() => expect(result.current.m?.linked[1]?.items).toHaveLength(2));
    const m = result.current.m!;
    expect(m.title).toBe('The Short');
    expect(m.formal).toBe('The Formal Title');
    expect(m.status).toEqual({ label: 'Ratification agreed', tone: 'passed' });
    expect(m.steps.map((s) => s.label)).toEqual(['Transmitted', 'In committee', 'Reported', 'Resolution agreed', 'In force']);
    expect(m.steps.slice(0, 4).every((s) => s.done)).toBe(true);
    expect(m.steps.at(-1)).toMatchObject({ done: false, final: true });
    expect(m.sub).toBe('Parties: France, Spain · Topic: Trade');
    expect(m.parts.map((p) => [p.key, p.label, p.current])).toEqual([['', 'Whole document', true], ['A', 'Part A', false], ['B', 'Part B', false]]);
    expect(m.parts[1]?.href).toBe('/treaty/118/5/A');
    expect(m.indexTerms).toEqual(['Tax', '']);
    expect(m.resolutionLong).toBe(true);
    expect(m.actionsCongress).toBe(118);
    expect(m.facts.find((f) => f.k === 'Former number')?.v).toBe('Ex. A');
    expect(m.linked[0]?.items[0]?.label).toContain('Record vote 13');
    expect(m.linked[2]?.items).toHaveLength(1);
    expect(m.linked[3]?.items.map((i) => i.label)).toEqual(['Doc', 'Document']);
    expect(m.apiPath).toBe('treaty/118/5');
    expect(result.current.votesTitle).toBe('Votes');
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
    expect(m.status).toEqual({ label: 'In force', tone: 'law' });
    expect(m.formal).toBeNull();
    expect(m.resolutionLong).toBe(false);
    expect(m.parts.find((p) => p.current)?.key).toBe('A');
    expect(m.apiPath).toBe('treaty/118/5/A');
    expect(m.steps.at(-1)?.done).toBe(true);
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo(`${T}/A`)).toHaveLength(2));
    await waitFor(() => expect(stub.callsTo(T).length).toBeGreaterThan(1));
  });

  test.each([
    ['Returned to the President.', 'Returned'],
    ['Withdrawn by the President.', 'Withdrawn'],
  ])('a treaty whose latest action is "%s"', async (text, label) => {
    stub = stubFetch({
      '/api/cg/treaty/117/9': { body: treaty({ actions: { count: 1 }, parts: undefined, titles: undefined, topic: undefined, countriesParties: undefined, congressConsidered: undefined, transmittedDate: undefined, indexTerms: undefined, relatedDocs: undefined, resolutionText: undefined, oldNumberDisplayName: undefined }) },
      '/api/cg/treaty/117/9/actions': { body: { actions: [{ actionDate: '2023-04-01', text }, { actionDate: '2023-01-01', text: 'Referred.' }] } },
      '/api/cg/treaty/117/9/committees': { body: {} },
    });
    const { result } = renderHookWithStore(() => useTreaty({ congress: 117, number: 9 }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    await waitFor(() => expect(result.current.m?.status.label).toBe(label));
    const m = result.current.m!;
    expect(m.title).toBe('Treaty Doc. 117-9');
    expect(m.sub).toBe('');
    expect(m.parts).toEqual([]);
    expect(m.steps.some((s) => s.halted)).toBe(true);
    expect(m.resolution).toBeNull();
    expect(m.actionsCongress).toBe(117);
  });

  test('"Reported" and "In committee" statuses; topic as the title', async () => {
    stub = stubFetch({
      '/api/cg/treaty/116/2': { body: treaty({ titles: undefined, actions: { count: 1 } }) },
      '/api/cg/treaty/116/2/actions': { body: { actions: [{ actionDate: '2023-03-01', text: 'Reported by committee.' }] } },
      '/api/cg/treaty/116/2/committees': { body: {} },
      '/api/cg/treaty/116/3': { body: treaty({ titles: undefined, actions: undefined, topic: undefined }) },
      '/api/cg/treaty/116/3/committees': { body: {} },
    });
    const a = renderHookWithStore(() => useTreaty({ congress: 116, number: 2 }));
    await waitFor(() => expect(a.result.current.m?.status.label).toBe('Reported'));
    expect(a.result.current.m?.title).toBe('Trade');
    const b = renderHookWithStore(() => useTreaty({ congress: 116, number: 3 }));
    await waitFor(() => expect(b.result.current.m).toBeTruthy());
    expect(b.result.current.m?.status.label).toBe('In committee');
    expect(b.result.current.m?.title).toBe('Treaty Doc. 116-3');
  });

  test('errors leave no model', async () => {
    stub = stubFetch({ [T]: { status: 500, body: { error: 'x' } } });
    const { result } = renderHookWithStore(() => useTreaty({ congress: 118, number: 5 }));
    await waitFor(() => expect(result.current.q.error).toBeTruthy());
    expect(result.current.m).toBeUndefined();
  });
});
