import type { BillAction, BillAmendment, BillCosponsor, BillDetail } from '@congress/api/types';
import { AMDT_LABEL, DAY_MS, fmtDay, partyKey, PARTY_NAME, plural, toT, type PartyKey, personName } from '../format';
import { milestonesFromActions, SHORT_STAGE, type Progress, type Stage } from '../status';
import type { RollCall } from '../votes';
import { billAmendmentOutcome } from '../bills';
import { countTicks, g, line, r1, rect, text, timeTicks, type DataTable, type LegendItem, type Mark, type Scene, type Target, type Tip } from './scene';

// The bill page's charts:
//   progressScene: stage-by-stage progress, every action, and amendments per day
//   supportScene:  sponsor + cosponsors by party over time (step lines)
//   voteScene:     share of each party voting Yes on each roll call
// and the data each is drawn from (progressData, supportData, voteChartRows).

const PARTIES: PartyKey[] = ['D', 'R', 'I'];
const PARTY_SHORT: Record<PartyKey, string> = { D: 'Dem', R: 'Rep', I: 'Ind' };
const PARTY_TOKEN: Record<PartyKey, string> = { D: 'dem', R: 'rep', I: 'ind' };
export const partyColor = (p: PartyKey) => `var(--${PARTY_TOKEN[p]})`;

// About how wide a character of chart text is (13px Karla), to keep labels inside the chart:
// the dates and counts, and the bold labels at the ends of the support lines.
const TICK_CHAR = 6.5;
const DIGIT_CHAR = 8;
const END_CHAR = 8;
/** The least space between two dates. */
const DATE_GAP = 4;

/**
 * How each date under a chart is anchored. One that would pass an edge is anchored inwards (at
 * the left edge: `undefined`, the start), and a date it would then run into is left out (null).
 */
export function dateAnchors(ticks: { x: number; label: string }[], w: number, textScale = 1): ('middle' | 'end' | undefined | null)[] {
  const boxes = ticks.map(({ x, label }) => {
    const width = label.length * TICK_CHAR * textScale;
    const anchor = x + width / 2 > w ? ('end' as const) : x - width / 2 < 0 ? undefined : ('middle' as const);
    const left = anchor === 'end' ? x - width : anchor ? x - width / 2 : x;
    return { anchor, left, right: left + width };
  });
  const kept = boxes.map(() => true);
  boxes.forEach((b, i) => {
    if (!b.anchor) for (let j = i + 1; j < boxes.length && boxes[j].left < b.right + DATE_GAP; j++) kept[j] = false;
    if (b.anchor === 'end') for (let j = i - 1; j >= 0 && boxes[j].right + DATE_GAP > b.left; j--) kept[j] = false;
  });
  return boxes.map((b, i) => (kept[i] ? b.anchor : null));
}

// ---------- progress & amendments ----------

// An outcome is told by its fill as well as its name: adopted is solid text, rejected is an
// outline, anything else is solid mark. Vote colors are for votes only.
export const OUTCOMES = [
  ['Adopted', 'var(--text)'],
  ['Rejected', 'var(--text)'],
  ['Other', 'var(--mark)'],
] as const;
export type Outcome = (typeof OUTCOMES)[number][0];
export const AMENDMENT_LEGEND: LegendItem[] = OUTCOMES.map(([n, c]) => ({ color: c, text: n === 'Other' ? 'Other / pending' : n, ...(n === 'Rejected' ? { shape: 'ring' as const } : {}) }));
/** The space between two segments of one bar. */
const SEG_GAP = 2;

export type ProgressRow = {
  label: string;
  short: string;
  t: number | null;
  until?: number | null;
  reached: boolean;
  kind: 'stage' | 'law' | 'bad';
  tip?: Tip;
};
export type DayActions = { t: number; texts: string[] };
export type AmendmentMark = { t: number; outcome: Outcome; label: string; text: string };
export type ProgressProps = { rows: ProgressRow[]; actions: DayActions[]; amendments: AmendmentMark[] };

const STAGE_LABEL: Record<string, string> = {
  Introduced: 'Introduced',
  Committee: 'Committee',
  'Passed House': 'Passed House',
  'Passed Senate': 'Passed Senate',
  'To President': 'To President',
  Law: 'Became law',
  Vetoed: 'Vetoed',
  Failed: 'Failed',
};

/** The progress chart's rows, actions and amendments from a bill's actions (null: no actions). */
export function progressData({
  bill,
  actions,
  stages,
  progress,
  amendments,
}: {
  bill: BillDetail;
  actions: BillAction[];
  stages: Stage[];
  progress: Progress;
  amendments: BillAmendment[];
}) {
  if (!actions.length) return null;
  // One row per stage, dated by the first action that reached it.
  const ms = milestonesFromActions(actions, String(bill.type ?? ''));
  if (!ms.has('Introduced') && bill.introducedDate) ms.set('Introduced', { actionDate: bill.introducedDate, text: 'Introduced' });
  const names: Stage[] = [...stages];
  for (const bad of ['Vetoed', 'Failed'] as Stage[]) {
    // A failure a later vote cleared gets no row; a veto stays, even one that was overridden.
    if (!ms.has(bad) || (bad === 'Failed' && progress.terminal !== bad)) continue;
    const li = names.indexOf('Law');
    if (li >= 0) names.splice(li, 0, bad);
    else names.push(bad);
  }
  const lastActionT = Math.max(...actions.map((a) => toT(a.actionDate)));
  const dated = names.filter((n) => ms.has(n)).map((n) => toT(ms.get(n)!.actionDate));
  const rows: ProgressRow[] = names.map((n) => {
    const a = ms.get(n);
    const kind = n === 'Law' ? 'law' : n === 'Vetoed' || n === 'Failed' ? 'bad' : 'stage';
    if (!a) return { label: STAGE_LABEL[n], short: SHORT_STAGE[n] || n, t: null, reached: progress.reached.has(n), kind };
    const t = toT(a.actionDate);
    const later = dated.filter((d) => d > t);
    const until = kind !== 'stage' ? null : later.length ? Math.min(...later) : lastActionT;
    const days = until != null ? Math.round((until - t) / DAY_MS) : null;
    const tip: Tip = [{ head: [{ b: STAGE_LABEL[n] }, ` · ${fmtDay(t)}`] }, { text: a.text || '' }];
    if (days) tip.push({ text: `${days} day${days === 1 ? '' : 's'} ${later.length ? 'until the next stage' : 'since, as of the latest action'}`, muted: true });
    return { label: STAGE_LABEL[n], short: SHORT_STAGE[n] || n, t, until, reached: true, kind, tip };
  });

  const byDay = new Map<number, DayActions>();
  for (const a of actions) {
    const t = toT(a.actionDate);
    if (!byDay.has(t)) byDay.set(t, { t, texts: [] });
    byDay.get(t)!.texts.push(a.text || '');
  }
  const shaped = amendments.map((a) => ({
    t: a.latestAction?.actionDate ? toT(a.latestAction.actionDate) : null,
    outcome: billAmendmentOutcome(a.latestAction?.text),
    label: `${AMDT_LABEL[String(a.type).toLowerCase()] || a.type} ${a.number}`,
    text: a.purpose || a.description || a.latestAction?.text || '',
  }));
  const datedAmdts = shaped.filter((a): a is AmendmentMark => a.t != null);
  const firstT = Math.min(...dated, ...byDay.keys());
  return {
    rows,
    actions: [...byDay.values()],
    amendments: datedAmdts,
    /** Amendments with no dated action (not drawn). */
    undated: shaped.length - datedAmdts.length,
    firstT,
    lastT: lastActionT,
    spanDays: Math.round((lastActionT - firstT) / DAY_MS),
  };
}

function progressSpan({ rows, actions, amendments }: ProgressProps) {
  const ts = [...rows.filter((r) => r.t != null).flatMap((r) => [r.t as number, r.until ?? (r.t as number)]), ...actions.map((a) => a.t), ...amendments.map((a) => a.t)];
  let t0 = Math.min(...ts);
  let t1 = Math.max(...ts);
  if (t1 - t0 < 6 * DAY_MS) {
    t0 -= 3 * DAY_MS;
    t1 += 3 * DAY_MS;
  }
  return [t0, t1] as const;
}

/** `textScale`: how much larger than 13px the chart's text is drawn (a phone's font size). */
export function progressScene(props: ProgressProps, w: number, textScale = 1): Scene {
  const { rows, actions, amendments } = props;
  const [t0, t1] = progressSpan(props);
  const narrow = w < 560;
  // Left of the plot: the row names, and beside them the amendment counts. Right of it: half a
  // date label.
  const L = narrow ? 76 : 118;
  const R = 24;
  const ROW = 28;
  const AH = amendments.length ? 88 : 0;
  const top = 4;
  const actY = top + rows.length * ROW + ROW / 2;
  const amTop = top + (rows.length + 1) * ROW + 12;
  const amBase = amTop + AH;
  const axisY = (AH ? amBase : top + (rows.length + 1) * ROW) + 6;
  const H = axisY + 18;
  const plotW = w - L - R;
  const x = (t: number) => r1(L + ((t - t0) / (t1 - t0)) * plotW);
  const out: Mark[] = [];
  const targets: Target[] = [];
  const target = (tip: Tip) => targets.push({ tip }) - 1;

  const dates = timeTicks(t0, t1, Math.max(2, Math.floor(plotW / 80))).map((k) => ({ x: x(k.t), label: k.label }));
  const anchors = dateAnchors(dates, w, textScale);
  dates.forEach((k, i) => {
    out.push(line(k.x, k.x, top, axisY, 'grid'));
    const anchor = anchors[i];
    if (anchor !== null) out.push(text(k.x, axisY + 14, k.label, 'tick', anchor));
  });

  rows.forEach((r, i) => {
    const y = top + i * ROW + ROW / 2;
    out.push(text(0, y + 4, narrow ? r.short : r.label, `lbl ${r.reached ? '' : 'off'}`));
    out.push(line(L, w - R, y, y, 'track'));
    if (r.t == null) return;
    const color = r.kind === 'law' || r.kind === 'bad' ? 'var(--text)' : 'var(--mark)';
    if (r.until != null && r.until > r.t) out.push(rect(x(r.t), y - 3, r1(x(r.until) - x(r.t)), 6, { cls: 'bar', style: { fill: color } }));
    out.push({ kind: 'circle', cx: x(r.t), cy: y, r: 5.5, cls: 'dot', style: { fill: color } });
    const hw = Math.max(18, (r.until != null ? x(r.until) - x(r.t) : 0) + 18);
    out.push(rect(x(r.t) - 9, y - ROW / 2, hw, ROW, { cls: 'hit', target: target(r.tip || [{ head: [{ b: r.label }] }]) }));
  });

  out.push(text(0, actY + 4, 'Actions', 'lbl'));
  out.push(line(L, w - R, actY, actY, 'track'));
  for (const a of actions) {
    const tip: Tip = [{ head: [{ b: fmtDay(a.t) }] }, { list: a.texts.slice(0, 6) }];
    if (a.texts.length > 6) tip.push({ text: `+${a.texts.length - 6} more`, muted: true });
    out.push(line(x(a.t), x(a.t), actY - 7, actY + 7, 'tickmark'));
    out.push(rect(x(a.t) - 5, actY - ROW / 2, 10, ROW, { cls: 'hit', target: target(tip) }));
  }

  if (AH) {
    // Bucket so bars are wide enough for an outline to show as hollow.
    const pxPerDay = plotW / ((t1 - t0) / DAY_MS);
    const bDays = Math.max(1, Math.ceil(8 / pxPerDay));
    const buckets = new Map<number, AmendmentMark[]>();
    for (const a of amendments) {
      const b = Math.floor((a.t - t0) / (bDays * DAY_MS));
      if (!buckets.has(b)) buckets.set(b, []);
      buckets.get(b)!.push(a);
    }
    const max = Math.max(...[...buckets.values()].map((l) => l.length));
    const ticks = countTicks(max, 2);
    const yv = (v: number) => r1(amBase - (v / ticks[ticks.length - 1]) * (AH - 4));
    out.push(text(0, amTop + AH / 2, narrow ? 'Amdts.' : 'Amendments', 'lbl'));
    if (!narrow) out.push(text(0, amTop + AH / 2 + 15, `per ${bDays === 1 ? 'day' : `${bDays} days`}`, 'tick'));
    for (const v of ticks) {
      out.push(line(L, w - R, yv(v), yv(v), `grid ${v ? '' : 'base'}`));
      if (v) out.push(text(L - 6, yv(v) + 4, String(v), 'tick', 'end'));
    }
    const barW = Math.min(14, Math.max(6, bDays * pxPerDay - 2));
    for (const [b, list] of buckets) {
      const bt = t0 + b * bDays * DAY_MS;
      const cx = x(bt) + ((bDays - 1) * pxPerDay) / 2;
      let acc = 0;
      const counts: Record<string, number> = {};
      for (const [name, color] of OUTCOMES) {
        const n = list.filter((a) => a.outcome === name).length;
        counts[name] = n;
        if (!n) continue;
        const h = Math.max(1, yv(acc) - yv(acc + n) - (acc ? SEG_GAP : 0));
        // The outline is drawn inside the segment's box, so both kinds are the same size.
        const inset = name === 'Rejected' ? 0.75 : 0;
        out.push(
          rect(r1(cx - barW / 2) + inset, yv(acc + n) + inset, r1(barW - 2 * inset), r1(Math.max(1, h - 2 * inset)), {
            cls: 'seg',
            style: inset ? { fill: 'none', stroke: color, strokeWidth: 1.5 } : { fill: color, stroke: 'none' },
          }),
        );
        acc += n;
      }
      const when = bDays === 1 ? fmtDay(bt) : `${fmtDay(bt)} – ${fmtDay(bt + (bDays - 1) * DAY_MS)}`;
      const tip: Tip = [
        { head: [{ b: when }] },
        {
          text: `${plural(list.length, 'amendment')}: ${OUTCOMES.filter(([n]) => counts[n])
            .map(([n]) => `${counts[n]} ${n.toLowerCase()}`)
            .join(', ')}`,
        },
        { list: list.slice(0, 5).map((a) => [{ b: a.label }, ` (${a.outcome.toLowerCase()})${a.text ? ` ${a.text.length > 110 ? a.text.slice(0, 110) + '…' : a.text}` : ''}`]) },
      ];
      if (list.length > 5) tip.push({ text: `+${list.length - 5} more`, muted: true });
      out.push(rect(r1(cx - Math.max(5, barW / 2)), amTop, Math.max(10, barW), AH, { cls: 'hit', target: target(tip) }));
    }
  }

  return { w, h: H, label: 'Timeline of bill stages, actions and amendments', marks: out, targets };
}

export function progressTable({ rows, actions, amendments }: ProgressProps): DataTable {
  return {
    caption: 'Bill stages, actions and amendments by date',
    columns: ['Date', 'What'],
    rows: [
      ...rows.filter((r) => r.t != null).map((r) => [r.t as number, `${r.label}`] as const),
      ...actions.flatMap((a) => a.texts.map((t) => [a.t, t] as const)),
      ...amendments.map((a) => [a.t, `${a.label} (${a.outcome.toLowerCase()})${a.text ? ` ${a.text}` : ''}`] as const),
    ]
      .sort((a, b) => a[0] - b[0])
      .map(([t, what]) => [fmtDay(t), what]),
  };
}

// ---------- support over time ----------

export type SupportEvent = { t: number; party: PartyKey; delta: 1 | -1; name: string; sponsor?: true };
export type SupportProps = { events: SupportEvent[]; start: number; end: number };

/** The sponsor and cosponsors as party counts, and the support chart's events. */
export function supportData(bill: BillDetail, cosponsors: BillCosponsor[]) {
  const sponsor = bill.sponsors?.[0];
  const active = cosponsors.filter((c) => !c.sponsorshipWithdrawnDate);
  const supporters = [...(sponsor ? [sponsor] : []), ...active];
  const counts: Partial<Record<PartyKey, number>> = {};
  for (const sp of supporters) counts[partyKey(sp.party)] = (counts[partyKey(sp.party)] || 0) + 1;
  const events: SupportEvent[] = [];
  if (sponsor && bill.introducedDate) events.push({ t: toT(bill.introducedDate), party: partyKey(sponsor.party), delta: 1, name: `${sponsor.fullName} (sponsor)`, sponsor: true });
  for (const c of cosponsors) {
    const ev = { party: partyKey(c.party), name: personName(c) };
    if (c.sponsorshipDate) events.push({ ...ev, t: toT(c.sponsorshipDate), delta: 1 });
    if (c.sponsorshipWithdrawnDate) events.push({ ...ev, t: toT(c.sponsorshipWithdrawnDate), delta: -1 });
  }
  const end = bill.latestAction?.actionDate ? toT(bill.latestAction.actionDate) : 0;
  return {
    sponsor,
    active,
    supporters,
    counts,
    bipartisan: !!(counts.D && counts.R),
    events,
    start: events[0]?.t ?? end,
    end,
  };
}

/** Supporter counts by party, as a stacked bar's shares and one bar per party (PartyBars). */
export function partyBars(counts: Partial<Record<PartyKey, number>>, total: number) {
  // Only parties with a non-zero count, so counts[p]! below is a number.
  const parties = PARTIES.filter((p) => counts[p]);
  const max = Math.max(1, ...parties.map((p) => counts[p]!));
  return {
    label: parties.map((p) => `${PARTY_NAME[p]} ${counts[p]}`).join(', '),
    rows: parties.map((p) => ({ party: p, name: PARTY_NAME[p], n: counts[p]!, share: total ? counts[p]! / total : 0, of: counts[p]! / max })),
  };
}

function supportStates({ events }: SupportProps) {
  const parties = PARTIES.filter((p) => events.some((e) => e.party === p));
  const byDay = new Map<number, { t: number; joined: SupportEvent[]; left: SupportEvent[] }>();
  for (const e of [...events].sort((a, b) => a.t - b.t)) {
    if (!byDay.has(e.t)) byDay.set(e.t, { t: e.t, joined: [], left: [] });
    (e.delta > 0 ? byDay.get(e.t)!.joined : byDay.get(e.t)!.left).push(e);
  }
  const counts = Object.fromEntries(parties.map((p) => [p, 0])) as Record<PartyKey, number>;
  const states = [...byDay.values()].map((d) => {
    for (const e of [...d.joined, ...d.left]) counts[e.party] += e.delta;
    return { ...d, counts: { ...counts } };
  });
  return { parties, states };
}

const PARTY_NOUN: Record<PartyKey, string> = { D: 'Democrat', R: 'Republican', I: 'Independent' };

/** The support chart in a sentence, for screen readers: who, how many of each party, and when. */
function supportSentence(events: SupportEvent[], states: ReturnType<typeof supportStates>['states'], end: number) {
  const { t, counts } = states[states.length - 1];
  const sponsor = events.some((e) => e.sponsor);
  const byParty = PARTIES.filter((p) => counts[p]);
  const cosponsors = byParty.reduce((n, p) => n + counts[p], 0) - (sponsor ? 1 : 0);
  const from = fmtDay(states[0].t);
  const to = fmtDay(Math.max(end, t));
  const who = `${sponsor ? 'the sponsor and ' : ''}${plural(cosponsors, 'active cosponsor')}`;
  const split = byParty.length ? `: ${byParty.map((p) => plural(counts[p], PARTY_NOUN[p])).join(', ')}` : '';
  return `Support over time, ${from === to ? `on ${from}` : `from ${from} to ${to}`}, ${who}${split}`;
}

/** null when there are no events. */
export function supportScene(props: SupportProps, w: number, textScale = 1): Scene | null {
  const { start, end } = props;
  const { parties, states } = supportStates(props);
  if (!states.length) return null;
  const t0 = Math.min(start, states[0].t);
  let t1 = Math.max(end || 0, states[states.length - 1].t);
  if (t1 - t0 < 6 * DAY_MS) t1 = t0 + 6 * DAY_MS;
  const maxV = Math.max(...states.flatMap((st) => Object.values(st.counts)));
  const yTicks = countTicks(maxV);
  const final = states[states.length - 1].counts;

  // Larger text needs wider margins: for the counts at the left and the labels at the lines' ends.
  const room = (s: string, char: number) => (textScale > 1 ? Math.ceil(s.length * char * textScale) : 0);
  const L = Math.max(34, 10 + room(String(yTicks[yTicks.length - 1]), DIGIT_CHAR));
  const R = Math.max(76, 22 + Math.max(0, ...parties.map((p) => room(`${PARTY_SHORT[p]} ${final[p]}`, END_CHAR))));
  const top = 10;
  const PH = w < 560 ? 170 : 210;
  const base = top + PH;
  // The dates sit under the chart, lower with larger text so they clear the labels above.
  const dateY = base + 4 + 13 * textScale;
  const H = dateY + 7 * textScale;
  const plotW = w - L - R;
  const x = (t: number) => r1(L + ((t - t0) / (t1 - t0)) * plotW);
  const y = (v: number) => r1(base - (v / yTicks[yTicks.length - 1]) * PH);

  // Direct labels at the right edge, nudged apart so they don't collide.
  const labels = parties.map((p) => ({ p, y: y(final[p]) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 15 * textScale);
  /* v8 ignore next -- there is a state, so there is at least one party and one label */
  const overflow = labels.length ? labels[labels.length - 1].y - base : 0;
  if (overflow > 0) labels.forEach((l) => (l.y -= overflow));

  const dates = timeTicks(t0, t1, Math.max(2, Math.floor(plotW / 80))).map((k) => ({ x: x(k.t), label: k.label }));
  const anchors = dateAnchors(dates, w, textScale);

  const marks: Mark[] = [
    ...yTicks.map((v) => g([line(L, w - R, y(v), y(v), `grid ${v ? '' : 'base'}`), text(L - 8, y(v) + 4, String(v), 'tick', 'end')])),
    ...dates.map((k, i) => {
      const anchor = anchors[i];
      return g([line(k.x, k.x, base, base + 4, 'tickmark'), ...(anchor !== null ? [text(k.x, dateY, k.label, 'tick', anchor)] : [])]);
    }),
    ...parties.map((p): Mark => {
      let d = `M${x(t0)},${y(0)}`;
      for (const st of states) d += `H${x(st.t)}V${y(st.counts[p])}`;
      d += `H${x(t1)}`;
      return { kind: 'path', d, cls: 'line', style: { stroke: partyColor(p) } };
    }),
    ...labels.map((l) => g([line(w - R + 6, w - R + 16, l.y, l.y, 'key', { stroke: partyColor(l.p) }), text(w - R + 20, l.y + 4, `${PARTY_SHORT[l.p]} ${final[l.p]}`, 'lbl')])),
  ];

  // The verb already says how many: those with no name are only part of "and N more".
  const who = (list: SupportEvent[], verb: string): Tip => {
    const names = list.map((e) => e.name).filter(Boolean).slice(0, 4);
    const rest = list.length - names.length;
    const text = names.length ? `${verb} ${names.join('; ')}${rest ? ` and ${rest} more` : ''}` : verb.replace(/:$/, '');
    return list.length ? [{ text, muted: true }] : [];
  };

  return {
    w,
    h: H,
    label: supportSentence(props.events, states, end),
    marks,
    targets: [],
    scrub: {
      x: L,
      y: top,
      width: plotW,
      height: PH,
      points: states.map((b) => {
        const total = parties.reduce((n, p) => n + b.counts[p], 0);
        return {
          x: x(b.t),
          tip: [
            { head: [{ b: fmtDay(b.t) }] },
            { table: [...parties.map((p) => [partyColor(p), PARTY_NAME[p], b.counts[p]] as [string, string, number]), [null, 'Total', total]] },
            ...who(b.joined, `+${b.joined.length} joined:`),
            ...who(b.left, `−${b.left.length} withdrew:`),
          ],
          marks: [
            line(x(b.t), x(b.t), top, base, 'crossline'),
            ...parties.map((p): Mark => ({ kind: 'circle', r: 4.5, cls: 'dot', cx: x(b.t), cy: y(b.counts[p]), style: { fill: partyColor(p) } })),
          ],
        };
      }),
    },
  };
}

export function supportTable(props: SupportProps): DataTable {
  const { parties, states } = supportStates(props);
  return {
    caption: 'Supporters by party over time',
    columns: ['Date', ...parties.map((p) => PARTY_NAME[p]), 'Joined', 'Withdrew'],
    rows: states.map((st) => [fmtDay(st.t), ...parties.map((p) => st.counts[p]), st.joined.length, st.left.length]),
    numeric: [false, ...parties.map(() => true), true, true],
  };
}

// ---------- roll-call Yes share by party ----------

export type VoteChartRow = {
  label: string;
  short: string;
  date: string;
  question: string;
  result: string;
  parties: Partial<Record<PartyKey, { yes: number; no: number }>>;
};
export type VoteChartProps = { votes: VoteChartRow[] };

/** A bill's loaded roll calls as chart rows, oldest first (`v`: the roll call reference). */
export function voteChartRow(v: { chamber: string; roll: number; date?: string; label?: string }, data: RollCall): VoteChartRow {
  const parties: VoteChartRow['parties'] = {};
  for (const m of data.members) {
    const c = (parties[partyKey(m.party)] ??= { yes: 0, no: 0 });
    if (m.vote === 'Yes') c.yes++;
    else if (m.vote === 'No') c.no++;
  }
  return chartRow(v, data.question || v.label || '', data.result, parties);
}

/** The same row from party totals already counted. */
export function chartRow(v: { chamber: string; roll: number; date?: string }, question: string, result: string, parties: VoteChartRow['parties']): VoteChartRow {
  return {
    label: `${v.chamber} #${v.roll}`,
    short: new Date(toT(v.date)).toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' }),
    date: fmtDay(toT(v.date)),
    question,
    result,
    parties,
  };
}

const share = (c?: { yes: number; no: number }) => (c && c.yes + c.no ? c.yes / (c.yes + c.no) : null);
const voteParties = (votes: VoteChartRow[]) => PARTIES.filter((p) => votes.some((v) => v.parties[p] && v.parties[p]!.yes + v.parties[p]!.no));
export const voteLegend = ({ votes }: VoteChartProps): LegendItem[] => voteParties(votes).map((p) => ({ color: partyColor(p), text: PARTY_NAME[p] }));

export function voteScene({ votes }: VoteChartProps, w: number): Scene {
  const parties = voteParties(votes);
  const L = 42;
  // Half of the longest roll-call label ("Senate #372"), for one under the last point.
  const R = 32;
  const top = 10;
  const PH = 170;
  const base = top + PH;
  const H = base + 36;
  const plotW = w - L - R;
  const band = plotW / votes.length;
  const every = Math.max(1, Math.ceil((votes.length * 80) / plotW));
  const dodge: Record<PartyKey, number> = band > 30 ? { D: -7, I: 0, R: 7 } : { D: 0, I: 0, R: 0 };
  const y = (f: number) => r1(base - f * PH);
  const targets: Target[] = [];
  const marks: Mark[] = [0, 0.5, 1].map((f) => g([line(L, w - R, y(f), y(f), `grid ${f === 0.5 ? 'mid' : f ? '' : 'base'}`), text(L - 8, y(f) + 4, `${f * 100}%`, 'tick', 'end')]));
  votes.forEach((v, i) => {
    const cx = L + band * (i + 0.5);
    const pts = parties.map((p) => ({ p, f: share(v.parties[p]) })).filter((d): d is { p: PartyKey; f: number } => d.f != null);
    const fs = pts.map((d) => d.f);
    const tip: Tip = [{ head: [{ b: `${v.label} · ${v.date}` }] }, { text: v.question }];
    if (v.result) tip.push({ text: v.result, muted: true });
    tip.push({
      table: parties
        .filter((p) => v.parties[p])
        .map((p) => {
          const c = v.parties[p]!;
          const f = share(c);
          return [partyColor(p), PARTY_NAME[p], `${c.yes}–${c.no}`, f == null ? '' : Math.round(f * 100) + '% yes'];
        }),
    });
    tip.push({ hint: 'Click to jump to this vote' });
    const t = targets.push({ tip, pick: i }) - 1;
    const inner: Mark[] = [];
    if (pts.length > 1) inner.push(line(r1(cx), r1(cx), y(Math.min(...fs)), y(Math.max(...fs)), 'span'));
    for (const d of pts) inner.push({ kind: 'circle', cls: 'dot', r: 5.5, cx: r1(cx + dodge[d.p]), cy: y(d.f), style: { fill: partyColor(d.p) } });
    if (i % every === 0) inner.push(text(r1(cx), base + 15, v.label, 'tick', 'middle'), text(r1(cx), base + 29, v.short, 'tick faint', 'middle'));
    inner.push(rect(r1(L + band * i), top - 6, r1(band), PH + 12, { cls: 'hit', target: t }));
    marks.push(g(inner));
  });
  const [first, last] = [votes[0].date, votes[votes.length - 1].date];
  const label = `Share of each party voting Yes on ${plural(votes.length, 'roll call')}, ${first === last ? `on ${first}` : `from ${first} to ${last}`}`;
  return { w, h: H, label, marks, targets };
}

export function voteTable({ votes }: VoteChartProps): DataTable {
  const parties = voteParties(votes);
  return {
    caption: 'Share of each party voting Yes on each roll call',
    columns: ['Roll call', 'Date', 'Question', ...parties.map((p) => `${PARTY_NAME[p]} Yes`)],
    rows: votes.map((v) => [
      v.label,
      v.date,
      v.question,
      ...parties.map((p) => {
        const c = v.parties[p];
        const f = share(c);
        return c && f != null ? `${c.yes}–${c.no} (${Math.round(f * 100)}%)` : '';
      }),
    ]),
  };
}
