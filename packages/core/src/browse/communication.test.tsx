import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { useCommunication } from './communication';

let stub: FetchStub;
afterEach(() => stub?.restore());

const full = {
  communicationType: { code: 'EC', name: 'Executive Communication' },
  chamber: 'House',
  reportNature: 'A report on things',
  abstract: 'An abstract',
  submittingOfficial: 'Sec. Jones',
  submittingAgency: 'Dept. of Things',
  congressionalRecordDate: '2025-02-01',
  legalAuthority: '5 U.S.C. 1',
  isRulemaking: 'True',
  committees: [{ name: 'Ways and Means', url: 'https://api.congress.gov/v3/committee/house/hswm00?format=json', referralDate: '2025-02-02', chamber: 'House' }, { systemCode: 'hsap00' }],
  matchingRequirements: [{ number: 8070 }],
  houseDocument: [{ citation: 'H. Doc. 1', title: 'A doc' }],
};

describe('useCommunication', () => {
  test('House: derives title, facts and linked records', async () => {
    stub = stubFetch({ '/api/cg/house-communication/119/ec/7': { body: { houseCommunication: full } } });
    const { result } = renderHookWithStore(() => useCommunication({ prefix: 'house-communication', congress: 119, type: 'ec', number: 7 }));
    expect(result.current.m).toBeUndefined();
    await waitFor(() => expect(result.current.m).toBeTruthy());
    const m = result.current.m!;
    expect(m.title).toBe('A report on things');
    expect(m.eyebrow).toBe('EC 7 · Executive Communication · House');
    expect(m.rulemaking).toBe(true);
    expect(m.abstract).toBe('An abstract');
    expect(m.apiPath).toBe('house-communication/119/ec/7');
    expect(m.facts.find((f) => f.k === 'From')?.v).toBe('Sec. Jones · Dept. of Things');
    expect(m.facts.find((f) => f.k === 'Referred')?.v).toBeTruthy();
    expect(m.linked[0]?.items.map((i) => i.label)).toEqual([expect.stringContaining('Ways and Means'), 'HSAP00']);
    expect(m.linked[1]?.items[0]).toEqual({ label: 'Requirement 8070', href: '/house-requirement/8070' });
    expect(m.linked[2]?.items[0]?.label).toBe('H. Doc. 1 · A doc');
    expect(m.crumbs.some((c) => c[0].includes('119th'))).toBe(true);
    expect(stub.callsTo(/senate-communication/)).toHaveLength(0);
    expect(result.current.refreshing).toBe(false);
  });

  test('Senate: sparse; the title falls back to the abstract, then to the number', async () => {
    stub = stubFetch({
      '/api/cg/senate-communication/119/pm/1': { body: { senateCommunication: { abstract: 'Only an abstract', isRulemaking: true, committees: [{}] } } },
      '/api/cg/senate-communication/119/pm/2': { body: { senateCommunication: {} } },
    });
    const a = renderHookWithStore(() => useCommunication({ prefix: 'senate-communication', congress: 119, type: 'pm', number: 1 }));
    await waitFor(() => expect(a.result.current.m).toBeTruthy());
    expect(a.result.current.m?.title).toBe('Only an abstract');
    expect(a.result.current.m?.rulemaking).toBe(true);
    expect(a.result.current.m?.eyebrow).toBe('PM 1');
    expect(a.result.current.m?.linked[0]?.items[0]?.label).toBe('');
    const b = renderHookWithStore(() => useCommunication({ prefix: 'senate-communication', congress: 119, type: 'pm', number: 2 }));
    await waitFor(() => expect(b.result.current.m).toBeTruthy());
    expect(b.result.current.m?.title).toBe('PM 2');
    expect(b.result.current.m?.abstract).toBeNull();
    expect(b.result.current.m?.rulemaking).toBe(false);
    expect(b.result.current.m?.linked.every((g) => g.items.length === 0)).toBe(true);
  });

  test('refresh refetches; errors leave no model', async () => {
    stub = stubFetch({ '/api/cg/house-communication/119/ec/7': { body: { houseCommunication: full } }, '/api/cg/house-communication/119/ec/8': { status: 500, body: { error: 'x' } } });
    const { result } = renderHookWithStore(() => useCommunication({ prefix: 'house-communication', congress: 119, type: 'ec', number: 7 }));
    await waitFor(() => expect(result.current.m).toBeTruthy());
    act(() => result.current.refresh());
    await waitFor(() => expect(stub.callsTo('/api/cg/house-communication/119/ec/7')).toHaveLength(2));
    const bad = renderHookWithStore(() => useCommunication({ prefix: 'house-communication', congress: 119, type: 'ec', number: 8 }));
    await waitFor(() => expect(bad.result.current.q.error).toBeTruthy());
    expect(bad.result.current.m).toBeUndefined();
  });
});

describe('useCommunication: the record page', () => {
  const TODAY = Date.parse('2026-12-31T17:00:00Z');
  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(TODAY);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  const house = (number: number, extra: object = {}) => ({
    communicationType: { code: 'EC' },
    chamber: 'House',
    abstract: `Letter ${number}`,
    congressionalRecordDate: '2026-12-10',
    ...extra,
  });
  const path = (n: number) => `/api/cg/house-communication/119/ec/${n}`;
  const records = (...numbers: number[]) => Object.fromEntries(numbers.map((n) => [path(n), { body: { houseCommunication: house(n) } }]));
  const volume = (v: number, issues: object[]) => ({ [`/api/cg/daily-congressional-record/${v}`]: { body: { dailyCongressionalRecord: issues } } });
  const open = (number: number, opts: { demoKey?: boolean; prefix?: 'house-communication' | 'senate-communication' } = {}) =>
    renderHookWithStore(() => useCommunication({ prefix: opts.prefix ?? 'house-communication', congress: 119, type: 'ec', number }), {
      config: { demoKey: !!opts.demoKey },
    });
  const details = () => stub.callsTo(/house-communication\/119\/ec\/\d+$/).map((c) => Number(c.path.split('/').pop()));
  const numbers = (rows: { number: string }[]) => rows.map((r) => r.number);

  test('House: the words of the page come from the record', async () => {
    stub = stubFetch({ [path(7)]: { body: { houseCommunication: { ...full, submittingAgency: 'Dept. of Things.', congressionalRecordDate: '2026-12-10', isRulemaking: 'True', committees: [...full.committees, { name: 'Rules', referralDate: '2025-02-02' }] } } } });
    const { result } = open(7, { demoKey: true });
    expect(result.current.page).toBeUndefined();
    await waitFor(() => expect(result.current.page).toBeTruthy());
    const page = result.current.page!;
    expect(page.number).toBe('House communication EC-7');
    expect(page.title).toBe('A report on things');
    expect(page.status).toBe('From Dept. of Things. Received December\u00a010. Rulemaking.');
    expect(page.text).toBe('An abstract');
    const fact = (label: string) => page.facts.find((f) => f.label === label)?.values;
    expect(fact('From')).toEqual([{ text: 'Sec. Jones, Dept. of Things.' }]);
    expect(fact('Received')).toEqual([{ text: 'December 10, 2026' }]);
    expect(fact('Referred to')).toEqual([{ text: 'Ways and Means', href: '/committee/house/hswm00' }, { text: 'HSAP00', href: undefined }, { text: 'Rules', href: undefined }]);
    expect(fact('Date referred')).toEqual([{ text: 'February 2, 2025' }]);
    expect(fact('Chamber')).toEqual([{ text: 'House' }]);
    expect(fact('Congress')).toEqual([{ text: '119th' }]);
    expect(fact('Legal authority')).toEqual([{ text: '5 U.S.C. 1' }]);
    expect(page.requirements).toEqual([{ label: 'Requirement 8070', href: '/house-requirement/8070' }]);
    expect(page.documents).toEqual(['H. Doc. 1 · A doc']);
    expect(page.more).toEqual({ label: 'All House communications', href: '/browse/house-communications' });
  });

  test('without a report nature the title is the official text cut at a word', async () => {
    const abstract = 'A letter from the Secretary transmitting the annual report on the activities of the office during the year, pursuant to law.';
    stub = stubFetch({ [path(7)]: { body: { houseCommunication: { abstract, submittingAgency: 'Dept. of Things', congressionalRecordDate: '2025-02-01' } } } });
    const { result } = open(7, { demoKey: true });
    await waitFor(() => expect(result.current.page).toBeTruthy());
    const page = result.current.page!;
    expect(page.title.length).toBeLessThanOrEqual(95);
    expect(page.title.endsWith('…')).toBe(true);
    expect(abstract.startsWith(`${page.title.slice(0, -1)} `)).toBe(true);
    expect(page.text).toBe(abstract);
    expect(page.status).toBe('From Dept. of Things. Received February\u00a01, 2025.');
  });

  test('with no official text the title is the number', async () => {
    stub = stubFetch({ [path(7)]: { body: { houseCommunication: {} } } });
    const { result } = open(7);
    await waitFor(() => expect(result.current.page).toBeTruthy());
    const page = result.current.page!;
    expect(page.title).toBe('EC-7');
    expect(page.status).toBeUndefined();
    expect(page.text).toBeNull();
    expect(page.noText).toBe('congress.gov has no abstract for this communication.');
    expect(page.facts.map((f) => f.label)).toEqual(['Chamber', 'Congress']);
    expect(page.requirements).toEqual([]);
    expect(page.documents).toEqual([]);
    // no date: nothing else to look for
    expect(stub.calls).toHaveLength(1);
    expect(result.current.sameDay).toEqual([]);
    expect(result.current.record).toBeNull();
  });

  test('Senate: no agency, even when the text names one', async () => {
    stub = stubFetch({
      '/api/cg/senate-communication/119/ec/5449': { body: { senateCommunication: { abstract: 'A communication from the Department of State.', congressionalRecordDate: '2026-12-10', submittingAgency: 'Dept. of State' } } },
    });
    const { result } = open(5449, { demoKey: true, prefix: 'senate-communication' });
    await waitFor(() => expect(result.current.page).toBeTruthy());
    const page = result.current.page!;
    expect(page.number).toBe('Senate communication EC-5449');
    expect(page.status).toBe('Received December\u00a010.');
    expect(page.facts.map((f) => f.label)).toEqual(['Received', 'Chamber', 'Congress']);
    expect(page.more).toEqual({ label: 'All Senate communications', href: '/browse/senate-communications' });
  });

  test('received the same day: following numbers first, at most five, listed in order', async () => {
    stub = stubFetch({
      ...records(98, 99, 100, 101, 102, 103),
      [path(104)]: { body: { houseCommunication: house(104, { communicationType: undefined, abstract: undefined, submittingAgency: 'Dept. of Things', committees: [{ name: 'Rules Committee' }] }) } },
      ...volume(172, []),
    });
    const { result } = open(100);
    await waitFor(() => expect(result.current.sameDay).toHaveLength(5));
    expect(numbers(result.current.sameDay)).toEqual(['EC-99', 'EC-101', 'EC-102', 'EC-103', 'EC-104']);
    expect(details().sort((a, b) => a - b)).toEqual([99, 100, 101, 102, 103, 104, 105]);
    expect(result.current.sameDay[0]).toEqual({ key: '99', number: 'EC-99', title: 'Letter 99', href: '/house-communication/119/ec/99', date: expect.any(String) });
    expect(result.current.sameDay[4]).toEqual(expect.objectContaining({ title: 'EC-104', meta: 'Dept. of Things', status: expect.stringContaining('Rules') }));
  });

  test('received the same day: stops each way at another date and at a 404', async () => {
    stub = stubFetch({
      ...records(99, 100, 101),
      [path(98)]: { body: { houseCommunication: house(98, { congressionalRecordDate: '2026-12-09' }) } },
      [path(97)]: { body: { houseCommunication: house(97) } },
      [path(102)]: { status: 404, body: { error: 'Not found' } },
      [path(103)]: { body: { houseCommunication: house(103) } },
      ...volume(172, []),
    });
    const { result } = open(100);
    await waitFor(() => expect(result.current.sameDay).toHaveLength(2));
    expect(numbers(result.current.sameDay)).toEqual(['EC-99', 'EC-101']);
    expect(details()).not.toContain(97);
    expect(details()).not.toContain(103);
  });

  test('received the same day: a long run stays under 12 requests and 5 rows, both ways', async () => {
    const all = Array.from({ length: 40 }, (_, i) => i + 1);
    stub = stubFetch({ ...records(...all), [path(23)]: { status: 404, body: {} }, ...volume(172, []) });
    const a = open(20);
    await waitFor(() => expect(a.result.current.sameDay).toHaveLength(5));
    expect(numbers(a.result.current.sameDay)).toEqual(['EC-17', 'EC-18', 'EC-19', 'EC-21', 'EC-22']);
    expect(details().filter((n) => n !== 20).sort((x, y) => x - y)).toEqual([17, 18, 19, 21, 22, 23]);
  });

  test('received the same day: Senate rows come from Senate records, with no submitter', async () => {
    const senate = (n: number) => [`/api/cg/senate-communication/119/ec/${n}`, { body: { senateCommunication: { abstract: `Letter ${n}`, congressionalRecordDate: '2026-12-10' } } }] as const;
    stub = stubFetch({ ...Object.fromEntries([senate(1), senate(2)]), '/api/cg/senate-communication/119/ec/3': { status: 404, body: {} }, ...volume(172, []) });
    const { result } = open(2, { prefix: 'senate-communication' });
    await waitFor(() => expect(result.current.sameDay).toHaveLength(1));
    expect(result.current.sameDay[0]).toEqual({ key: '1', number: 'EC-1', title: 'Letter 1', href: '/senate-communication/119/ec/1', date: expect.any(String) });
  });

  test('received the same day: nothing on either side', async () => {
    stub = stubFetch({ ...records(1), [path(2)]: { status: 404, body: {} }, ...volume(172, [{ issueDate: '2026-12-10T05:00:00Z', issueNumber: 190 }]) });
    const { result } = open(1);
    await waitFor(() => expect(result.current.record).toBeTruthy());
    expect(result.current.sameDay).toEqual([]);
    expect(details()).toEqual([1, 2]);
  });

  test('a failed request leaves both out', async () => {
    stub = stubFetch({
      ...records(100, 101),
      [path(102)]: { status: 500, body: { error: 'boom' } },
      '/api/cg/daily-congressional-record/172': { status: 500, body: { error: 'boom' } },
    });
    const { result, store } = open(100);
    await waitFor(() => expect(details()).toContain(102));
    await waitFor(() => expect(Object.values(store.getState().congressApi.queries).every((q) => q?.status !== 'pending')).toBe(true));
    await act(async () => {});
    expect(result.current.page).toBeTruthy();
    expect(result.current.sameDay).toEqual([]);
    expect(result.current.record).toBeNull();
  });

  test('In the Record: the first of several issues of that date', async () => {
    stub = stubFetch({
      ...records(1),
      ...volume(172, [
        { issueDate: '2026-12-09T05:00:00Z', issueNumber: 189 },
        { issueDate: '2026-12-10T05:00:00Z', issueNumber: 191 },
        { issueDate: '2026-12-10T05:00:00Z', issueNumber: 190 },
      ]),
    });
    const { result } = open(1);
    await waitFor(() => expect(result.current.record).toBeTruthy());
    expect(result.current.record).toEqual({ label: 'December 10 issue', href: '/daily-congressional-record/172/190' });
  });

  test('In the Record: none for that date', async () => {
    stub = stubFetch({ ...records(1), ...volume(172, [{ issueNumber: 1 }]) });
    const { result, store } = open(1);
    await waitFor(() => expect(stub.callsTo(/daily-congressional-record/)).toHaveLength(1));
    await waitFor(() => expect(Object.values(store.getState().congressApi.queries).every((q) => q?.status !== 'pending')).toBe(true));
    await act(async () => {});
    expect(result.current.record).toBeNull();
    expect(stub.callsTo(/daily-congressional-record/)).toHaveLength(1);
  });

  test.each([
    ['the new volume has no issue of that date', { body: {} }],
    ['the new volume is not there yet', { status: 404, body: {} }],
  ])('In the Record, early January: %s, so the volume before', async (_, reply) => {
    stub = stubFetch({
      [path(1)]: { body: { houseCommunication: house(1, { congressionalRecordDate: '2026-01-02' }) } },
      '/api/cg/daily-congressional-record/172': reply,
      ...volume(171, [{ issueDate: '2026-01-02T05:00:00Z', issueNumber: 1 }]),
    });
    const { result } = open(1);
    await waitFor(() => expect(result.current.record).toBeTruthy());
    expect(result.current.record).toEqual({ label: 'January 2 issue', href: '/daily-congressional-record/171/1' });
  });

  test('demo mode asks for nothing more than the record', async () => {
    stub = stubFetch({ ...records(1, 2), ...volume(172, []) });
    const { result } = open(1, { demoKey: true });
    await waitFor(() => expect(result.current.page).toBeTruthy());
    await act(async () => {});
    expect(stub.calls).toHaveLength(1);
    expect(result.current.sameDay).toEqual([]);
    expect(result.current.record).toBeNull();
  });
});
