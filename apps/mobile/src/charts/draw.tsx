import { memo, useMemo, useState, type ReactElement } from 'react';
import { Pressable, useWindowDimensions } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { type, type Palette } from '@congress/ui/tokens';
import { tipText, type Mark, type MarkStyle, type Scene } from '@congress/core/charts/scene';
import { FACES, useTheme } from '~/theme';
import { resolveColor } from './colors';
import { hideChartTip, showChartTip, useChartId, useChartTip } from './tip';

// Draws a chart Scene (@congress/core/charts/scene) with react-native-svg: the same marks
// the web draws as <svg> (apps/web/components/charts/draw.tsx), with the web's .chart
// class styles (app/globals.css) as CLASS_STYLES. Marks render once per scene/scheme (a
// memoised tree, no handler per mark, so charts with hundreds of marks stay
// cheap); a single Pressable over the chart hit-tests a tap against the targets' shapes
// and shows the tip (./tip.tsx).

/** How much chart text follows the system font size: up to 1.35×, so labels stay in their margins. */
export const useChartFontScale = () => Math.min(1.35, Math.max(1, useWindowDimensions().fontScale));

type ClassStyle = MarkStyle & { strokeDasharray?: number[]; strokeLinecap?: 'round'; strokeLinejoin?: 'round'; font?: 'chart'; weight?: 400 | 500 | 700; none?: boolean };

// app/globals.css's `.chart .<class>` rules.
const CLASS_STYLES: Record<string, ClassStyle> = {
  grid: { stroke: 'var(--border)', strokeWidth: 1 },
  'grid base': { stroke: 'var(--muted)', strokeOpacity: 0.5, strokeWidth: 1 },
  'grid mid': { stroke: 'var(--muted)', strokeOpacity: 0.6, strokeWidth: 1, strokeDasharray: [3, 3] },
  tick: { fill: 'var(--muted)', font: 'chart', weight: 500 },
  'tick faint': { fill: 'var(--muted)', font: 'chart', weight: 500, opacity: 0.75 },
  lbl: { fill: 'var(--text)', font: 'chart', weight: 700 },
  'lbl off': { fill: 'var(--muted)', font: 'chart', weight: 400 },
  track: { stroke: 'var(--border)', strokeWidth: 1, strokeDasharray: [2, 4] },
  bar: { opacity: 0.4 },
  dot: { stroke: 'var(--surface)', strokeWidth: 2 },
  tickmark: { stroke: 'var(--muted)', strokeWidth: 2, strokeLinecap: 'round' },
  seg: { stroke: 'var(--surface)', strokeWidth: 1 },
  line: { fill: 'none', strokeWidth: 2, strokeLinejoin: 'round' },
  key: { strokeWidth: 3, strokeLinecap: 'round' },
  span: { stroke: 'var(--border)', strokeWidth: 2 },
  crossline: { stroke: 'var(--muted)', strokeWidth: 1, strokeDasharray: [3, 3] },
  hit: { none: true },
};
// 'grid ' / 'lbl ' (an empty modifier) is the plain class.
const classStyle = (cls?: string): ClassStyle => (cls ? (CLASS_STYLES[cls.trim().replace(/\s+/g, ' ')] ?? CLASS_STYLES[cls.trim().split(' ')[0]] ?? {}) : {});
// The web's `.on-page .chart .dot`: on the page background a dot's ring takes its colour.
const ON_PAGE: Record<string, ClassStyle> = { dot: { stroke: 'var(--bg)' }, seg: { stroke: 'var(--bg)' } };
const FONT_PX = { chart: type.phone.chart.fontSize } as const;

function drawMarks(marks: Mark[], palette: Palette, scale: number, onPage: boolean, keyPrefix = ''): ReactElement[] {
  const out: ReactElement[] = [];
  marks.forEach((m, i) => {
    const key = keyPrefix + i;
    const c = classStyle(m.cls);
    if (c.none) return;
    const s = { ...c, ...(onPage && m.cls ? ON_PAGE[m.cls] : undefined), ...m.style };
    const col = (v?: string) => (v === 'none' ? 'none' : resolveColor(v, palette));
    const paint = {
      fill: col(s.fill),
      fillOpacity: s.fillOpacity,
      stroke: col(s.stroke),
      strokeWidth: s.strokeWidth,
      strokeOpacity: s.strokeOpacity,
      strokeDasharray: c.strokeDasharray,
      strokeLinecap: c.strokeLinecap,
      strokeLinejoin: c.strokeLinejoin,
      opacity: s.opacity,
    };
    switch (m.kind) {
      case 'line':
        out.push(<Line key={key} {...paint} x1={m.x1} x2={m.x2} y1={m.y1} y2={m.y2} />);
        break;
      case 'rect':
        out.push(<Rect key={key} {...paint} x={m.x} y={m.y} width={Math.max(0, m.width)} height={Math.max(0, m.height)} rx={m.rx} />);
        break;
      case 'circle':
        out.push(<Circle key={key} {...paint} cx={m.cx} cy={m.cy} r={m.r} />);
        break;
      case 'path':
        out.push(<Path key={key} {...paint} fill={paint.fill ?? 'none'} d={m.d} />);
        break;
      case 'text': {
        const font = c.font ?? 'chart';
        out.push(
          <SvgText
            key={key}
            {...paint}
            fill={paint.fill ?? resolveColor('var(--text)', palette)}
            x={m.x}
            y={m.y}
            textAnchor={m.anchor}
            transform={m.transform}
            fontSize={FONT_PX[font] * scale}
            fontFamily={FACES.sans[c.weight ?? 500]}
          >
            {m.text}
          </SvgText>,
        );
        break;
      }
      case 'g':
        out.push(<G key={key}>{drawMarks(m.marks, palette, scale, onPage, `${key}.`)}</G>);
        break;
    }
  });
  return out;
}

// ---------- hit testing ----------

type Region = { target: number; x0: number; y0: number; x1: number; y1: number; circle?: { cx: number; cy: number; r: number } };

function bbox(m: Mark): [number, number, number, number] | null {
  switch (m.kind) {
    case 'rect':
      return [m.x, m.y, m.x + m.width, m.y + m.height];
    case 'circle':
      return [m.cx - m.r, m.cy - m.r, m.cx + m.r, m.cy + m.r];
    case 'g': {
      const boxes = m.marks.map(bbox).filter((b): b is [number, number, number, number] => !!b);
      if (!boxes.length) return null;
      return [Math.min(...boxes.map((b) => b[0])), Math.min(...boxes.map((b) => b[1])), Math.max(...boxes.map((b) => b[2])), Math.max(...boxes.map((b) => b[3]))];
    }
    default:
      return null;
  }
}

function regionsOf(marks: Mark[], out: Region[] = []): Region[] {
  for (const m of marks) {
    if (m.target != null) {
      const b = bbox(m);
      if (b) out.push({ target: m.target, x0: b[0], y0: b[1], x1: b[2], y1: b[3], circle: m.kind === 'circle' ? { cx: m.cx, cy: m.cy, r: m.r } : undefined });
    } else if (m.kind === 'g') regionsOf(m.marks, out);
  }
  return out;
}

const SLOP = 14; // a finger is wider than a dot: accept taps this close to a mark

/** The target under (x, y): inside a shape, else the nearest within SLOP (dots by centre). */
function hitTest(regions: Region[], x: number, y: number): number | null {
  let best: { d: number; area: number; t: number } | null = null;
  for (const r of regions) {
    let d: number;
    if (r.circle) d = Math.max(0, Math.hypot(x - r.circle.cx, y - r.circle.cy) - r.circle.r) + Math.hypot(x - r.circle.cx, y - r.circle.cy) * 0.01;
    else d = Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1));
    if (d > SLOP) continue;
    const area = (r.x1 - r.x0) * (r.y1 - r.y0);
    if (!best || d < best.d || (d === best.d && area <= best.area)) best = { d, area, t: r.target };
  }
  return best ? best.t : null;
}

const Marks = memo(function Marks({ marks, palette, scale, onPage }: { marks: Mark[]; palette: Palette; scale: number; onPage: boolean }) {
  return <>{drawMarks(marks, palette, scale, onPage)}</>;
});

/** A Scene as react-native-svg, with tap-to-inspect. `onPick` gets a chosen mark's pick. */
export function SceneView<P>({ scene, onPick, onPage = false }: { scene: Scene<P>; onPick?: (pick: P) => void; onPage?: boolean }) {
  const t = useTheme();
  const scale = useChartFontScale();
  const id = useChartId();
  const shown = useChartTip();
  const [hover, setHover] = useState<number | null>(null);
  const regions = useMemo(() => regionsOf(scene.marks), [scene]);
  const { scrub } = scene;
  const mine = shown?.owner === id;
  const best = scrub && mine && hover != null ? scrub.points[hover] : null;

  return (
    <Pressable
      accessible={false}
      // Android still offers a pressable view to TalkBack, with no name: the chart's words are its sibling's
      importantForAccessibility="no-hide-descendants"
      onPress={(e) => {
        const { locationX: x, locationY: y, pageX, pageY } = e.nativeEvent;
        if (scrub && x >= scrub.x - SLOP && x <= scrub.x + scrub.width + SLOP && y >= scrub.y && y <= scrub.y + scrub.height) {
          let bi = 0;
          scrub.points.forEach((p, i) => {
            if (Math.abs(p.x - x) < Math.abs(scrub.points[bi].x - x)) bi = i;
          });
          setHover(bi);
          showChartTip({ owner: id, tip: scrub.points[bi].tip, x: pageX, y: pageY });
          return;
        }
        const ti = hitTest(regions, x, y);
        if (ti == null) return hideChartTip(id);
        const target = scene.targets[ti];
        const pick = target.pick;
        showChartTip({ owner: id, tip: target.tip, x: pageX, y: pageY, action: pick !== undefined && onPick ? () => onPick(pick) : undefined });
      }}
    >
      <Svg width={scene.w} height={scene.h} viewBox={`0 0 ${scene.w} ${scene.h}`} accessible={false}>
        <Marks marks={scene.marks} palette={t.colors} scale={scale} onPage={onPage} />
        {best && <Marks marks={best.marks} palette={t.colors} scale={scale} onPage={onPage} />}
      </Svg>
    </Pressable>
  );
}

/** A scene's tooltips as text, for an accessibility summary of a few marks. */
export const sceneTips = (scene: Scene<unknown>, n = 3) => scene.targets.slice(0, n).map((x) => tipText(x.tip));
