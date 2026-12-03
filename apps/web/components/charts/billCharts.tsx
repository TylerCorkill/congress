'use client';

import { useState, type ReactNode } from 'react';
import { DAY_MS, fmtDay, PARTY_NAME, plural, type PartyKey } from '@congress/core/format';
import { ChartFrame, countTicks, Legend, r1, Svg, timeTicks, tipProps, TipTable } from './core';
import { hideTip, showTip } from './tooltip';

// The bill page's charts:
//   ProgressChart: stage-by-stage progress, every action, and amendments per day
//   SupportChart:  sponsor + cosponsors by party over time (step lines)
//   VoteChart:     share of each party voting Yes on each roll call

const PARTIES: PartyKey[] = ['D', 'R', 'I'];
const PARTY_SHORT: Record<PartyKey, string> = { D: 'Dem', R: 'Rep', I: 'Ind' };

// ---------- progress & amendments ----------

export const OUTCOMES = [
  ['Adopted', 'var(--yes)'],
  ['Rejected', 'var(--no)'],
  ['Other', 'var(--c-other)'],
] as const;
export type Outcome = (typeof OUTCOMES)[number][0];

export type ProgressRow = {
  label: string;
  short: string;
  t: number | null;
  until?: number | null;
  reached: boolean;
  kind: 'stage' | 'law' | 'bad';
  tip?: ReactNode;
};
export type DayActions = { t: number; texts: string[] };
export type AmendmentMark = { t: number; outcome: Outcome; label: string; text: string };

export const AmendmentLegend = () => <Legend items={OUTCOMES.map(([n, c]) => [c, n === 'Other' ? 'Other / pending' : n])} />;

export function ProgressChart({ rows, actions, amendments }: { rows: ProgressRow[]; actions: DayActions[]; amendments: AmendmentMark[] }) {
  const ts = [
    ...rows.filter((r) => r.t != null).flatMap((r) => [r.t as number, r.until ?? (r.t as number)]),
    ...actions.map((a) => a.t),
    ...amendments.map((a) => a.t),
  ];
  let t0 = Math.min(...ts);
  let t1 = Math.max(...ts);
  if (t1 - t0 < 6 * DAY_MS) {
    t0 -= 3 * DAY_MS;
    t1 += 3 * DAY_MS;
  }

  return (
    <ChartFrame
      draw={(w) => {
        const narrow = w < 560;
        const L = narrow ? 64 : 118;
        const R = 14;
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
        const out: ReactNode[] = [];

        for (const k of timeTicks(t0, t1, Math.max(2, Math.floor(plotW / 80)))) {
          out.push(<line key={`g${k.t}`} className="grid" x1={x(k.t)} x2={x(k.t)} y1={top} y2={axisY} />);
          out.push(
            <text key={`gt${k.t}`} className="tick" x={x(k.t)} y={axisY + 14} textAnchor="middle">
              {k.label}
            </text>,
          );
        }

        rows.forEach((r, i) => {
          const y = top + i * ROW + ROW / 2;
          out.push(
            <text key={`l${i}`} className={`lbl ${r.reached ? '' : 'off'}`} x={0} y={y + 4}>
              {narrow ? r.short : r.label}
            </text>,
          );
          out.push(<line key={`t${i}`} className="track" x1={L} x2={w - R} y1={y} y2={y} />);
          if (r.t == null) return;
          const color = r.kind === 'law' ? 'var(--success)' : r.kind === 'bad' ? 'var(--danger)' : 'var(--accent)';
          if (r.until != null && r.until > r.t) {
            out.push(<rect key={`b${i}`} className="bar" x={x(r.t)} y={y - 3} width={r1(x(r.until) - x(r.t))} height={6} rx={3} style={{ fill: color }} />);
          }
          out.push(<circle key={`d${i}`} cx={x(r.t)} cy={y} r={5.5} className="dot" style={{ fill: color }} />);
          const hw = Math.max(18, (r.until != null ? x(r.until) - x(r.t) : 0) + 18);
          out.push(<rect key={`h${i}`} className="hit" x={x(r.t) - 9} y={y - ROW / 2} width={hw} height={ROW} {...tipProps(r.tip)} />);
        });

        out.push(
          <text key="al" className="lbl" x={0} y={actY + 4}>
            Actions
          </text>,
        );
        out.push(<line key="at" className="track" x1={L} x2={w - R} y1={actY} y2={actY} />);
        for (const a of actions) {
          const tip = (
            <>
              <b>{fmtDay(a.t)}</b>
              <ul>
                {a.texts.slice(0, 6).map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
              {a.texts.length > 6 && <div className="muted">+{a.texts.length - 6} more</div>}
            </>
          );
          out.push(<line key={`am${a.t}`} className="tickmark" x1={x(a.t)} x2={x(a.t)} y1={actY - 7} y2={actY + 7} />);
          out.push(<rect key={`ah${a.t}`} className="hit" x={x(a.t) - 5} y={actY - ROW / 2} width={10} height={ROW} {...tipProps(tip)} />);
        }

        if (AH) {
          // Bucket so bars are at least ~4px wide.
          const pxPerDay = plotW / ((t1 - t0) / DAY_MS);
          const bDays = Math.max(1, Math.ceil(5 / pxPerDay));
          const buckets = new Map<number, AmendmentMark[]>();
          for (const a of amendments) {
            const b = Math.floor((a.t - t0) / (bDays * DAY_MS));
            if (!buckets.has(b)) buckets.set(b, []);
            buckets.get(b)!.push(a);
          }
          const max = Math.max(...[...buckets.values()].map((l) => l.length));
          const ticks = countTicks(max, 2);
          const yv = (v: number) => r1(amBase - (v / ticks[ticks.length - 1]) * (AH - 4));
          out.push(
            <text key="aml" className="lbl" x={0} y={amTop + AH / 2}>
              {narrow ? 'Amdts.' : 'Amendments'}
            </text>,
          );
          if (!narrow)
            out.push(
              <text key="amp" className="tick" x={0} y={amTop + AH / 2 + 15}>
                per {bDays === 1 ? 'day' : `${bDays} days`}
              </text>,
            );
          for (const v of ticks) {
            out.push(<line key={`ag${v}`} className={`grid ${v ? '' : 'base'}`} x1={L} x2={w - R} y1={yv(v)} y2={yv(v)} />);
            if (v)
              out.push(
                <text key={`agt${v}`} className="tick" x={L - 6} y={yv(v) + 4} textAnchor="end">
                  {v}
                </text>,
              );
          }
          const barW = Math.min(14, Math.max(2, bDays * pxPerDay - 2));
          for (const [b, list] of buckets) {
            const bt = t0 + b * bDays * DAY_MS;
            const cx = x(bt) + ((bDays - 1) * pxPerDay) / 2;
            let acc = 0;
            const counts: Record<string, number> = {};
            for (const [name, color] of OUTCOMES) {
              const n = list.filter((a) => a.outcome === name).length;
              counts[name] = n;
              if (!n) continue;
              out.push(
                <rect key={`s${b}${name}`} className="seg" x={r1(cx - barW / 2)} y={yv(acc + n)} width={r1(barW)} height={r1(yv(acc) - yv(acc + n))} style={{ fill: color }} />,
              );
              acc += n;
            }
            const when = bDays === 1 ? fmtDay(bt) : `${fmtDay(bt)} – ${fmtDay(bt + (bDays - 1) * DAY_MS)}`;
            const tip = (
              <>
                <b>{when}</b>
                <div>
                  {plural(list.length, 'amendment')}:{' '}
                  {OUTCOMES.filter(([n]) => counts[n])
                    .map(([n]) => `${counts[n]} ${n.toLowerCase()}`)
                    .join(', ')}
                </div>
                <ul>
                  {list.slice(0, 5).map((a, i) => (
                    <li key={i}>
                      <b>{a.label}</b> ({a.outcome.toLowerCase()}){a.text ? ` ${a.text.length > 110 ? a.text.slice(0, 110) + '…' : a.text}` : ''}
                    </li>
                  ))}
                </ul>
                {list.length > 5 && <div className="muted">+{list.length - 5} more</div>}
              </>
            );
            out.push(<rect key={`sh${b}`} className="hit" x={r1(cx - Math.max(5, barW / 2))} y={amTop} width={Math.max(10, barW)} height={AH} {...tipProps(tip)} />);
          }
        }

        return (
          <Svg w={w} h={H} label="Timeline of bill stages, actions and amendments">
            {out}
          </Svg>
        );
      }}
    />
  );
}

// ---------- support over time ----------

export type SupportEvent = { t: number; party: PartyKey; delta: 1 | -1; name: string };

export function SupportChart({ events, start, end }: { events: SupportEvent[]; start: number; end: number }) {
  const [hover, setHover] = useState<number | null>(null);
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
  if (!states.length) return null;
  const t0 = Math.min(start, states[0].t);
  let t1 = Math.max(end || 0, states[states.length - 1].t);
  if (t1 - t0 < 6 * DAY_MS) t1 = t0 + 6 * DAY_MS;
  const maxV = Math.max(...states.flatMap((s) => Object.values(s.counts)));
  const yTicks = countTicks(maxV);
  const final = states[states.length - 1].counts;

  return (
    <>
      <Legend items={parties.map((p) => [`var(--c-${p})`, PARTY_NAME[p]])} />
      <ChartFrame
        draw={(w) => {
          const L = 34;
          const R = 76;
          const top = 10;
          const PH = w < 560 ? 170 : 210;
          const base = top + PH;
          const H = base + 24;
          const plotW = w - L - R;
          const x = (t: number) => r1(L + ((t - t0) / (t1 - t0)) * plotW);
          const y = (v: number) => r1(base - (v / yTicks[yTicks.length - 1]) * PH);

          // Direct labels at the right edge, nudged apart so they don't collide.
          const labels = parties.map((p) => ({ p, y: y(final[p]) })).sort((a, b) => a.y - b.y);
          for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 15);
          const overflow = labels.length ? labels[labels.length - 1].y - base : 0;
          if (overflow > 0) labels.forEach((l) => (l.y -= overflow));

          const best = hover == null ? null : states[hover];
          const onMove = (e: React.PointerEvent<SVGRectElement>) => {
            const px = e.clientX - (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect().left;
            let bi = 0;
            states.forEach((st, i) => {
              if (Math.abs(x(st.t) - px) < Math.abs(x(states[bi].t) - px)) bi = i;
            });
            setHover(bi);
            const b = states[bi];
            const total = parties.reduce((n, p) => n + b.counts[p], 0);
            const who = (list: SupportEvent[], verb: string) =>
              list.length ? (
                <div className="muted">
                  {verb} {list.slice(0, 4).map((e) => e.name).join('; ')}
                  {list.length > 4 ? ` and ${list.length - 4} more` : ''}
                </div>
              ) : null;
            showTip(
              <>
                <b>{fmtDay(b.t)}</b>
                <TipTable rows={[...parties.map((p) => [`var(--c-${p})`, PARTY_NAME[p], b.counts[p]] as [string, string, number]), [null, 'Total', total]]} />
                {who(b.joined, `+${b.joined.length} joined:`)}
                {who(b.left, `−${b.left.length} withdrew:`)}
              </>,
              e,
            );
          };

          return (
            <Svg w={w} h={H} label={`Supporters by party over time: ${parties.map((p) => `${PARTY_NAME[p]} ${final[p]}`).join(', ')}`}>
              {yTicks.map((v) => (
                <g key={`y${v}`}>
                  <line className={`grid ${v ? '' : 'base'}`} x1={L} x2={w - R} y1={y(v)} y2={y(v)} />
                  <text className="tick" x={L - 8} y={y(v) + 4} textAnchor="end">
                    {v}
                  </text>
                </g>
              ))}
              {timeTicks(t0, t1, Math.max(2, Math.floor(plotW / 80))).map((k) => (
                <g key={`x${k.t}`}>
                  <line className="tickmark" x1={x(k.t)} x2={x(k.t)} y1={base} y2={base + 4} />
                  <text className="tick" x={x(k.t)} y={base + 17} textAnchor="middle">
                    {k.label}
                  </text>
                </g>
              ))}
              {parties.map((p) => {
                let d = `M${x(t0)},${y(0)}`;
                for (const st of states) d += `H${x(st.t)}V${y(st.counts[p])}`;
                d += `H${x(t1)}`;
                return <path key={p} className="line" d={d} style={{ stroke: `var(--c-${p})` }} />;
              })}
              {labels.map((l) => (
                <g key={l.p}>
                  <line x1={w - R + 6} x2={w - R + 16} y1={l.y} y2={l.y} className="key" style={{ stroke: `var(--c-${l.p})` }} />
                  <text className="lbl" x={w - R + 20} y={l.y + 4}>
                    {PARTY_SHORT[l.p]} {final[l.p]}
                  </text>
                </g>
              ))}
              {best && (
                <g>
                  <line className="crossline" x1={x(best.t)} x2={x(best.t)} y1={top} y2={base} />
                  {parties.map((p) => (
                    <circle key={p} r={4.5} className="dot" cx={x(best.t)} cy={y(best.counts[p])} style={{ fill: `var(--c-${p})` }} />
                  ))}
                </g>
              )}
              <rect
                className="hit"
                x={L}
                y={top}
                width={plotW}
                height={PH}
                onPointerMove={onMove}
                onPointerLeave={() => {
                  setHover(null);
                  hideTip();
                }}
              />
            </Svg>
          );
        }}
      />
    </>
  );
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

export function VoteChart({ votes, onSelect }: { votes: VoteChartRow[]; onSelect: (i: number) => void }) {
  const parties = PARTIES.filter((p) => votes.some((v) => v.parties[p] && v.parties[p]!.yes + v.parties[p]!.no));
  const share = (c?: { yes: number; no: number }) => (c && c.yes + c.no ? c.yes / (c.yes + c.no) : null);

  return (
    <>
      <Legend items={parties.map((p) => [`var(--c-${p})`, PARTY_NAME[p]])} />
      <ChartFrame
        draw={(w) => {
          const L = 42;
          const R = 10;
          const top = 10;
          const PH = 170;
          const base = top + PH;
          const H = base + 36;
          const plotW = w - L - R;
          const band = plotW / votes.length;
          const every = Math.max(1, Math.ceil((votes.length * 60) / plotW));
          const dodge: Record<PartyKey, number> = band > 30 ? { D: -7, I: 0, R: 7 } : { D: 0, I: 0, R: 0 };
          const y = (f: number) => r1(base - f * PH);
          return (
            <Svg w={w} h={H} label="Share of each party voting Yes on each roll call">
              {[0, 0.5, 1].map((f) => (
                <g key={f}>
                  <line className={`grid ${f === 0.5 ? 'mid' : f ? '' : 'base'}`} x1={L} x2={w - R} y1={y(f)} y2={y(f)} />
                  <text className="tick" x={L - 8} y={y(f) + 4} textAnchor="end">
                    {f * 100}%
                  </text>
                </g>
              ))}
              {votes.map((v, i) => {
                const cx = L + band * (i + 0.5);
                const pts = parties.map((p) => ({ p, f: share(v.parties[p]) })).filter((d): d is { p: PartyKey; f: number } => d.f != null);
                const fs = pts.map((d) => d.f);
                const tip = (
                  <>
                    <b>
                      {v.label} · {v.date}
                    </b>
                    <div>{v.question}</div>
                    {v.result && <div className="muted">{v.result}</div>}
                    <TipTable
                      rows={parties
                        .filter((p) => v.parties[p])
                        .map((p) => {
                          const c = v.parties[p]!;
                          const f = share(c);
                          return [`var(--c-${p})`, PARTY_NAME[p], `${c.yes}–${c.no}`, f == null ? '' : Math.round(f * 100) + '% yes'];
                        })}
                    />
                    <div className="muted">Click to jump to this vote</div>
                  </>
                );
                return (
                  <g key={i}>
                    {pts.length > 1 && <line className="span" x1={r1(cx)} x2={r1(cx)} y1={y(Math.min(...fs))} y2={y(Math.max(...fs))} />}
                    {pts.map((d) => (
                      <circle key={d.p} className="dot" r={5.5} cx={r1(cx + dodge[d.p])} cy={y(d.f)} style={{ fill: `var(--c-${d.p})` }} />
                    ))}
                    {i % every === 0 && (
                      <>
                        <text className="tick" x={r1(cx)} y={base + 15} textAnchor="middle">
                          {v.label}
                        </text>
                        <text className="tick faint" x={r1(cx)} y={base + 29} textAnchor="middle">
                          {v.short}
                        </text>
                      </>
                    )}
                    <rect className="hit" x={r1(L + band * i)} y={top - 6} width={r1(band)} height={PH + 12} {...tipProps(tip, () => onSelect(i))} />
                  </g>
                );
              })}
            </Svg>
          );
        }}
      />
    </>
  );
}
