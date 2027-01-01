import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { act, waitFor } from '@testing-library/react';
import { stubFetch, type FetchStub } from '@congress/test-utils/fetchStub';
import { renderHookWithStore } from '@congress/test-utils/render';
import { houseVoteDetail, houseVoteEnvelope, houseVoteListItem, houseVotesEnvelope } from '@congress/test-utils/fixtures/houseVotes';
import { senateVoteList, senateVoteListItem } from '@congress/test-utils/fixtures/senate';
import { PAGE_SIZE } from '../format';
import { calendarGrid } from '../charts/browse';
import { useHouseVotesViz, useMeetingsViz, useNominationMargins, useNominationPipeline, useRecordViz } from './viz';

let stub: FetchStub;
afterEach(() => stub?.restore());

describe('useHouseVotesViz', () => {
  const detail = houseVoteEnvelope();
  const base = { congress: 119, sub: '', total: 3, details: new Map([['a', detail], ['b', null]]) as Map<string, typeof detail | null> };

  test('plots the details it was given; mapping is offered only for long lists with a key', async () => {
    stub = stubFetch();
    const { result } = renderHookWithStore(() => useHouseVotesViz(base));
    await waitFor(() => expect(result.current.points).toHaveLength(1));
    expect(result.current.status).toBe('1 of 3 mapped');
    expect(result.current.canMapAll).toBe(false);
    expect(result.current.mapping).toBe(false);
    expect(result.current.mapLabel).toBe('Map all 3 votes');
    expect(result.current.title).toBe('Party-line map');
    const long = renderHookWithStore(() => useHouseVotesViz({ ...base, total: PAGE_SIZE + 1 }));
    expect(long.result.current.canMapAll).toBe(true);
    const demo = renderHookWithStore(() => useHouseVotesViz({ ...base, total: PAGE_SIZE + 1 }), { config: { demoKey: true } });
    expect(demo.result.current.canMapAll).toBe(false);
    expect(demo.result.current.status).toBe('');
  });

  test.each([
    ['both sessions', '', '/api/cg/house-vote/119'],
    ['one session', '2', '/api/cg/house-vote/119/2'],
  ])('map all (%s) loads every list page and each roll call', async (_n, sub, listPath) => {
    const items = [houseVoteListItem({ rollCallNumber: 1, sessionNumber: Number(sub) || 1 }), houseVoteListItem({ rollCallNumber: 2, sessionNumber: Number(sub) || 1 })];
    stub = stubFetch({
      [listPath]: { body: houseVotesEnvelope(items) },
      're:^/api/cg/house-vote/119/\\d/\\d$': { body: houseVoteEnvelope(houseVoteDetail({ sessionNumber: Number(sub) || 1 })) },
    });
    const { result } = renderHookWithStore(() => useHouseVotesViz({ ...base, sub, total: 100, details: new Map() }));
    expect(result.current.canMapAll).toBe(true);
    let p!: Promise<void>;
    act(() => {
      p = result.current.mapAll();
    });
    expect(result.current.mapLabel).toBe('Loading…');
    expect(result.current.mapping).toBe(true);
    await act(async () => {
      await p;
    });
    expect(result.current.mapping).toBe(false);
    expect(result.current.canMapAll).toBe(false);
    expect(stub.callsTo(/house-vote\/119\/\d\/\d$/)).toHaveLength(2);
    await waitFor(() => expect(result.current.points.length).toBeGreaterThan(0));
  });
});

const nom = (over: object = {}) => ({
  congress: 119,
  number: 1,
  organization: 'Judiciary',
  receivedDate: '2025-01-10',
  latestAction: { actionDate: '2025-02-10', text: 'Confirmed by the Senate.' },
  nominationType: { isMilitary: false },
  ...over,
});

describe('useNominationPipeline', () => {
  const routes = () => ({
    '/api/cg/nomination/119': (c: { query: URLSearchParams }) =>
      c.query.get('offset') === '0'
        ? { body: { nominations: [nom({ number: 1 }), nom({ number: 2, latestAction: { actionDate: '2025-03-01', text: 'Received in the Senate and referred.' }, organization: 'State' }), nom({ number: 3, nominationType: { isMilitary: true }, organization: undefined })], pagination: { count: 4, next: 'x' } } }
        : { body: { nominations: [nom({ number: 4, receivedDate: '2025-04-01' })], pagination: { count: 4 } } },
  });

  test('the table has what the bars show: the same stages and counts, and no nomination lost', async () => {
    stub = stubFetch(routes());
    const { result } = renderHookWithStore(() => useNominationPipeline({ congress: 119, total: 4, showItems: jest.fn(), clearSignal: 0 }));
    await waitFor(() => expect(result.current.q.data).toHaveLength(4));
    for (const [split] of result.current.splits) {
      act(() => result.current.setSplit(split));
      const { bars, table } = result.current;
      expect(table().rows.map(([stage, n]) => [stage, n])).toEqual(bars.map((b) => [b.label, b.value]));
      // the colours of a bar list are its component's: its data names none
      expect(JSON.stringify(bars)).not.toContain('var(--');
    }
    act(() => result.current.setSplit('all'));
    expect(result.current.bars.reduce((n, b) => n + b.value, 0)).toBe(4);
  });

  test('loads, splits, stages; picking a stage swaps the list; unpick and split changes clear it', async () => {
    stub = stubFetch(routes());
    const showItems = jest.fn();
    const { result, rerender } = renderHookWithStore(({ sig }) => useNominationPipeline({ congress: 119, total: 4, showItems, clearSignal: sig }), { initialProps: { sig: 0 } });
    expect(result.current.loadingMsg).toBe('Loading 4 nominations…');
    expect(result.current.legend).toContain('Loaded');
    await waitFor(() => expect(result.current.q.data).toHaveLength(4));
    expect(result.current.legend).toBe('4 nominations');
    expect(result.current.splits.map(([k]) => k)).toEqual(['all', 'civ', 'mil', 'org:Judiciary', 'org:State']);
    expect(result.current.split).toBe('all');
    for (const [split] of result.current.splits) {
      act(() => result.current.setSplit(split));
      const total = result.current.stages.reduce((n, s) => n + s.n, 0);
      expect(result.current.legend).toBe(`${total.toLocaleString()} nominations`);
    }
    act(() => result.current.setSplit('all'));
    expect(result.current.bars[0]).toMatchObject({ id: result.current.stages[0].key, value: result.current.stages[0].n, disabled: false });
    expect(result.current.bars.at(-1)).toMatchObject({ value: 0, disabled: true });
    expect(result.current.table().rows).toHaveLength(result.current.stages.length);
    const confirmed = result.current.stages.find((s) => s.key === 'confirmed')!;
    expect(confirmed.n).toBeGreaterThan(0);
    let picked = false;
    act(() => {
      picked = result.current.pick('confirmed');
    });
    expect(picked).toBe(true);
    expect(result.current.picked).toBe('confirmed');
    expect(showItems).toHaveBeenLastCalledWith(expect.any(Array), expect.stringContaining(', All'));
    const shown = showItems.mock.calls.at(-1)![0] as { receivedDate?: string }[];
    expect([...shown].map((n) => n.receivedDate)).toEqual([...shown].map((n) => n.receivedDate).sort().reverse());
    act(() => {
      picked = result.current.pick('confirmed');
    });
    expect(picked).toBe(false);
    expect(result.current.picked).toBeNull();
    expect(showItems).toHaveBeenLastCalledWith(null);
    act(() => {
      result.current.pick('confirmed');
    });
    act(() => result.current.setSplit('mil'));
    expect(result.current.split).toBe('mil');
    expect(result.current.picked).toBeNull();
    act(() => {
      result.current.pick('committee');
    });
    expect(result.current.picked).toBe('committee');
    rerender({ sig: 1 });
    expect(result.current.picked).toBeNull();
    act(() => result.current.setSplit('nope'));
    expect(result.current.split).toBe('all');
  });
});

describe('useNominationPipeline (empty)', () => {
  test('a Congress with no nominations', async () => {
    stub = stubFetch({ '/api/cg/nomination/118': { body: {} } });
    const { result } = renderHookWithStore(() => useNominationPipeline({ congress: 118, total: 0, showItems: jest.fn(), clearSignal: 0 }));
    expect(result.current.empty).toBe('');
    await waitFor(() => expect(result.current.q.loading).toBe(false));
    expect(result.current.legend).toBe('0 nominations');
    expect(result.current.empty).toBe('No nominations in this Congress yet.');
  });

  test('"Try again" loads after a failure', async () => {
    stub = stubFetch({ '/api/cg/nomination/117': { status: 500, body: { error: 'x' } } });
    const { result } = renderHookWithStore(() => useNominationPipeline({ congress: 117, total: 1, showItems: jest.fn(), clearSignal: 0 }));
    await waitFor(() => expect(result.current.q.error).toBeTruthy());
    expect(result.current.empty).toBe('');
    stub.restore();
    stub = stubFetch({ '/api/cg/nomination/117': { body: { nominations: [nom()], pagination: { count: 1 } } } });
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.q.data).toHaveLength(1));
  });
});

describe('useNominationMargins', () => {
  test('cloture and confirmation votes from both sessions', async () => {
    stub = stubFetch({
      '/api/votes/senate/119/1': { body: senateVoteList({ votes: [senateVoteListItem({ issue: 'PN12-3', question: 'On the Nomination', result: 'Confirmed', yeas: 52, nays: 46 }), senateVoteListItem({ issue: 'H.R. 1' })] }) },
      '/api/votes/senate/119/2': { body: senateVoteList({ votes: [senateVoteListItem({ roll: 2, issue: 'PN5', question: 'On the Cloture Motion', result: 'Cloture Motion Agreed to', yeas: 60, nays: 40, title: '' })] }) },
    });
    const release = stub.hold();
    const { result } = renderHookWithStore(() => useNominationMargins({ congress: 119 }));
    expect(result.current.loading).toBe(true);
    release();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.votes).toHaveLength(2);
    expect(result.current.count).toBe('2 votes');
    expect(result.current.summary).toBe('1 confirmation vote. The median margin was +6. 1 was decided by 10 votes or fewer.');
    expect(result.current.missing).toBe('');
    expect(result.current.error).toBeNull();
    expect(result.current.empty).toContain('119th Congress');
    expect(result.current.start).toBeLessThan(result.current.end);
  });

  test('"Try again" loads both sessions again after both failed', async () => {
    stub = stubFetch({ '/api/votes/senate/117/1': { status: 500, body: { error: 'x' } }, '/api/votes/senate/117/2': { status: 500, body: { error: 'x' } } });
    const { result } = renderHookWithStore(() => useNominationMargins({ congress: 117 }));
    await waitFor(() => expect(result.current.error).toBeTruthy());
    stub.restore();
    stub = stubFetch({ '/api/votes/senate/117/1': { body: senateVoteList({ votes: [senateVoteListItem({ issue: 'PN5', question: 'On the Nomination' })] }) }, '/api/votes/senate/117/2': { body: senateVoteList({ votes: [] }) } });
    const release = stub.hold();
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.loading).toBe(true));
    release();
    await waitFor(() => expect(result.current.votes).toHaveLength(1));
  });

  const down = { status: 500, body: { error: 'x' } };
  const confirmation = (roll: number, yeas: number, nays: number) => senateVoteListItem({ roll, issue: `PN${roll}`, question: 'On the Nomination', yeas, nays });

  test('an error only when every session so far fails', async () => {
    stub = stubFetch({ '/api/votes/senate/119/1': down, '/api/votes/senate/119/2': down });
    const both = renderHookWithStore(() => useNominationMargins({ congress: 119 }));
    await waitFor(() => expect(both.result.current.error).toBeTruthy());
    expect(both.result.current.missing).toBe('');
  });

  test('one session failed: the line says which, and "Try again" loads only that one', async () => {
    let fail = true;
    stub = stubFetch({
      '/api/votes/senate/119/1': () => (fail ? down : { body: senateVoteList({ votes: [confirmation(2, 30, 60)] }) }),
      '/api/votes/senate/119/2': { body: senateVoteList({ votes: [confirmation(1, 80, 10)] }) },
    });
    const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 5, 1));
    const { result } = renderHookWithStore(() => useNominationMargins({ congress: 119 }));
    await waitFor(() => expect(result.current.missing).toBe('Votes from the first session didn’t load.'));
    expect(result.current.error).toBeNull();
    expect(result.current.summary).toBe('1 confirmation vote. The median margin was +70. None were decided by 10 votes or fewer.');
    fail = false;
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.votes).toHaveLength(2));
    expect(result.current.missing).toBe('');
    expect(result.current.summary).toBe('2 confirmation votes. The median margin was +20. None were decided by 10 votes or fewer.');
    expect(stub.calls.filter((c) => c.url.includes('/119/2'))).toHaveLength(1);
    clock.mockRestore();
  });

  test('a second session that has not started is not missing', async () => {
    stub = stubFetch({ '/api/votes/senate/119/1': { body: senateVoteList({ votes: [confirmation(1, 40, 50), confirmation(2, 45, 50)] }) }, '/api/votes/senate/119/2': down });
    const clock = jest.spyOn(Date, 'now').mockReturnValue(Date.UTC(2025, 5, 1));
    const { result } = renderHookWithStore(() => useNominationMargins({ congress: 119 }));
    await waitFor(() => expect(result.current.votes).toHaveLength(2));
    await waitFor(() => expect(result.current.retrying).toBe(false));
    expect(result.current.missing).toBe('');
    expect(result.current.summary).toMatch(/The median margin was -7\. 2 were decided/);
    clock.mockRestore();
  });

  test('no votes: no summary', async () => {
    stub = stubFetch({ '/api/votes/senate/119/1': { body: senateVoteList({ votes: [] }) }, '/api/votes/senate/119/2': { body: senateVoteList({ votes: [] }) } });
    const { result } = renderHookWithStore(() => useNominationMargins({ congress: 119 }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current).toMatchObject({ summary: '', missing: '', error: null, count: '0 votes' });
  });
});

type MeetingDetail = Parameters<typeof useMeetingsViz>[0]['details'] extends Map<string, infer D> ? D : never;
const meetingDetail = (id: string, over: object = {}): MeetingDetail =>
  ({ committeeMeeting: { eventId: id, congress: 119, chamber: 'House', title: `Meeting ${id}`, date: new Date().toISOString(), meetingStatus: 'Scheduled', committees: [{ name: 'Ways and Means' }], ...over } }) as unknown as MeetingDetail;

describe('useMeetingsViz', () => {
  const list = '/api/cg/committee-meeting/119';
  const one = (id: string, chamber = 'House') => ({ eventId: id, congress: 119, chamber });
  const shown = (r: ReturnType<typeof useMeetingsViz>) =>
    calendarGrid({ strips: r.strips, start: r.start, weeks: r.weeks, today: r.today }).blocks.map((b) => [b.name, b.total]);

  test('builds the calendar and its rows from the details; a chosen day lists its meetings in time order', async () => {
    const later = new Date(Date.now() + 86400e3).toISOString();
    const details = new Map([
      ['1', meetingDetail('1', { date: later, type: 'Hearing', meetingStatus: 'Rescheduled' })],
      ['2', meetingDetail('2', { date: new Date(Date.parse(later) - 1000).toISOString(), type: 'Markup' })],
      ['3', null],
    ]) as Map<string, MeetingDetail | null>;
    stub = stubFetch();
    const { result } = renderHookWithStore(() => useMeetingsViz({ congress: 119, sub: '', details }));
    await waitFor(() => expect(result.current.count).toBe('2 meetings loaded'));
    expect(result.current.strips.map((s) => s.name)).toEqual(['House']);
    expect(result.current).toMatchObject({ canFill: true, filling: false, announce: '', pickedTitle: '', pickedList: [], pickedAnnounce: '', waiting: false });
    expect(result.current.blurb).toBe('Meetings per day in each chamber, without canceled or postponed ones. It covers only the meetings loaded so far.');
    expect(result.current.fillHint).toBe('Loads the 500 most recently updated meetings.');
    expect(result.current.upcoming.map((r) => [r.title, r.status])).toEqual([['Meeting 2', 'Markup'], ['Meeting 1', 'Rescheduled']]);
    const row = result.current.upcoming[0]!;
    expect(row).toMatchObject({ href: '/committee-meeting/119/house/2', meta: 'Ways and Means', testID: '' });
    expect(row.number).toMatch(/[ap]\.m\., [A-Z][a-z]{2} \d/);
    const [t, meetings] = [...result.current.strips[0]!.days][0]!;
    act(() => result.current.setPicked({ t, strip: 'House' }));
    expect(result.current.picked).toEqual({ t, strip: 'House' });
    expect(result.current.pickedTitle).toMatch(/^House, [A-Z][a-z]{2} \d+, \d{4}$/);
    expect(result.current.pickedList.map((r) => r.title)).toEqual(['Meeting 2', 'Meeting 1'].filter((n) => meetings.some((m) => m.title === n)));
    expect(result.current.pickedAnnounce).toBe(`${result.current.pickedTitle}, ${meetings.length} meeting${meetings.length === 1 ? '' : 's'}`);
    act(() => result.current.setPicked({ t: 0, strip: 'Senate' }));
    expect(result.current.pickedList).toEqual([]);
  });

  test('a record without the ids its page needs has no row', async () => {
    stub = stubFetch();
    const bare = { committeeMeeting: { eventId: '9', date: new Date(Date.now() + 86400e3).toISOString() } } as unknown as MeetingDetail;
    const details = new Map([['9', bare]]);
    const { result } = renderHookWithStore(() => useMeetingsViz({ congress: 119, sub: '', details }));
    await waitFor(() => expect(result.current.waiting).toBe(false));
    expect(result.current.upcoming).toEqual([]);
  });

  test('waits for the rows\u2019 records, then says when there are none', async () => {
    stub = stubFetch();
    const items = [one('1')] as unknown as Parameters<typeof useMeetingsViz>[0]['items'];
    const { result, rerender } = renderHookWithStore(({ details }) => useMeetingsViz({ congress: 119, sub: '', items, details }), { initialProps: { details: new Map() as Map<string, MeetingDetail | null> } });
    expect(result.current.waiting).toBe(true);
    rerender({ details: new Map([['1', null]]) });
    await waitFor(() => expect(result.current.waiting).toBe(false));
    expect(result.current.strips).toEqual([]);
    expect(result.current.none).toBe('No meetings loaded for this Congress.');
    expect(result.current.noneUpcoming).toBe('No upcoming meetings among those loaded.');
  });

  test('a fill whose list fails says so and can be tried again', async () => {
    stub = stubFetch({ [list]: { status: 500, body: { error: 'down' } } });
    const { result } = renderHookWithStore(() => useMeetingsViz({ congress: 119, sub: '', details: new Map() }));
    await act(() => result.current.fillIn());
    expect(result.current.fillError).toBeTruthy();
    expect(result.current).toMatchObject({ filling: false, canFill: true, announce: '' });
    stub.restore();
    stub = stubFetch({ [list]: { body: { committeeMeetings: [] } } });
    await act(() => result.current.fillIn());
    expect(result.current.fillError).toBeNull();
    expect(result.current.canFill).toBe(false);
    expect(result.current.announce).toBe('0 meetings loaded');
  });

  test('a meeting that fails is counted, the others stay, and "Try again" asks only for it', async () => {
    let fail = true;
    stub = stubFetch({
      [list]: { body: { committeeMeetings: [one('9'), one('10')] } },
      [`${list}/house/9`]: { body: meetingDetail('9') },
      [`${list}/house/10`]: () => (fail ? { status: 500, body: { error: 'x' } } : { body: meetingDetail('10') }),
    });
    const { result } = renderHookWithStore(() => useMeetingsViz({ congress: 119, sub: '', details: new Map() }));
    await act(() => result.current.fillIn());
    expect(result.current.fillError?.message).toBe('1 meeting didn’t load.');
    expect(result.current).toMatchObject({ filling: false, canFill: true });
    await waitFor(() => expect(result.current.count).toBe('1 meeting loaded'));
    fail = false;
    await act(() => result.current.fillIn());
    await waitFor(() => expect(result.current.announce).toBe('2 meetings loaded'));
    expect(stub.callsTo(`${list}/house/9`)).toHaveLength(1);
  });

  // The calendar's squares against what was loaded, for each filter: canceled and postponed left out,
  // Joint in its own block, meetings outside the sixteen weeks not drawn.
  const at = (days: number) => new Date(Date.now() + days * 86400e3).toISOString();
  const ALL = [
    meetingDetail('1', { chamber: 'House', date: at(0) }),
    meetingDetail('2', { chamber: 'House', date: at(-20), meetingStatus: 'Canceled' }),
    meetingDetail('3', { chamber: 'House', date: at(-20), meetingStatus: 'Rescheduled' }),
    meetingDetail('4', { chamber: 'House', date: at(-400) }),
    meetingDetail('5', { chamber: 'Senate', date: at(-7) }),
    meetingDetail('6', { chamber: 'Senate', date: at(-7), meetingStatus: 'Postponed' }),
    meetingDetail('7', { chamber: 'NoChamber', date: at(-1) }),
  ];
  const of = (d: MeetingDetail) => (d as { committeeMeeting: { eventId: string; chamber: string } }).committeeMeeting;

  test.each([
    ['', [['House', 2], ['Senate', 1], ['Joint', 1]]],
    ['house', [['House', 2]]],
    ['senate', [['Senate', 1]]],
  ])('counts match the loaded meetings, before and after a fill (filter "%s")', async (sub, totals) => {
    const mine = ALL.filter((d) => !sub || of(d).chamber.toLowerCase() === sub);
    const listPath = sub ? `${list}/${sub}` : list;
    stub = stubFetch({
      [listPath]: { body: { committeeMeetings: mine.map((d) => one(of(d).eventId, of(d).chamber)) } },
      ...Object.fromEntries(mine.map((d) => [`${list}/${of(d).chamber.toLowerCase()}/${of(d).eventId}`, { body: d }])),
    });
    const first = new Map([[of(mine[0]!).eventId, mine[0]!]]) as Map<string, MeetingDetail | null>;
    const { result } = renderHookWithStore(() => useMeetingsViz({ congress: 119, sub, details: first }));
    await waitFor(() => expect(result.current.count).toBe('1 meeting loaded'));
    expect(shown(result.current)).toEqual([[of(mine[0]!).chamber, 1]]);
    let p!: Promise<void>;
    act(() => {
      p = result.current.fillIn();
    });
    expect(result.current).toMatchObject({ filling: true, fillLabel: 'Loading…' });
    await act(async () => {
      await p;
    });
    expect(result.current).toMatchObject({ canFill: false, filling: false });
    await waitFor(() => expect(result.current.count).toBe(`${mine.length} meetings loaded`));
    expect(shown(result.current)).toEqual(totals);
    expect(result.current.announce).toBe(`${mine.length} meetings loaded`);
  });
});

describe('useRecordViz', () => {
  test('bars per issue, empty without details', async () => {
    stub = stubFetch();
    const empty = renderHookWithStore(() => useRecordViz({ details: new Map() }));
    expect(empty.result.current.list).toEqual([]);
    const details = new Map([
      ['a', { issue: { issueDate: '2024-01-03', volumeNumber: 170, issueNumber: 1, fullIssue: { sections: [{ name: 'Senate', startPage: 'S1', endPage: 'S4' }] } } }],
      ['b', null],
    ]) as unknown as Parameters<typeof useRecordViz>[0]['details'];
    const { result } = renderHookWithStore(() => useRecordViz({ details }));
    await waitFor(() => expect(result.current.bars).toHaveLength(1));
    expect(result.current.bars[0]?.pages.senate).toBe(4);
    expect(result.current.title).toBe('Pages in the last issue');
    expect(result.current.list[0]?.href).toBe('/daily-congressional-record/170/1');
  });

  test('the title counts the issues drawn, and says earlier past the first page', async () => {
    stub = stubFetch();
    const issues = (n: number) => new Map(Array.from({ length: n }, (_, i) => [String(i), { issue: { issueDate: `2024-01-0${i + 1}`, volumeNumber: 170, issueNumber: i + 1 } }])) as unknown as Parameters<typeof useRecordViz>[0]['details'];
    const title = async (n: number, offset?: number) => {
      const details = issues(n);
      const { result } = renderHookWithStore(() => useRecordViz({ details, offset }));
      await waitFor(() => expect(result.current.bars).toHaveLength(n));
      return result.current.title;
    };
    expect(await title(0)).toBe('Pages in recent issues');
    expect(await title(3)).toBe('Pages in the last 3 issues');
    expect(await title(0, 50)).toBe('Pages in earlier issues');
    expect(await title(1, 50)).toBe('Pages in 1 earlier issue');
    expect(await title(3, 100)).toBe('Pages in 3 earlier issues');
  });
});
