'use client';

import {
  barRows,
  CALENDAR_SHADES,
  calendarScene,
  calendarTable,
  congressBarsScene,
  congressBarsTable,
  MARGINS_LEGEND,
  marginBarsScene,
  marginBarsTable,
  marginsScene,
  marginsTable,
  monthBarsScene,
  monthBarsTable,
  PARTY_MAP_LEGEND,
  partyMapScene,
  partyMapTable,
  RECORD_LEGEND,
  recordScene,
  recordTable,
  shareBar,
  treemapScene,
  treemapTable,
  type BarRow,
  type CalendarMeeting,
  type CalendarProps,
  type CalendarPick,
  type MarginBar,
  type MarginVote,
  type PartyPoint,
  type RecordIssueBar,
  type Tile,
} from '@congress/core/charts/viz';
import type { LegendItem } from '@congress/core/charts/scene';
import { ChartFrame, Legend, legendOf } from './core';
import { SceneSvg } from './draw';

// Charts for the Browse pages, /votes and member pages (geometry in @congress/core/charts/viz):
//   PartyMap:        roll calls by share of each party voting Yea
//   MarginBars:      roll calls in date order, bar height = Yes minus No
//   BarRows:         labelled horizontal bars (nomination pipeline, bill stages)
//   ShareBar:        one 100% bar split by row
//   MarginsChart:    Senate nomination votes by date and margin
//   CalendarHeatmap: committee meetings per day, one strip per chamber
//   RecordChart:     Congressional Record pages per issue, stacked by section
//   Treemap:         sponsored bills by policy area (optional party strip per tile)
//   MonthBars:       a small count-per-month bar strip
//   CongressBars:    the same per Congress
// They re-render as their data props grow (the charts fill in as details arrive).

export {
  QUADRANTS,
  RECORD_SECTIONS,
  type BarRow,
  type CalendarMeeting,
  type CalendarStrip,
  type MarginBar,
  type MarginVote,
  type PartyPoint,
  type RecordIssueBar,
  type RecordPages,
  type Tile,
} from '@congress/core/charts/viz';

// ---------- party-line map ----------

export function PartyMap({
  points,
  onSelect,
  label,
  legend = PARTY_MAP_LEGEND,
}: {
  points: PartyPoint[];
  onSelect: (i: number) => void;
  label?: string;
  /** Legend items; null hides it (when the card shows its own). */
  legend?: LegendItem[] | null;
}) {
  return (
    <>
      {legend && <Legend items={legendOf(legend)} />}
      <ChartFrame name="party-map" draw={(w) => <SceneSvg name="party-map" scene={partyMapScene({ points, label }, w)} onPick={onSelect} />} table={() => partyMapTable({ points })} />
    </>
  );
}

// ---------- roll-call margins ----------

export function MarginBars({ bars, onSelect, label }: { bars: MarginBar[]; onSelect: (i: number) => void; label?: string }) {
  return <ChartFrame name="vote-margins" draw={(w) => <SceneSvg name="vote-margins" scene={marginBarsScene({ bars, label }, w)} onPick={onSelect} />} table={() => marginBarsTable({ bars })} />;
}

// ---------- labelled bars ----------

export function BarRows({ rows, selected = null, onPick, max }: { rows: BarRow[]; selected?: string | null; onPick?: (key: string) => void; max?: number }) {
  return (
    <div className="bar-rows">
      {barRows(rows, max).map((r) => (
        <div key={r.key} className="contents">
          {onPick ? (
            <button type="button" className={`bar-label${selected === r.key ? ' active' : ''}`} aria-pressed={selected === r.key} onClick={() => onPick(r.key)}>
              {r.label}
            </button>
          ) : (
            <span className="bar-label">{r.label}</span>
          )}
          <span className="bar-track">
            <span className="bar-fill" style={{ width: `${r.fill * 100}%`, background: r.color }} />
          </span>
          <span className="text-right text-body font-semibold tabular-nums">{r.n.toLocaleString()}</span>
          <span className="bar-note text-small text-muted">{r.note || ''}</span>
        </div>
      ))}
    </div>
  );
}

export function ShareBar({ rows }: { rows: BarRow[] }) {
  return (
    <div className="breakdown" aria-hidden="true">
      {shareBar(rows).map((r) => (
        <span key={r.key} style={{ width: `${r.share * 100}%`, background: r.color }} />
      ))}
    </div>
  );
}

// ---------- Senate vote margins ----------

export function MarginsChart({ votes, start, end, onSelect }: { votes: MarginVote[]; start: number; end: number; onSelect: (i: number) => void }) {
  return (
    <>
      <Legend items={legendOf(MARGINS_LEGEND)} />
      <ChartFrame name="nomination-votes" draw={(w) => <SceneSvg name="nomination-votes" scene={marginsScene({ votes, start, end }, w)} onPick={onSelect} />} table={() => marginsTable({ votes })} />
    </>
  );
}

// ---------- committee calendar ----------

export function CalendarHeatmap<M extends CalendarMeeting>({ onPick, ...props }: CalendarProps<M> & { onPick: (p: CalendarPick<M>) => void }) {
  return (
    <>
      <div className="legend chart-legend">
        <span>Fewer</span>
        {CALENDAR_SHADES.map((s, lv) => (
          <span key={lv}>
            <i style={{ background: s.color, ...(s.opacity != null ? { opacity: s.opacity } : {}), borderRadius: 3 }} />
          </span>
        ))}
        <span>More</span>
      </div>
      <ChartFrame name="meeting-calendar" draw={(w) => <SceneSvg name="meeting-calendar" scene={calendarScene(props, w)} onPick={onPick} />} table={() => calendarTable(props)} />
    </>
  );
}

// ---------- Congressional Record pages ----------

export function RecordChart({ issues, onSelect }: { issues: RecordIssueBar[]; onSelect: (i: number) => void }) {
  return (
    <>
      <Legend items={legendOf(RECORD_LEGEND)} />
      <ChartFrame name="record-pages" draw={(w) => <SceneSvg name="record-pages" scene={recordScene({ issues }, w)} onPick={onSelect} />} table={() => recordTable({ issues })} />
    </>
  );
}

// ---------- treemap ----------

export function Treemap({
  tiles,
  selected,
  onPick,
  height,
  label,
}: {
  tiles: Tile[];
  selected: string | null;
  onPick: (key: string) => void;
  height?: number;
  label?: string;
}) {
  return <ChartFrame name="policy-areas" draw={(w) => <SceneSvg name="policy-areas" scene={treemapScene({ tiles, selected, height, label }, w)} onPick={onPick} />} table={() => treemapTable({ tiles })} />;
}

// ---------- monthly counts ----------

export function MonthBars({ months }: { months: { t: number; n: number }[] }) {
  return <ChartFrame name="bills-by-month" draw={(w) => <SceneSvg name="bills-by-month" scene={monthBarsScene({ months }, w)} />} table={() => monthBarsTable({ months })} />;
}

// ---------- counts per Congress ----------

export function CongressBars({ rows, onPick }: { rows: { congress: number; n: number }[]; onPick?: (congress: number) => void }) {
  return <ChartFrame name="bills-by-congress" draw={(w) => <SceneSvg name="bills-by-congress" scene={congressBarsScene({ rows, pickable: !!onPick }, w)} onPick={onPick} />} table={() => congressBarsTable({ rows })} />;
}
