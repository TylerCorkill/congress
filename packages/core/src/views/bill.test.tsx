import { afterEach, describe, expect, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { actionsEnvelope, billAction, billActionFull, billDetail, billDetailSparse, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { useBill, useBillPage, useBillSummaries, useBillTexts, type BillArg } from './bill';

let stub: FetchStub;
afterEach(() => stub?.restore());

const arg: BillArg = { congress: 119, billType: 'hr', billNumber: 1 };
const P = '/api/cg/bill/119/hr/1';

describe('useBill', () => {
  test('loading then ready; refresh forces a no-cache refetch', async () => {
    stub = stubFetch({ [P]: { body: billEnvelope() }, [`${P}/actions`]: { body: actionsEnvelope() } });
    const { result } = renderHookWithStore(() => useBill({ congress: 119, type: 'hr', number: 1 }));
    expect(result.current.status).toBe('loading');
    expect(result.current.name).toBe('H.R. 1');
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.bill?.title).toBe('One Big Beautiful Bill Act');
    expect(result.current.actions).toHaveLength(2);
    expect(result.current.refreshKey).toBe(0);
    expect(stub.callsTo(`${P}/actions`)[0]?.headers['cache-control']).toBeUndefined();
    act(() => result.current.onRefresh());
    await waitFor(() => expect(result.current.refreshKey).toBe(1));
    await waitFor(() => expect(stub.callsTo(`${P}/actions`).some((c) => c.headers['cache-control'] === 'no-cache')).toBe(true));
    // the last actions are kept while it reloads
    expect(result.current.actions).toHaveLength(2);
    await waitFor(() => expect(result.current.busy).toBe(false));
  });

  test('a failing bill is an error with its error object', async () => {
    stub = stubFetch({ [P]: { status: 500, body: { error: 'bad' } }, [`${P}/actions`]: { body: actionsEnvelope() } });
    const { result } = renderHookWithStore(() => useBill({ congress: 119, type: 'hr', number: 1 }));
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toBeTruthy();
    expect(result.current.error).not.toBe('Bill not found.');
  });

  test('failing actions are an error', async () => {
    stub = stubFetch({ [P]: { body: billEnvelope() }, [`${P}/actions`]: { status: 500, body: { error: 'bad' } } });
    const { result } = renderHookWithStore(() => useBill({ congress: 119, type: 'hr', number: 1 }));
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect((result.current.error as Error).message).toBe('bad');
  });

  test('no bill in the envelope: "Bill not found."', async () => {
    stub = stubFetch({ [P]: { body: {} }, [`${P}/actions`]: { body: actionsEnvelope() } });
    const { result } = renderHookWithStore(() => useBill({ congress: 119, type: 'hr', number: 1 }));
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error).toBe('Bill not found.');
  });

  test('walks pagination', async () => {
    stub = stubFetch({
      [`${P}/actions`]: (c) =>
        c.query.get('offset') === '0'
          ? { body: actionsEnvelope([billAction()], { pagination: { count: 2, next: 'x' } }) }
          : { body: actionsEnvelope([billActionFull()]) },
      [P]: { body: billEnvelope() },
    });
    const { result } = renderHookWithStore(() => useBill({ congress: 119, type: 'hr', number: 1 }));
    await waitFor(() => expect(result.current.actions).toHaveLength(2));
    expect(stub.callsTo(`${P}/actions`).map((c) => c.query.get('offset'))).toEqual(['0', '250']);
  });
});

const dup = billAction({ text: 'dup' });
const actions = [
  billActionFull(),
  billActionFull({ actionDate: '2025-07-05', text: 'Senate vote', recordedVotes: [{ chamber: 'Senate', congress: 119, rollNumber: 5, sessionNumber: 1, url: 'u' }, { chamber: 'House', rollNumber: 0, sessionNumber: 1 }, { chamber: 'House', rollNumber: 9, sessionNumber: 0 }] }),
  billActionFull({ actionDate: '2025-07-06', text: 'Dup vote', recordedVotes: [{ chamber: 'Senate', congress: 119, rollNumber: 5, sessionNumber: 1 }, { chamber: 'House', rollNumber: 7, sessionNumber: 2 }] }),
  dup,
  { ...dup },
  billAction({ actionDate: '2025-07-10', text: 'Became Public Law No: 119-21.', type: 'BecameLaw', actionCode: '36000' }),
];
const bill = billDetail({
  relatedBills: { count: 1, url: '' },
  committeeReports: [{ citation: 'H. Rept. 119-106', url: 'https://api.congress.gov/v3/committee-report/119/hrpt/106?format=json' }, { url: 'https://api.congress.gov/v3/committee-report/119/hrpt/107?format=json' }],
  cboCostEstimates: [{ description: 'd', pubDate: '2025-05-01T00:00:00Z', title: 'Estimate for H.R. 1', url: 'https://www.cbo.gov/publication/1' }, { url: 'https://www.cbo.gov/publication/2' }],
});

const pageRoutes = () => ({
  [`${P}/cosponsors`]: { body: { cosponsors: [{ bioguideId: 'A' }], pagination: { count: 1 } } },
  [`${P}/amendments`]: { body: { amendments: [{ number: '1' }], pagination: { count: 1 } } },
  [`${P}/committees`]: { body: { committees: [{ chamber: 'House', name: 'Ways and Means', url: 'https://api.congress.gov/v3/committee/house/hswm00?format=json' }] } },
  [`${P}/relatedbills`]: {
    body: {
      relatedBills: [
        { congress: 119, type: 'S', number: 3, relationshipDetails: [{ type: 'Identical bill' }], title: 't' },
        { congress: 118, type: 'HR', number: 4, relationshipDetails: [], title: 't' },
      ],
    },
  },
});

describe('useBillPage', () => {
  test('derives votes, steps, tabs and linked records', async () => {
    stub = stubFetch(pageRoutes());
    const { result } = renderHookWithStore(() => useBillPage({ bill, actions, arg, refreshKey: 0 }));
    const p = result.current;
    expect(p.name).toBe('H.R. 1');
    expect(p.eyebrow).toBe('H.R. 1 · 119th Congress · Public Law 119-21');
    expect(p.current).toBe('Law');
    expect(p.uniqActions).toHaveLength(5);
    expect(p.votes.map((v) => [v.chamber, v.roll])).toEqual([['House', 190], ['Senate', 5], ['House', 7]]);
    expect(p.votes[1]?.congress).toBe(119);
    expect(p.votes[2]?.congress).toBe(119);
    expect(p.sponsor?.bioguideId).toBe('A000375');
    expect(p.cosponsorCount).toBe(4);
    expect(p.amendmentCount).toBe(2);
    expect(p.tabs.map((t) => t[0])).toEqual(['actions', 'cosponsors', 'votes', 'amendments', 'summaries', 'text', 'related']);
    expect(p.steps.at(-1)).toMatchObject({ final: true, done: true });
    expect(p.siteHref).toContain('congress.gov/bill/119th-congress/house-bill/1');
    expect(p.apiPath).toBe('bill/119/hr/1');
    expect(p.crumbs[2]).toEqual(['H.R. 1', null]);
    await waitFor(() => expect(result.current.cosponsorsQ.data).toHaveLength(1));
    await waitFor(() => expect(result.current.amendmentsQ.data).toHaveLength(1));
    await waitFor(() => expect(result.current.committee?.name).toBe('Ways and Means'));
    await waitFor(() => expect(result.current.relatedQ.data).toBeTruthy());
    const l = Object.fromEntries(result.current.linked.map((g) => [g.section, g.items]));
    expect(l['Law']?.[0]).toEqual({ label: 'Public Law 119-21', href: '/?congress=119&type=law' });
    expect(l['Votes']).toHaveLength(3);
    expect(l['Committees']?.[0]?.label).toBe('House · Ways and Means');
    expect(result.current.committeeHref).toBe('/committee/house/hswm00');
    expect(l['Committee reports']?.map((i) => i.label)).toEqual(['H. Rept. 119-106', '']);
    expect(l['CBO cost estimates']?.map((i) => i.label)).toEqual(['Estimate for H.R. 1 · May 1, 2025', 'Cost estimate']);
    expect(l['Related bills']?.map((i) => i.label)).toEqual(['S. 3 · Identical bill', 'H.R. 4 (118th)']);
    expect(l['CBO cost estimates']?.[0]).toMatchObject({ external: true });
    act(() => result.current.setTab('votes'));
    expect(result.current.tab).toBe('votes');
  });

  test('a sparse bill: no laws, counts, committee or related', () => {
    stub = stubFetch({ [`${P.replace('hr', 's')}/committees`]: { body: { committees: [] } } });
    const sparse = billDetailSparse();
    const { result } = renderHookWithStore(() =>
      useBillPage({ bill: sparse, actions: [billAction({ text: 'Failed passage', type: 'Floor' }), billAction({ actionDate: '2025-02-01', text: 'Vetoed by President.', type: 'President' })], arg: { congress: 119, billType: 's', billNumber: 2 }, refreshKey: 0 }),
    );
    const p = result.current;
    expect(p.eyebrow).toBe('S. 2 · 119th Congress');
    expect(p.committeeHref).toBeNull();
    expect(p.committee).toBeUndefined();
    expect(p.sponsor).toBeUndefined();
    expect(p.tabs.map((t) => t[2])).toEqual([1 + 1, 0, 0, 0, 0, 0, 0]);
    expect(p.siteHref).toBe('https://www.congress.gov/bill/119th-congress');
    expect(p.steps[0]?.date).toBeTruthy();
    expect(p.steps.some((s) => s.halted)).toBe(true);
    expect(result.current.cosponsorsQ.loading).toBe(false);
    expect(result.current.linked.find((g) => g.section === 'Related bills')?.items).toEqual([]);
  });

  test('demo key skips cosponsors, amendments, committees and related until their tab opens', async () => {
    stub = stubFetch(pageRoutes());
    const { result } = renderHookWithStore(() => useBillPage({ bill, actions, arg, refreshKey: 0 }), { config: { demoKey: true } });
    expect(stub.calls).toHaveLength(0);
    act(() => result.current.setTab('cosponsors'));
    await waitFor(() => expect(result.current.cosponsorsQ.data).toBeTruthy());
    expect(stub.callsTo(`${P}/amendments`)).toHaveLength(0);
    act(() => result.current.setTab('amendments'));
    await waitFor(() => expect(result.current.amendmentsQ.data).toBeTruthy());
    act(() => result.current.setTab('related'));
    await waitFor(() => expect(result.current.relatedQ.data).toBeTruthy());
    expect(stub.callsTo(`${P}/committees`)).toHaveLength(0);
  });

  test('refreshKey forces no-cache for cosponsors', async () => {
    stub = stubFetch(pageRoutes());
    renderHookWithStore(() => useBillPage({ bill, actions, arg, refreshKey: 1 }));
    await waitFor(() => expect(stub.callsTo(`${P}/cosponsors`)).toHaveLength(1));
    expect(stub.callsTo(`${P}/cosponsors`)[0]?.headers['cache-control']).toBe('no-cache');
  });
});

describe('useBillSummaries / useBillTexts', () => {
  test('newest first', async () => {
    stub = stubFetch({
      [`${P}/summaries`]: { body: { summaries: [{ updateDate: '2025-01-01', text: 'a' }, { updateDate: '2025-03-01', text: 'b' }] } },
      [`${P}/text`]: { body: { textVersions: [{ date: '2025-01-01', type: 'a' }, { date: '2025-05-01', type: 'b' }, {}, {}] } },
    });
    const s = renderHookWithStore(() => useBillSummaries(arg));
    await waitFor(() => expect(s.result.current.list).toHaveLength(2));
    expect(s.result.current.list[0]?.text).toBe('b');
    const t = renderHookWithStore(() => useBillTexts(arg));
    await waitFor(() => expect(t.result.current.list).toHaveLength(4));
    expect(t.result.current.list[0]?.type).toBe('b');
  });

  test('empty while loading', () => {
    stub = stubFetch({});
    expect(renderHookWithStore(() => useBillSummaries(arg)).result.current.list).toEqual([]);
    expect(renderHookWithStore(() => useBillTexts(arg)).result.current.list).toEqual([]);
  });
});

test('choosing a bill tab sends one tab event; the open tab sends none', () => {
  stub = stubFetch(pageRoutes());
  const { result, track } = renderHookWithStore(() => useBillPage({ bill, actions, arg, refreshKey: 0 }), { config: { demoKey: true } });
  act(() => result.current.setTab('actions'));
  expect(track).not.toHaveBeenCalled();
  act(() => result.current.setTab('text'));
  act(() => result.current.setTab('text'));
  expect(track.mock.calls).toEqual([['tab', { page: 'bill', tab: 'text' }]]);
});
