import type { BillAction, BillAmendment, BillCosponsor, BillDetail } from '@congress/api/types';
import { describe, expect, it } from 'vitest';
import { DAY_MS, toT } from '../format';
import { progressFromActions, stagesFor } from '../status';
import { congressFixture } from '../testing/fixtures';
import { sceneText } from '../testing/scene';
import type { RollCall, VoteMember } from '../votes';
import {
  AMENDMENT_LEGEND, partyBars, partyColor, progressData, progressScene, progressTable, supportData, supportLegend, supportScene, supportTable,
  voteChartRow, voteLegend, voteScene, voteTable, type ProgressProps, type SupportProps, type VoteChartRow,
} from './bill';

const WIDTHS = [400, 800];

// ---------- progress ----------

const ACTIONS: BillAction[] = [
  { actionDate: '2024-01-02', text: 'Introduced in House' },
  { actionDate: '2024-01-02', text: 'Referred to the Committee on Ways and Means.' },
  { actionDate: '2024-02-10', text: 'Passed House by voice vote.' },
  { actionDate: '2024-03-01', text: 'Vetoed by President.' },
];
const AMDTS: BillAmendment[] = [
  { type: 'HAMDT', number: '1', purpose: 'An amendment to fix things.', latestAction: { actionDate: '2024-02-09', text: 'Amendment agreed to.' } },
  { type: 'HAMDT', number: '2', description: 'x'.repeat(130), latestAction: { actionDate: '2024-02-09', text: 'Amendment not agreed to.' } },
  { type: 'SAMDT', number: '3', latestAction: { actionDate: '2024-02-09', text: 'Submitted.' } },
  { type: 'XAMDT', number: '4' },
] as BillAmendment[];

const progressOf = (actions: BillAction[], amendments: BillAmendment[] = [], bill: Partial<BillDetail> = {}, type = 'hr') =>
  progressData({ bill: bill as BillDetail, actions, stages: stagesFor(type), progress: progressFromActions(actions), amendments });

describe('progressData', () => {
  it('is null without actions', () => {
    expect(progressOf([])).toBeNull();
  });

  it('dates each stage and slots a veto before Law', () => {
    const p = progressOf(ACTIONS, AMDTS)!;
    expect(p.rows.map((r) => [r.label, r.short, r.t && new Date(r.t).toISOString().slice(0, 10), r.reached, r.kind])).toEqual([
      ['Introduced', 'Intro', '2024-01-02', true, 'stage'],
      ['Committee', 'Cmte', '2024-01-02', true, 'stage'],
      ['Passed House', 'House', '2024-02-10', true, 'stage'],
      ['Passed Senate', 'Senate', null, false, 'stage'],
      ['To President', 'Pres.', null, false, 'stage'],
      ['Vetoed', 'Vetoed', '2024-03-01', true, 'bad'],
      ['Became law', 'Law', null, false, 'law'],
    ]);
    expect(p.rows[0].until).toBe(toT('2024-02-10'));
    // Passed House runs to the veto, the next dated stage.
    expect(p.rows[2].until).toBe(toT('2024-03-01'));
    expect(p.rows[2].tip).toContainEqual({ text: '20 days until the next stage', muted: true });
    expect(p.rows[0].tip).toContainEqual({ text: '39 days until the next stage', muted: true });
    expect(p.rows[5].until).toBeNull();
    expect(p.actions.map((a) => a.texts.length)).toEqual([2, 1, 1]);
    expect(p.amendments.map((a) => [a.label, a.outcome])).toEqual([['H.Amdt. 1', 'Adopted'], ['H.Amdt. 2', 'Rejected'], ['S.Amdt. 3', 'Other']]);
    expect(p.amendments[2].text).toBe('Submitted.');
    expect(p.undated).toBe(1);
    expect(p.spanDays).toBe(59);
  });

  it('appends a failure when there is no Law stage, and dates Introduced from the bill', () => {
    const p = progressOf([{ actionDate: '2024-05-01', text: 'Failed of passage.' }], [], { introducedDate: '2024-04-01' }, 'hres')!;
    expect(p.rows.map((r) => r.label)).toEqual(['Introduced', 'Committee', 'Passed House', 'Failed']);
    expect(p.rows[0].t).toBe(toT('2024-04-01'));
    // A one-day stage: no "days" line.
    const one = progressOf([{ actionDate: '2024-05-01', text: 'Introduced' }, { actionDate: '2024-05-02', text: 'Referred to committee' }])!;
    expect(one.rows[0].tip).toContainEqual({ text: '1 day until the next stage', muted: true });
    expect(one.rows[1].tip).toHaveLength(2);
    const later = progressOf([{ actionDate: '2024-05-01', text: 'Introduced' }, { actionDate: '2024-05-02', text: 'Referred to committee' }, { actionDate: '2024-05-10', text: 'Hearing' }])!;
    expect(later.rows[1].tip).toContainEqual({ text: '8 days since, as of the latest action', muted: true });
  });

  it('reads a recorded bill: H.R. 2882', () => {
    const bill = congressFixture<{ bill: BillDetail }>('bill/118/hr/2882').bill;
    const { actions } = congressFixture<{ actions: BillAction[] }>('bill/118/hr/2882/actions@limit=250&offset=0');
    const { amendments } = congressFixture<{ amendments: BillAmendment[] }>('bill/118/hr/2882/amendments@limit=250&offset=0');
    const p = progressData({ bill, actions, stages: stagesFor('hr'), progress: progressFromActions(actions), amendments })!;
    expect(p.rows.every((r) => r.reached)).toBe(true);
    expect(p.rows.at(-1)).toMatchObject({ label: 'Became law', kind: 'law', t: toT('2024-03-23') });
    const scene = progressScene(p, 800);
    // One target per dated stage, one per action day, then one per amendment bar.
    expect(p.amendments.length + p.undated).toBe(amendments.length);
    expect(p.amendments.length).toBeGreaterThan(0);
    const bars = scene.targets.slice(p.rows.length + p.actions.length);
    expect(bars.length).toBeGreaterThan(0);
    expect(bars.every((t) => /amendment/.test(JSON.stringify(t.tip[1])))).toBe(true);
    expect(scene.targets[p.rows.length - 1].tip[0]).toEqual({ head: [{ b: 'Became law' }, expect.stringMatching(/^ · /)] });
    expect(progressTable(p).rows.length).toBe(p.rows.length + actions.length + p.amendments.length);
  });
});

describe('progressScene', () => {
  const p = progressOf(ACTIONS, AMDTS)!;

  it.each(WIDTHS)('draws stages, actions and amendments at %i px', (w) => {
    expect(sceneText(progressScene(p, w))).toMatchSnapshot();
  });

  it('pads a short span and buckets many amendments', () => {
    const one: ProgressProps = {
      rows: [{ label: 'Introduced', short: 'Intro', t: toT('2024-01-01'), reached: true, kind: 'stage' }],
      actions: [{ t: toT('2024-01-01'), texts: Array.from({ length: 8 }, (_, i) => `Action ${i}`) }],
      amendments: [],
    };
    const s = progressScene(one, 400);
    expect(s.targets[0].tip).toEqual([{ head: [{ b: 'Introduced' }] }]);
    expect(s.targets[1].tip.at(-1)).toEqual({ text: '+2 more', muted: true });
    // A year of daily amendments at 400px: several days per bar.
    const t0 = toT('2023-01-01');
    const many: ProgressProps = {
      rows: [{ label: 'Introduced', short: 'Intro', t: t0, until: t0 + 365 * DAY_MS, reached: true, kind: 'stage' }],
      actions: [],
      amendments: Array.from({ length: 400 }, (_, i) => ({ t: t0 + Math.floor(i / 6) * 5 * DAY_MS, outcome: 'Adopted' as const, label: `A${i}`, text: '' })),
    };
    const m = progressScene(many, 800);
    const amTips = m.targets.slice(1);
    expect(amTips[0].tip[0]).toMatchObject({ head: [{ b: expect.stringContaining('–') }] });
    expect(amTips[0].tip.at(-1)).toEqual({ text: '+1 more', muted: true });
    expect(m.marks.some((mk) => mk.kind === 'text' && /^per \d+ days$/.test(mk.text))).toBe(true);
  });

  it('tables every dated row, action and amendment by date', () => {
    expect(progressTable(p)).toMatchSnapshot();
    expect(AMENDMENT_LEGEND.map((l) => l.text)).toEqual(['Adopted', 'Rejected', 'Other / pending']);
  });
});

// ---------- support ----------

const cos = (party: string, date: string, withdrawn?: string, name?: string): BillCosponsor =>
  ({ party, sponsorshipDate: date, sponsorshipWithdrawnDate: withdrawn, fullName: name, firstName: 'First', lastName: party }) as BillCosponsor;

describe('supportData', () => {
  it('counts the sponsor and active cosponsors', () => {
    const bill = { sponsors: [{ party: 'R', fullName: 'Rep. A' }], introducedDate: '2024-01-01', latestAction: { actionDate: '2024-03-01' } } as BillDetail;
    const d = supportData(bill, [cos('D', '2024-01-01', undefined, 'Rep. B'), cos('D', '2024-01-05', '2024-02-01'), cos('I', '2024-02-01')]);
    expect(d.counts).toEqual({ R: 1, D: 1, I: 1 });
    expect(d.bipartisan).toBe(true);
    expect(d.events.map((e) => [e.party, e.delta, e.name])).toEqual([
      ['R', 1, 'Rep. A (sponsor)'], ['D', 1, 'Rep. B'], ['D', 1, 'First D'], ['D', -1, 'First D'], ['I', 1, 'First I'],
    ]);
    expect(d.start).toBe(toT('2024-01-01'));
    expect(d.end).toBe(toT('2024-03-01'));
  });

  it('handles no sponsor and no dates', () => {
    const d = supportData({} as BillDetail, [{ party: 'R' } as BillCosponsor]);
    expect(d).toMatchObject({ sponsor: undefined, counts: { R: 1 }, bipartisan: false, events: [], start: 0, end: 0 });
  });

  it('reads a recorded bill: H.R. 2882', () => {
    const bill = congressFixture<{ bill: BillDetail }>('bill/118/hr/2882').bill;
    const { cosponsors } = congressFixture<{ cosponsors: BillCosponsor[] }>('bill/118/hr/2882/cosponsors@limit=250&offset=0');
    const d = supportData(bill, cosponsors);
    expect(d.supporters).toHaveLength(8);
    expect(d.bipartisan).toBe(true);
    const bars = partyBars(d.counts, d.supporters.length);
    expect(bars.rows.reduce((n, r) => n + r.n, 0)).toBe(8);
  });
});

describe('partyBars', () => {
  it('lists parties with counts, D R I', () => {
    expect(partyBars({ R: 3, D: 1 }, 4)).toEqual({
      label: 'Democrats 1, Republicans 3',
      rows: [
        { party: 'D', name: 'Democrats', n: 1, share: 0.25, of: 1 / 3 },
        { party: 'R', name: 'Republicans', n: 3, share: 0.75, of: 1 },
      ],
    });
    expect(partyBars({}, 0)).toEqual({ label: '', rows: [] });
    expect(partyBars({ I: 2 }, 0).rows[0].share).toBe(0);
  });
});

describe('supportScene', () => {
  const t = (d: string) => toT(d);
  const props: SupportProps = {
    start: t('2024-01-01'),
    end: t('2024-03-01'),
    events: [
      { t: t('2024-01-01'), party: 'R', delta: 1, name: 'Sponsor (sponsor)' },
      { t: t('2024-01-01'), party: 'D', delta: 1, name: 'D one' },
      { t: t('2024-01-10'), party: 'D', delta: 1, name: 'D two' },
      { t: t('2024-02-01'), party: 'D', delta: -1, name: 'D two' },
      { t: t('2024-02-01'), party: 'I', delta: 1, name: 'I one' },
    ],
  };

  it('is null without events', () => {
    expect(supportScene({ events: [], start: 0, end: 0 }, 400)).toBeNull();
  });

  it.each(WIDTHS)('draws step lines and a scrub at %i px', (w) => {
    expect(sceneText(supportScene(props, w))).toMatchSnapshot();
  });

  it('pads a short span, nudges labels apart and lists many joiners', () => {
    const many: SupportProps = {
      start: t('2024-01-01'),
      end: 0,
      events: [...Array.from({ length: 6 }, (_, i) => ({ t: t('2024-01-01'), party: 'D' as const, delta: 1 as const, name: `D${i}` })), { t: t('2024-01-01'), party: 'R', delta: 1, name: 'R' }],
    };
    const s = supportScene(many, 400)!;
    expect(s.scrub!.points[0].tip[2]).toEqual({ text: '+7 joined: D0; D1; D2; D3 and 3 more', muted: true });
    expect(s.label).toBe('Supporters by party over time: Democrats 6, Republicans 1');
    // Two parties at the same count: labels 15px apart, pushed up from the base.
    const tie = supportScene({ start: t('2024-01-01'), end: t('2024-02-01'), events: [{ t: t('2024-01-01'), party: 'D', delta: 1, name: 'a' }, { t: t('2024-01-01'), party: 'R', delta: 1, name: 'b' }] }, 400)!;
    const labelYs = tie.marks.flatMap((m) => (m.kind === 'g' ? m.marks : [])).filter((m) => m.kind === 'text' && /^(Dem|Rep) /.test(m.text)).map((m) => (m.kind === 'text' ? m.y! : 0));
    expect(labelYs[1] - labelYs[0]).toBe(15);
  });

  it('keeps labels inside the plot when they overflow the base', () => {
    const zero = supportScene({ start: t('2024-01-01'), end: t('2024-02-01'), events: [
      { t: t('2024-01-01'), party: 'D', delta: 1, name: 'a' }, { t: t('2024-01-01'), party: 'R', delta: 1, name: 'b' },
      { t: t('2024-01-02'), party: 'D', delta: -1, name: 'a' }, { t: t('2024-01-02'), party: 'R', delta: -1, name: 'b' },
    ] }, 400)!;
    expect(zero.scrub!.points[1].tip.at(-1)).toEqual({ text: '−2 withdrew: a; b', muted: true });
    const ys = zero.marks.flatMap((m) => (m.kind === 'g' ? m.marks : [])).filter((m) => m.kind === 'text' && /^(Dem|Rep) /.test(m.text)).map((m) => (m.kind === 'text' ? m.y! : 0));
    expect(Math.max(...ys)).toBeLessThanOrEqual(10 + 170 + 4);
  });

  it('tables and legends the parties', () => {
    expect(supportTable(props)).toMatchSnapshot();
    expect(supportLegend(props)).toEqual([
      { color: partyColor('D'), text: 'Democrats' }, { color: partyColor('R'), text: 'Republicans' }, { color: partyColor('I'), text: 'Independents' },
    ]);
  });
});

// ---------- votes ----------

const m = (party: string, vote: VoteMember['vote']): VoteMember => ({ name: '', party, state: '', vote });

describe('voteChartRow', () => {
  it('counts Yes and No by party', () => {
    const rc = { question: '', result: 'Passed', members: [m('D', 'Yes'), m('D', 'No'), m('R', 'Yes'), m('R', 'Present'), m('I', 'Not Voting')] } as unknown as RollCall;
    expect(voteChartRow({ chamber: 'House', roll: 32, date: '2024-02-05', label: 'On passage' }, rc)).toEqual({
      label: 'House #32',
      short: new Date(Date.UTC(2024, 1, 5)).toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' }),
      date: new Date(Date.UTC(2024, 1, 5)).toLocaleDateString(undefined, { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' }),
      question: 'On passage',
      result: 'Passed',
      parties: { D: { yes: 1, no: 1 }, R: { yes: 1, no: 0 }, I: { yes: 0, no: 0 } },
    });
    expect(voteChartRow({ chamber: 'Senate', roll: 1 }, { ...rc, question: 'Q' }).question).toBe('Q');
    expect(voteChartRow({ chamber: 'Senate', roll: 1 }, rc).question).toBe('');
  });
});

describe('voteScene', () => {
  const row = (label: string, parties: VoteChartRow['parties'], result = 'Passed'): VoteChartRow => ({ label, short: 'Jan 1', date: 'Jan 1, 2024', question: 'On passage', result, parties });
  const votes = [
    row('House #1', { D: { yes: 200, no: 10 }, R: { yes: 5, no: 210 } }),
    row('Senate #2', { D: { yes: 50, no: 0 }, R: { yes: 49, no: 1 }, I: { yes: 0, no: 0 } }, ''),
    row('House #3', { R: { yes: 1, no: 1 } }),
  ];

  it.each(WIDTHS)('draws a dot per party per roll call at %i px', (w) => {
    expect(sceneText(voteScene({ votes }, w))).toMatchSnapshot();
  });

  it('picks the roll call by index and thins labels when crowded', () => {
    const s = voteScene({ votes }, 400);
    expect(s.targets.map((t) => t.pick)).toEqual([0, 1, 2]);
    const crowded = voteScene({ votes: Array.from({ length: 30 }, (_, i) => row(`#${i}`, { D: { yes: 1, no: 0 } })) }, 400);
    const labels = crowded.marks.flatMap((mk) => (mk.kind === 'g' ? mk.marks : [])).filter((mk) => mk.kind === 'text' && mk.text.startsWith('#'));
    expect(labels.length).toBeLessThan(30);
  });

  it('tables and legends only parties with votes', () => {
    expect(voteTable({ votes })).toEqual({
      caption: 'Share of each party voting Yes on each roll call',
      columns: ['Roll call', 'Date', 'Question', 'Democrats Yes', 'Republicans Yes'],
      rows: [
        ['House #1', 'Jan 1, 2024', 'On passage', '200–10 (95%)', '5–210 (2%)'],
        ['Senate #2', 'Jan 1, 2024', 'On passage', '50–0 (100%)', '49–1 (98%)'],
        ['House #3', 'Jan 1, 2024', 'On passage', '', '1–1 (50%)'],
      ],
    });
    expect(voteLegend({ votes }).map((l) => l.text)).toEqual(['Democrats', 'Republicans']);
    expect(voteLegend({ votes: [] })).toEqual([]);
  });
});
