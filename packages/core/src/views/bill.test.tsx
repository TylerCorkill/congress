import { afterEach, describe, expect, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { actionsEnvelope, billAction, billActionFull, billDetail, billDetailSparse, billEnvelope } from '@congress/test-utils/fixtures/bills';
import { hr11270Actions, hr11270Summary, hr11270Title, hr11270Titles, hr1Actions, roll355PartyTotals, hr11270Committees, hr11270Detail } from '@congress/test-utils/fixtures/billRecords';
import { houseVoteDetail, houseVoteEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { rollCall, voteMember } from '@congress/test-utils/fixtures/senate';
import type { BillAction, BillAmendment, BillCosponsor, BillDetail } from '@congress/api/types';
import { allActionsLabel, billActionRows, billAmendmentRows, billCosponsorView, billRelatedRows, billTextRows, shownOfLine, summaryHeading, billVotes, hasPartyVotes, otherVotesLabel, unrecordedPassage, useBill, useBillPage, useBillSummaries, useBillTexts, useBillVoteSection, useWhatItWouldDo, voteLine, voteListItem, type BillArg, type BillVoteRow, type BillTab, type BillVote } from './bill';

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
  [`${P}/committees`]: { body: { committees: [{ chamber: 'House', name: 'Ways and Means', url: 'https://api.congress.gov/v3/committee/house/hswm00?format=json' }, { chamber: 'House' }] } },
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
  test('a refresh keeps the cosponsors and amendments on screen', async () => {
    const P = '/api/cg/bill/119/hr/1';
    stub = stubFetch({
      [`${P}/cosponsors`]: { body: { cosponsors: [{ bioguideId: 'A1' }], pagination: { count: 1 } } },
      [`${P}/amendments`]: { body: { amendments: [{ number: '1' }], pagination: { count: 1 } } },
    });
    const bill = billDetail({ cosponsors: { count: 1 }, amendments: { count: 1 } });
    const { result, rerender } = renderHookWithStore((refreshKey: number) => useBillPage({ bill, actions: [], arg: { congress: 119, billType: 'hr', billNumber: 1 }, refreshKey }), { initialProps: 0 });
    await waitFor(() => expect(result.current.cosponsorsQ.data).toHaveLength(1));
    await waitFor(() => expect(result.current.amendmentsQ.data).toHaveLength(1));
    const release = stub.hold();
    rerender(1);
    for (const q of [result.current.cosponsorsQ, result.current.amendmentsQ]) expect(q).toMatchObject({ loading: false, refreshing: true, data: [expect.anything()] });
    release();
    await waitFor(() => expect(result.current.cosponsorsQ.refreshing).toBe(false));
  });

  test('?tab=votes opens the other votes; they stay open over a change of tab, until closed or another bill', () => {
    const { result, rerender } = renderHookWithStore((p: { tab?: BillTab; billNumber: number }) => useBillPage({ bill: billDetail(), actions: [], arg: { congress: 119, billType: 'hr', billNumber: p.billNumber }, refreshKey: 0, tab: p.tab, story: true }), {
      initialProps: { tab: 'votes', billNumber: 1 },
      config: { demoKey: true },
    });
    expect(result.current.votesOpen).toBe(true);
    rerender({ tab: 'amendments', billNumber: 1 });
    expect(result.current.votesOpen).toBe(true);
    act(() => result.current.setVotesOpen(false));
    rerender({ tab: 'text', billNumber: 1 });
    expect(result.current.votesOpen).toBe(false);
    act(() => result.current.setVotesOpen(true));
    rerender({ billNumber: 2 });
    expect(result.current.votesOpen).toBe(false);
  });
  test('derives votes, steps, tabs and linked records', async () => {
    stub = stubFetch(pageRoutes());
    const { result } = renderHookWithStore(() => useBillPage({ bill, actions, arg, refreshKey: 0 }));
    const p = result.current;
    expect(p.name).toBe('H.R. 1');
    expect(p.current).toBe('Law');
    expect(p.status).toMatchObject({ plain: true, text: expect.stringContaining('It became law') });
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
    await waitFor(() => expect(result.current.cosponsorsQ.data).toHaveLength(1));
    await waitFor(() => expect(result.current.amendmentsQ.data).toHaveLength(1));
    await waitFor(() => expect(result.current.facts.find((f) => f.label === 'Committee')).toMatchObject({ value: 'Ways and Means', href: '/committee/house/hswm00' }));
    await waitFor(() => expect(result.current.relatedQ.data).toBeTruthy());
    const l = Object.fromEntries(result.current.records.map((g) => [g.section, g.items]));
    // the one with no name is left out
    expect(l['Committees']?.map((c) => c.label)).toEqual(['House · Ways and Means']);
    expect(l['Committee reports']?.map((i) => i.label)).toEqual(['H. Rept. 119-106']);
    expect(l['CBO cost estimates']?.map((i) => i.label)).toEqual(['Estimate for H.R. 1 · May 1, 2025', 'Cost estimate']);
    expect(l['Related bills']?.map((i) => i.label)).toEqual(['S. 3 · Identical bill', 'H.R. 4 (118th)']);
    expect(l['CBO cost estimates']?.[0]).toMatchObject({ external: true });
    expect(result.current.tab).toBe('actions');
    // The status sentence asks for nothing of its own.
    expect([...new Set(stub.calls.map((c) => c.path))].sort()).toEqual([`${P}/amendments`, `${P}/committees`, `${P}/cosponsors`, `${P}/relatedbills`]);
  });

  test('a sparse bill: no laws, counts, committee or related', () => {
    stub = stubFetch({ [`${P.replace('hr', 's')}/committees`]: { body: { committees: [] } } });
    const sparse = billDetailSparse();
    const { result } = renderHookWithStore(() =>
      useBillPage({ bill: sparse, actions: [billAction({ text: 'Failed passage', type: 'Floor' }), billAction({ actionDate: '2025-02-01', text: 'Vetoed by President.', type: 'President' })], arg: { congress: 119, billType: 's', billNumber: 2 }, refreshKey: 0 }),
    );
    const p = result.current;
    expect(p.sponsor).toBeUndefined();
    expect(p.tabs.map((t) => t[2])).toEqual([1 + 1, 0, 0, 0, 0, 0, 0]);
    expect(p.siteHref).toBe('https://www.congress.gov/bill/119th-congress');
    expect(p.steps[0]?.date).toBeTruthy();
    expect(p.steps.some((s) => s.halted)).toBe(true);
    expect(result.current.cosponsorsQ.loading).toBe(false);
    expect(result.current.records.find((g) => g.section === 'Related bills')).toBeUndefined();
  });

  test('demo key skips cosponsors, amendments, committees and related until their tab opens', async () => {
    stub = stubFetch(pageRoutes());
    let tab: BillTab | undefined;
    const { result, rerender } = renderHookWithStore(() => useBillPage({ bill, actions, arg, refreshKey: 0, tab }), { config: { demoKey: true } });
    const open = (t: BillTab) => {
      tab = t;
      rerender();
    };
    expect(stub.calls).toHaveLength(0);
    open('cosponsors');
    await waitFor(() => expect(result.current.cosponsorsQ.data).toBeTruthy());
    expect(stub.callsTo(`${P}/amendments`)).toHaveLength(0);
    open('amendments');
    await waitFor(() => expect(result.current.amendmentsQ.data).toBeTruthy());
    open('related');
    await waitFor(() => expect(result.current.relatedQ.data).toBeTruthy());
    expect(stub.callsTo(`${P}/committees`)).toHaveLength(0);
  });

  test('the tab is the address: its own for each, nothing for the default, changed without scrolling', () => {
    stub = stubFetch(pageRoutes());
    const { result, navigator } = renderHookWithStore(() => useBillPage({ bill, actions, arg, refreshKey: 0, tab: 'text' }));
    expect(result.current.tab).toBe('text');
    expect(result.current.tabHref('actions')).toBe('/bill/119/hr/1');
    expect(result.current.tabHref('related')).toBe('/bill/119/hr/1?tab=related');
    act(() => result.current.setTab('text'));
    expect(navigator.push).not.toHaveBeenCalled();
    act(() => result.current.setTab('votes'));
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/119/hr/1?tab=votes', { scroll: false });
    act(() => result.current.setTab('actions'));
    expect(navigator.push).toHaveBeenLastCalledWith('/bill/119/hr/1', { scroll: false });
  });

  test("a view's default tab is the one left out of the address", () => {
    stub = stubFetch(pageRoutes());
    const { result } = renderHookWithStore(() => useBillPage({ bill, actions, arg, refreshKey: 0, story: true }));
    expect(result.current.tab).toBe('cosponsors');
    expect(result.current.tabHref('cosponsors')).toBe('/bill/119/hr/1');
    expect(result.current.tabHref('actions')).toBe('/bill/119/hr/1?tab=actions');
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

const farm = billDetail({ title: hr11270Title, summaries: { count: 1, url: '' } });
const farmArg: BillArg = { congress: 119, billType: 'hr', billNumber: 11270 };
const F = '/api/cg/bill/119/hr/11270';
const summaries = (list: unknown[] = [hr11270Summary]) => ({ body: { summaries: list } });
const titles = (list: unknown[] = hr11270Titles) => ({ body: { titles: list } });
const fail = { status: 500, body: { error: 'bad' } };

describe('useWhatItWouldDo', () => {
  const render = (bill = farm, config?: { demoKey: boolean }) => renderHookWithStore((key: number) => useWhatItWouldDo(bill, farmArg, key), { initialProps: 0, ...(config ? { config } : {}) });

  test.each([
    ['summary', farm, `${F}/summaries`, summaries()],
    ['official title', { ...farm, summaries: undefined }, `${F}/titles`, titles()],
  ] as const)('a %s that cannot be read again stays, with a way to ask for it alone', async (_name, bill, path, ok) => {
    stub = stubFetch({ [path]: ok });
    const { result, rerender } = render(bill);
    await waitFor(() => expect(result.current.status).toBe('ready'));
    const text = result.current.text;
    stub.set({ [path]: fail });
    rerender(1);
    await waitFor(() => expect(result.current.refreshError).toBeTruthy());
    expect(result.current).toMatchObject({ status: 'ready', text });
    stub.set({ [path]: ok });
    act(() => result.current.retry!());
    await waitFor(() => expect(result.current.refreshError).toBeUndefined());
  });

  test('the newest summary; titles are not asked for', async () => {
    stub = stubFetch({ [`${F}/summaries`]: summaries([{ updateDate: '2000-01-01', text: '<p>Old.</p>' }, hr11270Summary]) });
    const { result, rerender } = render();
    expect(result.current).toEqual({ status: 'loading', more: false });
    await waitFor(() => expect(result.current.status).toBe('ready'));
    expect(result.current.source).toBe('crs');
    expect(result.current.text).toMatch(/^This bill/);
    expect(result.current.more).toBe(true);
    expect(stub.callsTo(`${F}/titles`)).toHaveLength(0);
    rerender(1);
    await waitFor(() => expect(stub.callsTo(`${F}/summaries`)).toHaveLength(2));
    expect(stub.callsTo(`${F}/summaries`)[1]?.headers['cache-control']).toBe('no-cache');
  });

  test('a short one of several still links to the rest', async () => {
    stub = stubFetch({ [`${F}/summaries`]: summaries([{ updateDate: '2025-01-01', text: '<p>New.</p>' }, { text: '<p>Older.</p>' }]) });
    const { result } = render();
    await waitFor(() => expect(result.current).toEqual({ status: 'ready', source: 'crs', text: 'New.', more: true }));
  });

  test('no summary: the official title, without asking for summaries', async () => {
    stub = stubFetch({ [`${F}/titles`]: titles() });
    const { result } = render({ ...farm, summaries: undefined });
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.source).toBe('official-title'));
    expect(result.current.text).toMatch(/^To provide for the reform/);
    expect(stub.callsTo(`${F}/summaries`)).toHaveLength(0);
  });

  test('an empty summary list falls to the titles too', async () => {
    stub = stubFetch({ [`${F}/summaries`]: summaries([{ updateDate: '2025-01-01' }]), [`${F}/titles`]: titles() });
    const { result } = render();
    await waitFor(() => expect(result.current.source).toBe('official-title'));
  });

  test('left out when the title is already the official one, or there is none', async () => {
    stub = stubFetch({ [`${F}/titles`]: titles([{ titleType: 'Official Title as Introduced', title: 'to  do a thing' }]) });
    const same = render({ ...farm, title: 'To do a thing.', summaries: undefined });
    await waitFor(() => expect(same.result.current).toEqual({ status: 'none', more: false }));
    stub.restore();
    stub = stubFetch({ [`${F}/titles`]: titles([]) });
    const none = render({ ...farm, title: undefined as unknown as string, summaries: undefined });
    await waitFor(() => expect(none.result.current.status).toBe('none'));
    stub.restore();
    stub = stubFetch({ [`${F}/titles`]: titles() });
    const untitled = render({ ...farm, title: undefined as unknown as string, summaries: undefined });
    await waitFor(() => expect(untitled.result.current.source).toBe('official-title'));
  });

  test('titles that fail give the page title; with no title either, nothing', async () => {
    stub = stubFetch({ [`${F}/titles`]: fail });
    const { result } = render({ ...farm, summaries: undefined });
    await waitFor(() => expect(result.current).toEqual({ status: 'ready', source: 'display-title', text: hr11270Title, more: false }));
    const untitled = render({ ...farm, title: '', summaries: undefined });
    await waitFor(() => expect(untitled.result.current.status).toBe('none'));
  });

  test('summaries that fail are this section\'s error', async () => {
    stub = stubFetch({ [`${F}/summaries`]: fail });
    const { result } = render();
    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(result.current.error?.message).toBe('bad');
    expect(stub.callsTo(`${F}/titles`)).toHaveLength(0);
  });

  test('the DEMO_KEY leaves it out and makes no requests', () => {
    stub = stubFetch({});
    const { result, rerender } = render(farm, { demoKey: true });
    rerender(1);
    expect(result.current).toEqual({ status: 'none', more: false });
    expect(stub.calls).toHaveLength(0);
  });
});

const HOUSE = '/api/cg/house-vote/119/2/355';
const house355 = () => ({ body: houseVoteEnvelope(houseVoteDetail({ voteQuestion: 'On Passage', result: 'Passed', votePartyTotal: roll355PartyTotals })) });
const votesOf = (list: unknown[]) => billVotes(list as BillAction[], 119);
const houseOnly = votesOf(hr11270Actions.filter((a) => a.actionDate <= '2026-12-11'));

describe('useBillVoteSection', () => {
  const render = (votes: BillVote[], config?: { demoKey: boolean }) =>
    renderHookWithStore((p: { open: boolean; key: number }) => useBillVoteSection(votes, p.open, p.key), { initialProps: { open: false, key: 0 }, ...(config ? { config } : {}) });

  test('H.R. 11270 on December 11: House roll 355, 376 to 43, and how each party voted', async () => {
    stub = stubFetch({ [HOUSE]: house355() });
    const { result } = render(houseOnly);
    expect(result.current.chosen?.status).toBe('loading');
    await waitFor(() => expect(result.current.chosen?.status).toBe('ready'));
    expect(result.current.chosen).toMatchObject({
      number: 'House vote 355',
      href: '/house-vote/119/2/355',
      date: 'Dec 11, 2026',
      question: 'On passage',
      result: 'Passed',
      yes: 376,
      no: 43,
      splitSentence: expect.stringContaining('Every Democrat who voted said yes.'),
    });
    expect(result.current.chosen?.splitSentence?.replace(/\u00a0/g, ' ')).toBe('Every Democrat who voted said yes. One in five Republicans who voted said no.');
    expect(result.current.chosen?.parties?.map((p) => p.party)).toEqual(['D', 'I', 'R']);
    expect(result.current.others).toEqual([]);
  });

  test('the others are asked for only once opened; Senate votes are counted from their members', async () => {
    const senate = (roll: number) => ({
      body: rollCall({ question: 'On Cloture Motion', questionShort: roll === 315 ? undefined : 'On the Cloture Motion', resultShort: roll === 315 ? undefined : 'Agreed to', members: [voteMember({ party: 'D', vote: 'Yes' }), voteMember({ party: 'R', vote: 'No' })] }),
    });
    stub = stubFetch({ [HOUSE]: house355(), '/api/vote/senate/119/2/317': senate(317), '/api/vote/senate/119/2/315': senate(315), '/api/vote/senate/119/2/307': senate(307) });
    const { result, rerender } = render(votesOf(hr11270Actions));
    await waitFor(() => expect(result.current.chosen?.status).toBe('ready'));
    expect(result.current.chosen).toMatchObject({ number: 'Senate vote 317', href: '/vote/senate/119/2/317', yes: 1, no: 1 });
    expect(result.current.others.map((v) => v.status)).toEqual(['loading', 'loading', 'loading']);
    expect(stub.calls).toHaveLength(1);
    rerender({ open: true, key: 0 });
    await waitFor(() => expect(result.current.others.every((v) => v.status === 'ready')).toBe(true));
    expect(result.current.others.map((v) => v.number)).toEqual(['Senate vote 315', 'Senate vote 307', 'House vote 355']);
    expect(result.current.others[1]).toMatchObject({ question: 'On the cloture motion', result: expect.any(String) });
  });

  test('H.R. 1: 22 others and no request for them until opened', async () => {
    stub = stubFetch({ '/api/cg/house-vote/119/1/190': house355() });
    const { result } = render(votesOf(hr1Actions));
    await waitFor(() => expect(result.current.chosen?.status).toBe('ready'));
    expect(result.current.others).toHaveLength(22);
    expect(stub.calls).toHaveLength(1);
  });

  test('a House roll call that fails: the sentence and the official link; a refresh tries again', async () => {
    let ok = false;
    stub = stubFetch({ [HOUSE]: () => (ok ? house355() : fail) });
    const { result, rerender } = render(houseOnly);
    await waitFor(() => expect(result.current.chosen?.status).toBe('error'));
    expect(result.current.chosen).toMatchObject({ failedText: 'The roll call could not be loaded.', officialHref: 'https://clerk.house.gov/evs/2026/roll355.xml', href: '/house-vote/119/2/355' });
    ok = true;
    rerender({ open: false, key: 1 });
    await waitFor(() => expect(result.current.chosen?.status).toBe('ready'));
  });

  test('an answer with no vote, on a vote with no link, label or date', async () => {
    stub = stubFetch({ [HOUSE]: { body: {} } });
    const bare: BillVote = { chamber: 'House', congress: 119, session: 2, roll: 355, time: '', deciding: false };
    const { result } = render([bare]);
    await waitFor(() => expect(result.current.chosen?.status).toBe('error'));
    expect(result.current.chosen).not.toHaveProperty('officialHref');
    expect(result.current.chosen).toMatchObject({ label: '', date: '' });
  });

  test('an amendment vote with a sparse detail names the amendment', async () => {
    stub = stubFetch({ [HOUSE]: { body: houseVoteEnvelope({ amendmentType: 'HAMDT', amendmentNumber: '12' }) } });
    const { result } = render(houseOnly);
    await waitFor(() => expect(result.current.chosen?.status).toBe('ready'));
    expect(result.current.chosen).toMatchObject({ question: '', result: '', yes: 0, no: 0, splitSentence: '' });
  });

  test('a trial vote says what a yes means', async () => {
    stub = stubFetch({ '/api/vote/senate/119/2/1': { body: rollCall({ resultShort: 'Not Guilty', members: [voteMember({ party: 'D', vote: 'Yes' })] }) } });
    const { result } = render([{ chamber: 'Senate', congress: 119, session: 2, roll: 1, time: '', deciding: false }]);
    await waitFor(() => expect(result.current.chosen?.splitSentence).toContain('A yes is a vote of guilty.'));
  });

  test('no votes: nothing to show; the DEMO_KEY gives links and no requests', () => {
    stub = stubFetch({});
    expect(render([]).result.current).toEqual({ chosen: undefined, others: [], chart: { rows: [], keys: [], loading: false } });
    const { result, rerender } = render(votesOf(hr11270Actions), { demoKey: true });
    rerender({ open: true, key: 0 });
    expect(result.current.chosen).toMatchObject({ status: 'link', href: '/vote/senate/119/2/317' });
    expect(result.current.others.map((v) => v.status)).toEqual(['link', 'link', 'link']);
    expect(stub.calls).toHaveLength(0);
  });
});

describe('the words of the story', () => {
  const voice = (chamber: 'House' | 'Senate') =>
    billAction({ text: chamber === 'House' ? 'On motion to suspend the rules and pass the bill Agreed to by voice vote.' : 'Passed Senate without amendment by Voice Vote.' });

  test('passed without a recorded vote: one chamber, both, a resolution, or not at all', () => {
    expect(unrecordedPassage([voice('House')], 'hr')).toBe('The House passed it without a recorded vote, so there is no list of how members voted.');
    expect(unrecordedPassage([voice('Senate'), voice('House')], 'hr')).toBe('The House and the Senate passed it without a recorded vote, so there is no list of how members voted.');
    expect(unrecordedPassage([billAction({ text: 'On agreeing to the resolution Agreed to by voice vote.' })], 'HRES')).toBe(
      'The House agreed to it without a recorded vote, so there is no list of how members voted.',
    );
    expect(unrecordedPassage([billAction()], 'hr')).toBeUndefined();
    expect(unrecordedPassage([voice('House'), billActionFull()], 'hr')).toBeUndefined();
  });

  test('labels and lines', () => {
    expect(otherVotesLabel(1)).toBe('Show the other vote');
    expect(allActionsLabel(1200)).toBe('All actions (1,200)');
    expect(otherVotesLabel(1234)).toBe('Show the other 1,234 votes');
    const row = { key: 'k', number: 'House vote 1', date: 'Jan 2, 2025', question: 'On passage', result: 'Passed', label: 'x'.repeat(300), href: '/h', status: 'ready' } as BillVoteRow;
    expect(voteLine(row)).toBe('House vote 1, Jan 2, 2025. On passage: Passed.');
    expect(voteLine({ ...row, date: '', question: undefined, result: undefined })).toBe('House vote 1.');
    expect(voteListItem(row)).toMatchObject({ title: 'On passage', totalsPending: false, noTotalsReason: undefined, testID: 'bill-vote-k' });
    const waiting = voteListItem({ ...row, question: undefined, status: 'loading' });
    expect(waiting.title!.length).toBeLessThan(300);
    expect(waiting.totalsPending).toBe(true);
    expect(voteListItem({ ...row, status: 'link' }).noTotalsReason).toBe('Needs an API key');
    expect(voteListItem({ ...row, status: 'error', failedText: 'no' }).noTotalsReason).toBe('no');
  });

  test('a party table needs a yes, a no or a present', () => {
    const p = { party: 'D' as const, yes: 0, no: 0, present: 0, nv: 4 };
    expect(hasPartyVotes([p])).toBe(false);
    expect(hasPartyVotes([{ ...p, no: 1 }])).toBe(true);
  });

  test('action rows: newest first, a sentence with its official text, else the official text', () => {
    const now = Date.parse('2026-12-31T12:00:00Z');
    const [empty, passed, odd] = billActionRows(
      [
        billAction({ actionDate: '2025-01-01', text: 'Something nobody has words for.', sourceSystem: undefined, committees: [{}] }),
        billActionFull({ text: 'On motion to suspend the rules and pass the bill Agreed to by voice vote.' }),
        {} as BillAction,
      ],
      { type: 'hr', congress: 119 },
      now,
    );
    expect(passed).toMatchObject({ date: 'Jul 3, 2025', official: 'On motion to suspend the rules and pass the bill Agreed to by voice vote.', committees: [{ name: 'Ways and Means Committee', href: '/committee/house/hswm00' }] });
    expect(passed.text).not.toBe(passed.official);
    expect(odd.text).toBe('Something nobody has words for.');
    expect(odd.official).toBeUndefined();
    expect(odd.committees).toEqual([]);
    expect(empty).toMatchObject({ date: '', isoDate: '', text: '', committees: [] });
  });
});

describe('useBillVoteSection chart', () => {
  test('rows of the loaded votes, oldest first, with their keys', async () => {
    const votes: BillVote[] = billVotes(
      [
        billActionFull(),
        billAction({ actionDate: '2025-07-03', text: 'Cloture invoked in Senate.', recordedVotes: [{ chamber: 'Senate', congress: 119, sessionNumber: 1, rollNumber: 5 }] }),
      ],
      119,
    );
    stub = stubFetch({ '/api/cg/house-vote/119/1/190': { body: houseVoteEnvelope() }, '/api/vote/senate/119/1/5': { body: rollCall() } });
    const { result } = renderHookWithStore(() => useBillVoteSection(votes, true));
    await waitFor(() => expect(result.current.chart.rows).toHaveLength(2));
    expect(result.current.chart.keys).toEqual(['Senate-119-1-5', 'House-119-1-190']);
    expect(result.current.chart.loading).toBe(false);
    expect(result.current.chart.rows[1]).toMatchObject({ label: 'House #190', parties: { R: { yes: 216, no: 2 } } });
  });

  test('a House vote before the 115th Congress says why it has no roll call', async () => {
    const votes = billVotes([billActionFull({ recordedVotes: [{ chamber: 'House', congress: 110, sessionNumber: 1, rollNumber: 3 }] })], 110);
    stub = stubFetch({});
    const { result } = renderHookWithStore(() => useBillVoteSection(votes, false));
    expect(result.current.chosen?.status).toBe('error');
    expect(result.current.chosen?.failedText).toMatch(/115th Congress/);
  });

  test('a House vote before the 115th links to the Clerk, not to a page here, and is never asked for', () => {
    const rv = (rollNumber: number) => ({ chamber: 'House', congress: 114, sessionNumber: 2, rollNumber });
    const votes = billVotes([billActionFull({ recordedVotes: [rv(564), rv(100)] })], 114);
    stub = stubFetch({});
    for (const demoKey of [false, true]) {
      const { result } = renderHookWithStore(() => useBillVoteSection(votes, true), { config: { demoKey } });
      const { chosen, others } = result.current;
      for (const row of [chosen!, ...others]) {
        const clerk = `https://clerk.house.gov/Votes/2016${row.roll}`;
        expect(row).toMatchObject({ status: 'error', noPage: true, href: clerk, officialHref: clerk });
      }
      expect(voteListItem(others[0])).toMatchObject({ href: expect.stringContaining('clerk.house.gov'), noTotalsReason: expect.stringMatching(/115th/) });
    }
    expect(stub.calls).toHaveLength(0);
  });
});

describe('useBillPage with the story', () => {
  test('?tab=actions and votes name sections, the tabs leave them out; the others are tabs', () => {
    stub = stubFetch(pageRoutes());
    const bill = billDetail();
    const actions = [billAction()];
    const s = renderHookWithStore((tab: BillTab) => useBillPage({ bill, actions, arg, refreshKey: 0, tab, story: true }), { initialProps: 'votes' as BillTab });
    expect(s.result.current.section).toBe('votes');
    expect(s.result.current.tab).toBe('cosponsors');
    expect(s.result.current.tabs.map(([k]) => k)).toEqual(['cosponsors', 'amendments', 'summaries', 'text', 'related']);
    s.rerender('text');
    expect(s.result.current.section).toBeUndefined();
    expect(s.result.current.tab).toBe('text');
  });
});

// Pairs as the real histories have them.
describe('billActionRows: an event two sources report', () => {
  const now = Date.parse('2026-12-31T12:00:00Z');
  const rows = (...actions: Partial<BillAction>[]) => billActionRows(actions.map((a) => ({ actionDate: '2026-12-18', ...a }) as BillAction), { type: 'hr', congress: 119 }, now);
  const senate = 'Passed Senate without amendment by Yea-Nay Vote. 88 - 9. Record Vote Number: 317.';
  const house = { sourceSystem: { name: 'House floor actions' } };
  const unknown = 'On motion that the House agree to the Senate amendment Agreed to by recorded vote: 218 - 214 (Roll no. 190).';

  test('is one row: the unprefixed words, with either report\u2019s chamber and committees', () => {
    for (const pair of [
      [{ text: senate }, { text: `Passed/agreed to in Senate: ${senate}`, ...house, committees: [{ name: 'A' }] }],
      [{ text: `Passed/agreed to in Senate: ${senate}`, ...house, committees: [{ name: 'A' }] }, { text: senate }],
    ]) {
      const out = rows(...pair);
      expect(out).toHaveLength(1);
      expect(out[0]).toMatchObject({ official: senate, chamber: 'House', committees: [{ name: 'A', href: null }] });
      expect(out[0].text).toContain('The Senate passed it.');
    }
    expect(rows({ text: senate, committees: [{ name: 'A' }] }, { text: `Passed Senate: ${senate}`, committees: [{ name: 'A' }, { name: 'B' }] })[0].committees.map((c) => c.name)).toEqual(['A', 'B']);
  });

  test('also with the space before the Record pages gone, or the pages left off one', () => {
    const full = `${senate} (consideration: CR S1016)`;
    for (const pair of [
      [full, `Passed/agreed to in Senate: ${senate}(consideration: CR S1016)`],
      [full, `Passed/agreed to in Senate: ${senate}`],
      [`Passed/agreed to in Senate: ${senate}`, full],
    ]) {
      const out = rows({ text: pair[0] }, { text: pair[1] });
      expect(out).toHaveLength(1);
      expect(out[0].official ?? out[0].text).toBe(full);
    }
  });

  test('with no sentence for either, or for one', () => {
    for (const pair of [
      [`Resolving differences -- Senate actions: ${senate}`, senate],
      [senate, `Resolving differences -- Senate actions: ${senate}`],
    ]) {
      const out = rows({ text: pair[0] }, { text: pair[1] });
      expect(out).toHaveLength(1);
      expect(out[0]).toMatchObject({ official: senate, text: expect.stringContaining('The Senate passed it.') });
    }
    for (const pair of [
      [unknown, `Resolving differences -- House actions: ${unknown}`],
      [`Resolving differences -- House actions: ${unknown}`, unknown],
    ]) {
      expect(rows({ text: pair[0] }, { text: pair[1] })).toEqual([expect.objectContaining({ text: unknown })]);
    }
  });

  test('never when the words differ, the pages differ, or the day does', () => {
    expect(rows({ text: 'Held at the desk.' }, { text: 'Received in the House.' })).toHaveLength(2);
    expect(rows({ text: 'Referred to the Subcommittee on Aviation.' }, { text: 'Referred to the Subcommittee on Readiness.' })).toHaveLength(2);
    expect(rows({ text: `${senate} (text: CR H3782)` }, { text: `Passed/agreed to in Senate: ${senate} (text: CR H3782: 1)` })).toHaveLength(2);
    expect(rows({ text: senate }, { text: `Passed/agreed to in Senate: ${senate}`, actionDate: '2026-12-17' })).toHaveLength(2);
  });
});

describe('useBillPage: the facts and the related records', () => {
  const at = '/api/cg/bill/119/hr/11270';
  const page = (detail: object, config = { demoKey: false }) =>
    renderHookWithStore(() => useBillPage({ bill: detail as BillDetail, actions: [], arg: { congress: 119, billType: 'hr', billNumber: 11270 }, refreshKey: 0, story: true }), { config });
  const routes = () => ({
    [`${at}/committees`]: { body: { committees: hr11270Committees } },
    [`${at}/relatedbills`]: { body: { relatedBills: [{ congress: 119, type: 'HRES', number: 1693, relationshipDetails: [{ type: 'Procedurally related' }] }] } },
    [`${at}/cosponsors`]: { body: { cosponsors: [], pagination: { count: 0 } } },
  });

  test('H.R. 11270', async () => {
    stub = stubFetch(routes());
    const { result } = page(hr11270Detail);
    await waitFor(() => expect(result.current.records).toHaveLength(2));
    expect(result.current.facts).toEqual([
      { label: 'Sponsor', value: 'Glenn Thompson', href: '/member/T000467', note: '(R-PA)' },
      { label: 'Introduced', value: 'December 9, 2026' },
      { label: 'Committee', value: 'Agriculture Committee', href: '/committee/house/hsag00' },
      { label: 'Subject', value: 'Agriculture and Food' },
      { label: 'Cosponsors', value: '1', name: '1 cosponsor', href: '/bill/119/hr/11270', tab: 'cosponsors' },
      { label: 'Related bills', value: '7 bills', name: '7 bills related to this one', href: '/bill/119/hr/11270?tab=related', tab: 'related' },
      { label: 'Text', value: '2 versions', name: '2 versions of the text', href: '/bill/119/hr/11270?tab=text', tab: 'text' },
    ]);
    expect(result.current.records.map((g) => [g.section, g.items.map((i) => i.label)])).toEqual([
      ['Committees', ['House · Agriculture Committee']],
      ['Related bills', ['H.Res. 1693 · Procedurally related']],
    ]);
  });

  test('laws by kind, one of each count, a sponsor with no id or state', () => {
    stub = stubFetch(routes());
    const { result } = page(
      {
        ...hr11270Detail,
        sponsors: [{ fullName: 'Rep. Somebody' }],
        policyArea: undefined,
        cosponsors: { count: 1200 },
        relatedBills: { count: 1 },
        textVersions: { count: 1 },
        laws: [{ type: 'Public Law', number: '119-1' }, { type: 'Public Law', number: '119-2' }, { type: 'Private Law', number: '119-3' }],
      },
      { demoKey: true },
    );
    expect(result.current.facts.map((f) => [f.label, f.value, f.note])).toEqual([
      ['Sponsor', 'Rep. Somebody', undefined],
      ['Introduced', 'December 9, 2026', undefined],
      ['Cosponsors', '1,200', undefined],
      ['Related bills', '1 bill', undefined],
      ['Text', '1 version', undefined],
      ['Public law', '119-1, 119-2', undefined],
      ['Private law', '119-3', undefined],
    ]);
    expect(result.current.facts.slice(2).map((f) => f.name)).toEqual(['1,200 cosponsors', '1 bill related to this one', '1 version of the text', '119-1, 119-2, public law', '119-3, private law']);
    expect(result.current.facts[0]).not.toHaveProperty('href');
    expect(result.current.facts.at(-1)?.href).toBe('/?congress=119&type=law');
    // the demo key: no committee and no related-bill links until that tab loads them
    expect(result.current.records).toEqual([]);
    expect(stub.callsTo(`${at}/committees`)).toHaveLength(0);
    expect(stub.callsTo(`${at}/relatedbills`)).toHaveLength(0);
  });

  test('a bill with none of it has no rows; a committee with no page has no link', async () => {
    stub = stubFetch({ [`${at}/committees`]: { body: { committees: [{ name: 'Select Committee' }] } } });
    const { result } = page({ congress: 119, type: 'HR', number: '11270' });
    await waitFor(() => expect(result.current.records).toHaveLength(1));
    expect(result.current.facts).toEqual([{ label: 'Committee', value: 'Select Committee', href: undefined }]);
  });
});

describe('the other tabs as plain data', () => {
  const cos = (over: Partial<BillCosponsor>) => ({ bioguideId: 'C1', fullName: 'Rep. Co, Cy [R-WY]', ...over }) as BillCosponsor;

  test('cosponsors: party and state in words, the district, when, and the choices there are', () => {
    const list = [
      cos({ party: 'R', state: 'WY', district: 0, isOriginalCosponsor: true }),
      cos({ bioguideId: 'C2', party: 'ID', state: 'ZZ' }),
      cos({ bioguideId: 'C3', party: 'L', sponsorshipDate: '2025-01-02', sponsorshipWithdrawnDate: '2025-02-03' }),
      cos({ bioguideId: 'C4', district: 7 }),
    ];
    const view = billCosponsorView(list, 'all');
    expect(view.countLine).toBe('3 active cosponsors');
    expect(view.filters.map(([, l]) => l)).toEqual(['All', 'Democrats', 'Republicans', 'Independents', 'Withdrawn 1']);
    expect(view.rows.map((r) => [r.who, r.when])).toEqual([['Republican, Wyoming, at large', 'original cosponsor'], ['Independent, ZZ', ''], ['district 7', '']]);
    expect(billCosponsorView(list, 'withdrawn').rows[0]).toMatchObject({ who: 'L', when: 'withdrew Feb 3, 2025', href: '/member/C3' });
    expect(billCosponsorView(list, 'R').rows).toHaveLength(1);
    const one = billCosponsorView([cos({ party: 'D' })], 'all');
    expect(one).toMatchObject({ countLine: '1 active cosponsor', empty: 'No active cosponsors.' });
    expect(one.filters).toHaveLength(3);
    expect(billCosponsorView([], 'D').empty).toBe('No cosponsors in this group.');
  });

  test('amendments: newest first, the outcome as a word or nothing', () => {
    const rows = billAmendmentRows(
      [
        { type: 'SAMDT', number: '3' },
        { type: 'SAMDT', number: '1', congress: 118, purpose: 'P', latestAction: { actionDate: '2025-01-01', text: 'Amendment agreed to.' } },
        { type: 'HAMDT', number: '2', description: 'D', latestAction: { actionDate: '2025-02-01', text: 'Rejected.' } },
        { type: 'SAMDT', number: '4' },
      ] as BillAmendment[],
      119,
    );
    expect(rows.map((r) => [r.number, r.outcome, r.purpose, r.date])).toEqual([['H.Amdt. 2', 'Rejected', 'D', 'Feb 1, 2025'], ['S.Amdt. 1', 'Adopted', 'P', 'Jan 1, 2025'], ['S.Amdt. 3', '', '', ''], ['S.Amdt. 4', '', '', '']]);
    expect(rows[1]?.href).toBe('/amendment/118/samdt/1');
    expect(shownOfLine(250, 1024)).toBe('Showing the first 250 of 1,024.');
    expect(shownOfLine(2, 2)).toBe('');
  });

  test('summary headings, text versions and related bills', () => {
    expect(summaryHeading({ actionDesc: 'Passed House', actionDate: '2025-07-01' })).toBe('Passed House, Jul 1, 2025');
    expect(summaryHeading({})).toBe('Summary');
    expect(billTextRows([{ formats: [{ url: 'javascript:x' }, { url: 'https://x.gov/a' }] }, {}])).toEqual([
      { type: 'Text', date: '', formats: [{ label: 'Link', url: 'https://x.gov/a' }] },
      { type: 'Text', date: '', formats: [] },
    ]);
    const [a, b] = billRelatedRows(
      [
        { congress: 118, type: 'HR', number: 7, lastestAction: { actionDate: '2024-01-02', text: 'Old.' }, relationshipDetails: [{ type: 'Identical bill', identifiedBy: 'CRS' }, { type: 'Related bill', identifiedBy: 'House' }, { type: 'Related bill' }] },
        { congress: 119, type: 'S', number: 8 },
      ],
      119,
    );
    expect(a).toMatchObject({ number: 'H.R. 7', congress: '118th Congress', relationship: 'Identical bill, Related bill', identifiedBy: 'Identified by CRS, House', date: 'Jan 2, 2024', action: 'Old.' });
    expect(b).toMatchObject({ congress: '', title: '', relationship: '', identifiedBy: '', date: '', action: '' });
  });
});

describe('billActionRows: what the rest of the history changes', () => {
  const now = Date.parse('2026-12-31T12:00:00Z');
  const rows = (texts: string[], type = 'sjres') =>
    billActionRows(texts.map((text, i) => ({ text, actionDate: `2025-03-${String(20 - i).padStart(2, '0')}` })) as never, { type, congress: 119 }, now)
      .map((r) => r.text.replaceAll('\u00a0', ' '));
  const passed = 'Passed Senate without amendment by Voice Vote.';

  test('no "It now goes" once the measure is sent back', () => {
    expect(rows([passed])).toEqual(['The Senate passed it. It now goes to the House.']);
    expect(rows(['Message received in Senate: Returned to the Senate pursuant to the provisions of H.Res. 212.', passed])).toContain('The Senate passed it.');
  });

  test('the second chamber’s passage reads "with changes" when the history shows it', () => {
    const house = 'On passage Passed by voice vote.';
    expect(rows(['Message on House action received in Senate and at desk: House amendment to Senate bill.', house], 's')).toContain('The House passed it with changes.');
  });
});

describe('billActionRows: a failed override from two sources (H.R. 131 of the 119th)', () => {
  const vote = 'On passage, the objections of the President to the contrary notwithstanding Failed by the Yeas and Nays: (2/3 required): 248 - 177, 1 Present (Roll no. 9).';

  test('is listed once, though the second heading has no colon', () => {
    const rows = billActionRows(
      [
        { actionDate: '2026-01-08', text: vote },
        { actionDate: '2026-01-08', text: `Failed of passage in House over veto ${vote}` },
      ] as never,
      { type: 'hr', congress: 119 },
      Date.parse('2026-12-31T12:00:00Z'),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].official ?? rows[0].text).toBe(vote);
  });
});

test('choosing a bill tab sends one tab event before the address changes; the open tab sends none', () => {
  stub = stubFetch(pageRoutes());
  const { result, track, navigator } = renderHookWithStore(() => useBillPage({ bill, actions, arg, refreshKey: 0 }), { config: { demoKey: true } });
  act(() => result.current.setTab('actions'));
  expect(track).not.toHaveBeenCalled();
  act(() => result.current.setTab('text'));
  expect(track.mock.calls).toEqual([['tab', { page: 'bill', tab: 'text' }]]);
  expect(track.mock.invocationCallOrder[0]!).toBeLessThan(navigator.push.mock.invocationCallOrder[0]!);
});
