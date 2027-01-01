import { describe, expect, test } from '@jest/globals';
import type { BillAction, BillAmendment, BillCosponsor, BillDetail } from '@congress/api/types';
import { progressFromActions, stagesFor } from '../status';
import type { RollCall } from '../votes';
import {
  AMENDMENT_LEGEND,
  chartRow,
  dateAnchors,
  OUTCOMES,
  partyBars,
  partyColor,
  progressData,
  progressScene,
  progressTable,
  supportData,
  supportScene,
  supportTable,
  voteChartRow,
  voteLegend,
  voteScene,
  voteTable,
  type AmendmentMark,
  type ProgressProps,
  type SupportEvent,
  type VoteChartRow,
} from './bill';
import type { Mark } from './scene';

const T = (d: string) => Date.parse(d + 'T00:00:00Z');
const act = (actionDate: string, text?: string, actionCode?: string) => ({ actionDate, text, actionCode }) as unknown as BillAction;
const bill = (extra: Record<string, unknown> = {}) => ({ introducedDate: '2025-01-01', ...extra }) as unknown as BillDetail;
const flat = (marks: Mark[]): Mark[] => marks.flatMap((m) => (m.kind === 'g' ? flat(m.marks) : [m]));
const texts = (marks: Mark[]) => flat(marks).flatMap((m) => (m.kind === 'text' ? [m.text] : []));

test('constants', () => {
  expect(OUTCOMES.map(([n]) => n)).toEqual(['Adopted', 'Rejected', 'Other']);
  expect(AMENDMENT_LEGEND.map((l) => l.text)).toEqual(['Adopted', 'Rejected', 'Other / pending']);
  expect(partyColor('D')).toBe('var(--c-D)');
  // Results take passed/failed colors; yes and no stay for votes.
  expect(OUTCOMES.map(([, c]) => c)).toEqual(['var(--text)', 'var(--text)', 'var(--mark)']);
});

describe('progressData', () => {
  const run = (b: BillDetail, actions: BillAction[], amendments: BillAmendment[] = [], type = 'HR') =>
    progressData({ bill: b, actions, stages: stagesFor(type), progress: progressFromActions(actions, type), amendments });

  test('no actions', () => expect(run(bill(), [])).toBeNull());

  test('rows, tips and spans for a bill that passed the House', () => {
    const d = run(bill(), [
      act('2025-01-02', 'Referred to the Committee on Rules'),
      act('2025-01-03', 'Referred to the Committee on Rules'),
      act('2025-02-01', 'Passed House'),
      act('2025-02-01', undefined),
      act('2025-03-01', 'Placed on the calendar'),
    ])!;
    expect(d.rows.map((r) => [r.label, r.short, r.reached, r.kind, r.t === null ? null : new Date(r.t).toISOString().slice(0, 10)])).toEqual([
      ['Introduced', 'Intro', true, 'stage', '2025-01-01'],
      ['Committee', 'Cmte', true, 'stage', '2025-01-02'],
      ['Passed House', 'House', true, 'stage', '2025-02-01'],
      ['Passed Senate', 'Senate', false, 'stage', null],
      ['To President', 'Pres.', false, 'stage', null],
      ['Became law', 'Law', false, 'law', null],
    ]);
    const intro = d.rows[0];
    expect(intro.until).toBe(T('2025-01-02'));
    expect(intro.tip).toEqual([{ head: [{ b: 'Introduced' }, ' · Jan 1, 2025'] }, { text: 'Introduced' }, { text: '1 day until the next stage', muted: true }]);
    expect(d.rows[1].tip?.[2]).toEqual({ text: '30 days until the next stage', muted: true });
    expect(d.rows[2].until).toBe(T('2025-03-01'));
    expect(d.rows[2].tip?.[2]).toEqual({ text: '28 days since, as of the latest action', muted: true });
    expect(d.actions.map((a) => [a.t, a.texts])).toEqual([
      [T('2025-01-02'), ['Referred to the Committee on Rules']],
      [T('2025-01-03'), ['Referred to the Committee on Rules']],
      [T('2025-02-01'), ['Passed House', '']],
      [T('2025-03-01'), ['Placed on the calendar']],
    ]);
    expect(d).toMatchObject({ firstT: T('2025-01-01'), lastT: T('2025-03-01'), spanDays: 59, undated: 0, amendments: [] });
  });

  test('a stage reached on the last day has no duration; introduced stays when the actions say so', () => {
    const d = run(bill({ introducedDate: undefined }), [act('2025-01-05', 'Introduced in House')])!;
    expect(d.rows[0].tip).toEqual([{ head: [{ b: 'Introduced' }, ' · Jan 5, 2025'] }, { text: 'Introduced in House' }]);
    expect(d.spanDays).toBe(0);
  });

  test('a milestone with no text, and no introducedDate to fall back on', () => {
    const d = run(bill({ introducedDate: undefined }), [act('2025-01-05', undefined, '1000'), act('2025-01-09', 'whatever')])!;
    expect(d.rows[0].tip?.[1]).toEqual({ text: '' });
    expect(d.rows[0].t).toBe(T('2025-01-05'));
    const d2 = run(bill({ introducedDate: undefined }), [act('2025-01-09', 'Referred to committee')])!;
    expect(d2.rows[0].t).toBeNull();
  });

  test('vetoed goes before law; failed is appended when there is no law stage', () => {
    const vetoed = run(bill(), [act('2025-01-02', 'Introduced'), act('2025-02-01', 'Vetoed by President')])!;
    expect(vetoed.rows.map((r) => r.label)).toEqual(['Introduced', 'Committee', 'Passed House', 'Passed Senate', 'To President', 'Vetoed', 'Became law']);
    const veto = vetoed.rows[5];
    expect(veto).toMatchObject({ kind: 'bad', until: null, reached: true });
    expect(veto.tip).toHaveLength(2);
    const failed = run(bill(), [act('2025-02-01', 'Failed of passage')], [], 'HRES')!;
    expect(failed.rows.map((r) => r.label)).toEqual(['Introduced', 'Committee', 'Passed House', 'Failed']);
  });

  test('a failure a later vote cleared gets no row', () => {
    const d = run(bill(), [act('2025-03-01', 'Passed House'), act('2025-02-01', 'Failed of passage in House')])!;
    expect(d.rows.map((r) => r.label)).not.toContain('Failed');
  });

  test('amendments: labels, outcomes, text fallbacks, undated', () => {
    const am = (o: Record<string, unknown>) => o as unknown as BillAmendment;
    const d = run(
      bill(),
      [act('2025-01-02', 'Referred to committee')],
      [
        am({ type: 'HAMDT', number: '1', purpose: 'Purpose', latestAction: { actionDate: '2025-01-02', text: 'Amendment agreed to' } }),
        am({ type: 'SAMDT', number: '2', description: 'Desc', latestAction: { actionDate: '2025-01-02', text: 'Amendment not agreed to' } }),
        am({ type: 'XX', number: '3', latestAction: { actionDate: '2025-01-02', text: 'Pending' } }),
        am({ type: 'SUAMDT', number: '4' }),
        am({ type: 'HAMDT', number: '5', latestAction: { actionDate: '2025-01-02' } }),
      ],
    )!;
    expect(d.amendments).toEqual([
      { t: T('2025-01-02'), outcome: 'Adopted', label: 'H.Amdt. 1', text: 'Purpose' },
      { t: T('2025-01-02'), outcome: 'Rejected', label: 'S.Amdt. 2', text: 'Desc' },
      { t: T('2025-01-02'), outcome: 'Other', label: 'XX 3', text: 'Pending' },
      { t: T('2025-01-02'), outcome: 'Other', label: 'H.Amdt. 5', text: '' },
    ].slice(0, 4));
    expect(d.undated).toBe(1);
  });
});

describe('progressScene / progressTable', () => {
  const rows = (): ProgressProps['rows'] => [
    { label: 'Introduced', short: 'Intro', t: T('2025-01-01'), until: T('2025-01-01'), reached: true, kind: 'stage', tip: [{ head: [{ b: 'Introduced' }] }] },
    { label: 'Committee', short: 'Cmte', t: T('2025-02-01'), until: T('2025-06-01'), reached: true, kind: 'stage' },
    { label: 'Passed House', short: 'House', t: null, reached: false, kind: 'stage' },
    { label: 'Vetoed', short: 'Vetoed', t: T('2025-07-01'), until: null, reached: true, kind: 'bad' },
    { label: 'Became law', short: 'Law', t: T('2025-08-01'), until: null, reached: true, kind: 'law' },
  ];
  const many = (n: number) => Array.from({ length: n }, (_, i) => ({ t: T('2025-01-02'), outcome: 'Other' as const, label: `A ${i}`, text: i === 0 ? 'x'.repeat(200) : '' }));
  const mk = (amendments: AmendmentMark[] = [], actions: ProgressProps['actions'] = [{ t: T('2025-01-05'), texts: ['one'] }]): ProgressProps => ({ rows: rows(), actions, amendments });

  test('without amendments (wide)', () => {
    const sc = progressScene(mk(), 800);
    expect(sc).toMatchObject({ w: 800, label: 'Timeline of bill stages, actions and amendments' });
    expect(texts(sc.marks)).toEqual(expect.arrayContaining(['Introduced', 'Became law', 'Actions']));
    expect(texts(sc.marks)).not.toContain('Amendments');
    // 5 stage rows with a date (4) get hit targets, plus one for the single action day.
    expect(sc.targets).toHaveLength(5);
    expect(sc.targets[1].tip).toEqual([{ head: [{ b: 'Committee' }] }]);
    expect(sc.marks.filter((m) => m.kind === 'circle')).toHaveLength(4);
  });

  test('law, failed and vetoed are text, other steps mark', () => {
    const fills = progressScene(mk(), 800).marks.flatMap((m) => (m.kind === 'circle' ? [m.style?.fill] : []));
    expect(fills).toEqual(['var(--mark)', 'var(--mark)', 'var(--text)', 'var(--text)']);
  });

  test('narrow uses short labels', () => {
    expect(texts(progressScene(mk(), 400).marks)).toEqual(expect.arrayContaining(['Intro', 'Cmte', 'Law']));
  });

  test('a short span is widened and many actions in a day are truncated', () => {
    const p: ProgressProps = { rows: [], actions: [{ t: T('2025-01-05'), texts: Array.from({ length: 8 }, (_, i) => `a${i}`) }], amendments: [] };
    const sc = progressScene(p, 800);
    expect(sc.targets[0].tip).toEqual([{ head: [{ b: 'Jan 5, 2025' }] }, { list: ['a0', 'a1', 'a2', 'a3', 'a4', 'a5'] }, { text: '+2 more', muted: true }]);
  });

  test('amendments per day, wide, one bucket per day', () => {
    const am: AmendmentMark[] = [
      { t: T('2025-01-02'), outcome: 'Adopted', label: 'A 1', text: 'adopted one' },
      { t: T('2025-01-03'), outcome: 'Rejected', label: 'A 2', text: '' },
      { t: T('2025-01-03'), outcome: 'Other', label: 'A 3', text: 'x'.repeat(200) },
    ];
    const p: ProgressProps = { rows: [], actions: [{ t: T('2025-01-01'), texts: ['x'] }], amendments: am };
    const sc = progressScene(p, 800);
    expect(texts(sc.marks)).toEqual(expect.arrayContaining(['Amendments', 'per day']));
    const tip = sc.targets[sc.targets.length - 1].tip;
    expect(tip[0]).toEqual({ head: [{ b: 'Jan 3, 2025' }] });
    expect(tip[1]).toEqual({ text: '2 amendments: 1 rejected, 1 other' });
    expect(JSON.stringify(tip[2])).toContain('…');
    expect(sc.marks.filter((m) => m.kind === 'rect' && m.cls === 'seg')).toHaveLength(3);
  });

  test('outcomes are told by fill: solid, outline, solid, with a gap between segments', () => {
    const am: AmendmentMark[] = (['Adopted', 'Rejected', 'Other'] as const).map((outcome, i) => ({ t: T('2025-01-03'), outcome, label: `A ${i}`, text: '' }));
    const seg = progressScene({ rows: [], actions: [], amendments: am }, 800).marks.flatMap((m) => (m.kind === 'rect' && m.cls === 'seg' ? [m] : []));
    expect(seg.map((m) => m.style)).toEqual([
      { fill: 'var(--text)', stroke: 'none' },
      { fill: 'none', stroke: 'var(--text)', strokeWidth: 1.5 },
      { fill: 'var(--mark)', stroke: 'none' },
    ]);
    expect(seg.every((m) => m.width >= 4)).toBe(true);
    // The first segment's top and the second's bottom leave the gap (the outline sits 0.75 inside).
    expect(seg[0].y - (seg[1].y + seg[1].height)).toBeCloseTo(2.75, 0);
    expect(AMENDMENT_LEGEND.map((l) => l.shape)).toEqual([undefined, 'ring', undefined]);
  });

  test('amendments across a long span bucket into several days; narrow labels; overflow note', () => {
    const am = [...many(7), { t: T('2025-12-01'), outcome: 'Adopted' as const, label: 'B', text: 't' }];
    const sc = progressScene(mk(am), 400);
    expect(texts(sc.marks)).toEqual(expect.arrayContaining(['Amdts.']));
    expect(texts(sc.marks).some((t) => /^per \d+ days$/.test(t))).toBe(false); // narrow: no sub-label
    const tips = sc.targets.map((t) => t.tip);
    expect(tips.some((t) => t.some((b) => 'text' in b && b.text === '+2 more'))).toBe(true);
    const wide = progressScene(mk(am), 800);
    expect(texts(wide.marks).some((t) => /^per \d+ days$/.test(t))).toBe(true);
    const range = wide.targets.map((t) => JSON.stringify(t.tip[0])).find((h) => h.includes('–'));
    expect(range).toBeDefined();
  });

  test('table sorts stages, actions and amendments by date', () => {
    const t = progressTable({
      rows: rows(),
      actions: [{ t: T('2025-01-05'), texts: ['one', 'two'] }],
      amendments: [
        { t: T('2025-01-03'), outcome: 'Adopted', label: 'A 1', text: 'why' },
        { t: T('2025-01-04'), outcome: 'Other', label: 'A 2', text: '' },
      ],
    });
    expect(t.columns).toEqual(['Date', 'What']);
    expect(t.rows.slice(0, 5)).toEqual([
      ['Jan 1, 2025', 'Introduced'],
      ['Jan 3, 2025', 'A 1 (adopted) why'],
      ['Jan 4, 2025', 'A 2 (other)'],
      ['Jan 5, 2025', 'one'],
      ['Jan 5, 2025', 'two'],
    ]);
    expect(t.rows).toHaveLength(8);
  });
});

describe('supportData / partyBars', () => {
  test('a cosponsor with no name is counted, never "undefined"', () => {
    const on = '2025-02-01';
    const tip = (cosponsors: BillCosponsor[]) => {
      const props = supportData(bill({ sponsors: [], introducedDate: '2025-01-01', latestAction: { actionDate: '2025-03-01' } }), cosponsors);
      return JSON.stringify(supportScene(props, 800)!.scrub!.points.map((p) => p.tip));
    };
    expect(tip([{ sponsorshipDate: on }, { sponsorshipDate: on }])).toContain('"+2 joined"');
    expect(tip([{ lastName: 'Echo', sponsorshipDate: on }, { sponsorshipDate: on }])).toContain('+2 joined: Echo and 1 more');
    expect(tip([{ sponsorshipDate: on }])).not.toContain('undefined');
  });

  const co = (o: Record<string, unknown>) => o as unknown as BillCosponsor;
  test('counts, events, bipartisan', () => {
    const d = supportData(
      bill({ sponsors: [{ fullName: 'Rep. A', party: 'D' }], latestAction: { actionDate: '2025-06-01' } }),
      [
        co({ party: 'R', fullName: 'Rep. B', sponsorshipDate: '2025-02-01' }),
        co({ party: 'R', firstName: 'C', lastName: 'D', sponsorshipDate: '2025-03-01', sponsorshipWithdrawnDate: '2025-04-01' }),
        co({ party: 'ID', fullName: 'Sen. E' }),
      ],
    );
    expect(d.counts).toEqual({ D: 1, R: 1, I: 1 });
    expect(d.active).toHaveLength(2);
    expect(d.supporters).toHaveLength(3);
    expect(d.bipartisan).toBe(true);
    expect(d.events.map((e) => [e.name, e.delta, e.party])).toEqual([
      ['Rep. A (sponsor)', 1, 'D'],
      ['Rep. B', 1, 'R'],
      ['C D', 1, 'R'],
      ['C D', -1, 'R'],
    ]);
    expect(d.start).toBe(T('2025-01-01'));
    expect(d.end).toBe(T('2025-06-01'));
  });
  test('no sponsor, no dates', () => {
    const d = supportData(bill({ sponsors: [] }), []);
    expect(d).toMatchObject({ sponsor: undefined, supporters: [], events: [], start: 0, end: 0, bipartisan: false });
    expect(supportData(bill({ introducedDate: undefined, sponsors: [{ fullName: 'x', party: 'D' }] }), []).events).toEqual([]);
    expect(supportData({} as BillDetail, []).sponsor).toBeUndefined();
  });
  test('partyBars', () => {
    expect(partyBars({ D: 3, R: 1 }, 4)).toEqual({
      label: 'Democrats 3, Republicans 1',
      rows: [
        { party: 'D', name: 'Democrats', n: 3, share: 0.75, of: 1 },
        { party: 'R', name: 'Republicans', n: 1, share: 0.25, of: 1 / 3 },
      ],
    });
    expect(partyBars({}, 0)).toEqual({ label: '', rows: [] });
    expect(partyBars({ I: 2 }, 0).rows[0]).toMatchObject({ share: 0, of: 1 });
  });
});

describe('support scene', () => {
  const ev = (d: string, party: 'D' | 'R' | 'I', delta: 1 | -1, name: string): SupportEvent => ({ t: T(d), party, delta, name });
  const events: SupportEvent[] = [
    ev('2025-01-01', 'D', 1, 'A'),
    ev('2025-01-02', 'R', 1, 'B'),
    ev('2025-01-02', 'R', 1, 'C'),
    ev('2025-01-02', 'D', 1, 'D'),
    ev('2025-01-02', 'D', 1, 'E'),
    ev('2025-01-02', 'D', 1, 'F'),
    ev('2025-01-03', 'D', -1, 'A'),
    ev('2025-01-03', 'I', 1, 'G'),
  ];

  test('null without events', () => {
    expect(supportScene({ events: [], start: 0, end: 0 }, 600)).toBeNull();
  });

  test('table and scrub', () => {
    const props = { events, start: T('2025-01-01'), end: T('2025-03-01') };
    const sc = supportScene(props, 800)!;
    expect(sc.label).toBe('Support over time, from Jan 1, 2025 to Mar 1, 2025, 6 active cosponsors: 3 Democrats, 2 Republicans, 1 Independent');
    expect(sc.h).toBe(10 + 210 + 24);
    expect(sc.scrub!.points).toHaveLength(3);
    const day2 = sc.scrub!.points[1].tip;
    expect(day2[0]).toEqual({ head: [{ b: 'Jan 2, 2025' }] });
    expect(day2[1]).toMatchObject({ table: [['var(--c-D)', 'Democrats', 4], ['var(--c-R)', 'Republicans', 2], ['var(--c-I)', 'Independents', 0], [null, 'Total', 6]] });
    expect(day2[2]).toEqual({ text: '+5 joined: B; C; D; E and 1 more', muted: true });
    expect(sc.scrub!.points[2].tip[2]).toEqual({ text: '+1 joined: G', muted: true });
    expect(sc.scrub!.points[2].tip[3]).toEqual({ text: '−1 withdrew: A', muted: true });
    expect(sc.scrub!.points[0].tip).toHaveLength(3);
    expect(sc.marks.filter((m) => m.kind === 'path')).toHaveLength(3);
    expect(supportScene(props, 400)!.h).toBe(10 + 170 + 24);
    const table = supportTable(props);
    expect(table.columns).toEqual(['Date', 'Democrats', 'Republicans', 'Independents', 'Joined', 'Withdrew']);
    expect(table.rows[2]).toEqual(['Jan 3, 2025', 3, 2, 1, 1, 1]);
    expect(table.numeric).toEqual([false, true, true, true, true, true]);
  });

  test('the sentence names the sponsor, one day, and a party that left entirely', () => {
    const sponsor: SupportEvent = { ...ev('2025-01-01', 'D', 1, 'A'), sponsor: true };
    expect(supportScene({ events: [sponsor], start: T('2025-01-01'), end: 0 }, 600)!.label).toBe(
      'Support over time, on Jan 1, 2025, the sponsor and 0 active cosponsors: 1 Democrat',
    );
    const gone = [ev('2025-01-02', 'R', 1, 'B'), ev('2025-01-03', 'R', -1, 'B')];
    expect(supportScene({ events: gone, start: T('2025-01-02'), end: 0 }, 600)!.label).toBe('Support over time, from Jan 2, 2025 to Jan 3, 2025, 0 active cosponsors');
  });

  test('short span is padded; labels that would collide are pushed apart and kept above the axis', () => {
    const one = [ev('2025-01-01', 'D', 1, 'A'), ev('2025-01-01', 'R', 1, 'B'), ev('2025-01-01', 'I', 1, 'C')];
    const sc = supportScene({ events: one, start: T('2025-01-01'), end: 0 }, 600)!;
    const labels = flat(sc.marks).filter((m) => m.kind === 'text' && m.cls === 'lbl');
    const ys = labels.map((m) => (m.kind === 'text' ? m.y! : 0));
    expect(ys).toHaveLength(3);
    expect(ys[1] - ys[0]).toBeGreaterThanOrEqual(15);
    expect(Math.max(...ys)).toBeLessThanOrEqual(10 + 210 + 4);
  });

  test('labels that would fall below the axis are lifted', () => {
    const e = [ev('2025-01-01', 'D', 1, 'A'), ev('2025-01-01', 'R', 1, 'B'), ev('2025-01-01', 'I', 1, 'C'), ev('2025-01-02', 'D', -1, 'A'), ev('2025-01-02', 'R', -1, 'B'), ev('2025-01-02', 'I', -1, 'C')];
    const sc = supportScene({ events: e, start: T('2025-01-01'), end: T('2025-01-02') }, 600)!;
    const ys = flat(sc.marks).flatMap((m) => (m.kind === 'text' && m.cls === 'lbl' ? [m.y!] : []));
    expect(Math.max(...ys)).toBe(10 + 210 + 4);
    expect(ys[1] - ys[0]).toBe(15);
  });

  test('labels near the top need no shifting', () => {
    const e = [ev('2025-01-01', 'D', 1, 'A'), ev('2025-01-02', 'D', 1, 'B')];
    expect(supportScene({ events: e, start: T('2025-01-01'), end: T('2025-02-01') }, 600)).not.toBeNull();
  });
});

describe('vote chart', () => {
  const rc = (members: { party: string; vote: string }[], extra: Record<string, unknown> = {}) => ({ members, question: 'On Passage', result: 'Passed', ...extra }) as unknown as RollCall;
  test('voteChartRow tallies per party', () => {
    const row = voteChartRow(
      { chamber: 'House', roll: 12, date: '2025-03-04' },
      rc([
        { party: 'D', vote: 'Yes' },
        { party: 'D', vote: 'No' },
        { party: 'R', vote: 'Yes' },
        { party: 'R', vote: 'Not Voting' },
        { party: 'ID', vote: 'Yes' },
      ]),
    );
    expect(row).toEqual({
      label: 'House #12',
      short: 'Mar 4',
      date: 'Mar 4, 2025',
      question: 'On Passage',
      result: 'Passed',
      parties: { D: { yes: 1, no: 1 }, R: { yes: 1, no: 0 }, I: { yes: 1, no: 0 } },
    });
    expect(voteChartRow({ chamber: 'Senate', roll: 1, date: '2025-03-04', label: 'Fallback' }, rc([], { question: '' })).question).toBe('Fallback');
    expect(voteChartRow({ chamber: 'Senate', roll: 1, date: '2025-03-04' }, rc([], { question: '' })).question).toBe('');
  });

  const row = (i: number, parties: VoteChartRow['parties'], result = 'Passed'): VoteChartRow => ({ label: `House #${i}`, short: `Jan ${i}`, date: `Jan ${i}, 2025`, question: 'Q', result, parties });
  const votes = [
    row(1, { D: { yes: 10, no: 0 }, R: { yes: 5, no: 5 } }),
    row(2, { D: { yes: 0, no: 0 }, I: { yes: 1, no: 0 } }, ''),
    row(3, { D: { yes: 0, no: 4 } }),
  ];

  test('legend and table', () => {
    expect(voteLegend({ votes }).map((l) => l.text)).toEqual(['Democrats', 'Republicans', 'Independents']);
    expect(voteLegend({ votes: [] })).toEqual([]);
    const t = voteTable({ votes });
    expect(t.columns).toEqual(['Roll call', 'Date', 'Question', 'Democrats Yes', 'Republicans Yes', 'Independents Yes']);
    expect(t.rows).toEqual([
      ['House #1', 'Jan 1, 2025', 'Q', '10–0 (100%)', '5–5 (50%)', ''],
      ['House #2', 'Jan 2, 2025', 'Q', '', '', '1–0 (100%)'],
      ['House #3', 'Jan 3, 2025', 'Q', '0–4 (0%)', '', ''],
    ]);
  });

  test('scene: dodge when wide, spans, picks, tick thinning', () => {
    const sc = voteScene({ votes }, 800);
    expect(sc.targets.map((t) => t.pick)).toEqual([0, 1, 2]);
    const tip0 = sc.targets[0].tip;
    expect(tip0[0]).toEqual({ head: [{ b: 'House #1 · Jan 1, 2025' }] });
    expect(tip0[2]).toEqual({ text: 'Passed', muted: true });
    expect(tip0[3]).toEqual({ table: [['var(--c-D)', 'Democrats', '10–0', '100% yes'], ['var(--c-R)', 'Republicans', '5–5', '50% yes']] });
    expect(tip0[4]).toEqual({ hint: 'Click to jump to this vote' });
    // Roll 2 has no result line, and a party with 0–0 shows an empty share.
    expect(sc.targets[1].tip).toHaveLength(4);
    expect(JSON.stringify(sc.targets[1].tip[2])).toContain('"0–0",""');
    const spans = flat(sc.marks).filter((m) => m.kind === 'line' && m.cls === 'span');
    expect(spans).toHaveLength(1);
    const dots = flat(sc.marks).filter((m) => m.kind === 'circle');
    expect(new Set(dots.slice(0, 2).map((d) => (d.kind === 'circle' ? d.cx : 0))).size).toBe(2);
    expect(texts(sc.marks)).toEqual(expect.arrayContaining(['0%', '50%', '100%', 'House #1', 'Jan 1']));
  });

  test('scene: no dodge and thinned labels on a crowded chart', () => {
    const crowded = Array.from({ length: 40 }, (_, i) => row(i + 1, { D: { yes: 1, no: 1 } }));
    const sc = voteScene({ votes: crowded }, 400);
    const labels = texts(sc.marks).filter((t) => t.startsWith('House #'));
    expect(labels.length).toBeLessThan(40);
    const dots = flat(sc.marks).filter((m) => m.kind === 'circle');
    expect(dots).toHaveLength(40);
  });
});

test('the Yes share chart says how many roll calls and over what dates', () => {
  const v = (date: string) => chartRow({ chamber: 'House', roll: 1, date }, 'On passage', 'Passed', {});
  expect(voteScene({ votes: [v('2025-01-03'), v('2025-02-01')] }, 600).label).toBe('Share of each party voting Yes on 2 roll calls, from Jan 3, 2025 to Feb 1, 2025');
  expect(voteScene({ votes: [v('2025-01-03')] }, 600).label).toBe('Share of each party voting Yes on 1 roll call, on Jan 3, 2025');
});

describe('labels at the edges', () => {
  const at = (x: number, label: string) => ({ x, label });

  test('a date is centred unless it would pass an edge', () => {
    expect(dateAnchors([at(100, 'Jan 3'), at(200, 'Feb 2025')], 300)).toEqual(['middle', 'middle']);
    // 8 characters of 6.5px: half is 26.
    expect(dateAnchors([at(100, 'Jan 3'), at(274, 'Feb 2025')], 300)).toEqual(['middle', 'middle']);
    expect(dateAnchors([at(100, 'Jan 3'), at(275, 'Feb 2025')], 300)).toEqual(['middle', 'end']);
    expect(dateAnchors([at(20, 'Jan 2025'), at(200, 'Mar')], 300)).toEqual([undefined, 'middle']);
    // Larger text reaches the edge sooner.
    expect(dateAnchors([at(274, 'Feb 2025')], 300, 1.35)).toEqual(['end']);
  });

  test('a date an anchored one would run into is left out', () => {
    expect(dateAnchors([at(150, 'Jan 1'), at(225, 'Jan 15'), at(290, 'Feb 2025')], 300)).toEqual(['middle', null, 'end']);
    expect(dateAnchors([at(10, 'Jan 2025'), at(70, 'Jan 15'), at(150, 'Feb')], 300)).toEqual([undefined, null, 'middle']);
  });

  const month: ProgressProps = {
    rows: [{ label: 'Introduced', short: 'Intro', t: T('2025-01-03'), until: T('2025-02-01'), reached: true, kind: 'stage' }],
    actions: [],
    amendments: [],
  };
  const dates = (sc: { marks: Mark[] }) => flat(sc.marks).flatMap((m) => (m.kind === 'text' && m.cls === 'tick' && /^[A-Z][a-z]{2} /.test(m.text) ? [m] : []));

  test('the progress chart keeps its last date inside', () => {
    const last = dates(progressScene(month, 288)).at(-1)!;
    expect(last).toMatchObject({ text: 'Feb 2025', anchor: 'end' });
    expect(dates(progressScene(month, 820)).every((m) => m.kind === 'text' && m.anchor === 'middle')).toBe(true);
  });

  const many: SupportEvent[] = [
    ...Array.from({ length: 218 }, () => ({ t: T('2025-01-03'), party: 'R' as const, delta: 1 as const, name: 'n' })),
    { t: T('2025-03-01'), party: 'D', delta: 1, name: 'n' },
  ];
  const support = { events: many, start: T('2025-01-03'), end: T('2025-04-01') };

  test('larger text widens both margins of the support chart, and only larger text', () => {
    const plain = supportScene(support, 288)!;
    expect([plain.scrub!.x, plain.scrub!.width]).toEqual([34, 288 - 34 - 76]);
    const large = supportScene(support, 288, 1.35)!;
    // "Rep 218" is 7 characters of 8px, "250" is 3 digits of 8px.
    const left = 10 + Math.ceil(3 * 8 * 1.35);
    expect([large.scrub!.x, large.scrub!.width]).toEqual([left, 288 - left - (22 + Math.ceil(7 * 8 * 1.35))]);
    // The dates move down with the text, and the chart grows to hold them.
    expect(dates(plain)[0]).toMatchObject({ y: 10 + 170 + 17 });
    expect(dates(large)[0].kind === 'text' && dates(large)[0].y).toBeCloseTo(10 + 170 + 4 + 13 * 1.35);
    expect(large.h).toBeCloseTo(10 + 170 + 4 + 20 * 1.35);
    const ends = (sc: typeof large) => flat(sc.marks).flatMap((m) => (m.kind === 'text' && m.cls === 'lbl' ? [m.y as number] : []));
    const [a, b] = ends(large).sort((x, y) => x - y);
    expect(b - a).toBeGreaterThanOrEqual(15 * 1.35 - 0.1);
  });

  test('a support date at an edge is moved inwards', () => {
    const first = dates(supportScene({ events: [many[0]], start: T('2025-01-01'), end: T('2025-04-01') }, 260, 1.35)!)[0];
    expect(first).toMatchObject({ text: 'Jan 2025' });
    expect(first.kind === 'text' && first.anchor).toBeUndefined();
    // Narrower still, the next date would be run into: it goes, its tick stays.
    const narrow = supportScene({ events: [many[0]], start: T('2025-01-01'), end: T('2025-04-01') }, 200, 1.35)!;
    expect(dates(narrow).map((m) => m.kind === 'text' && m.text)).toEqual(['Jan 2025']);
    expect(flat(narrow.marks).filter((m) => m.kind === 'line' && m.cls === 'tickmark')).toHaveLength(2);
  });
});
