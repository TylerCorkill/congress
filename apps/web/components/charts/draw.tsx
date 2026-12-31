'use client';

import { Fragment, useState, type ReactNode } from 'react';
import { useTrack, type ChartName } from '@congress/core/analytics';
import type { Mark, Scene, Tip, TipText } from '@congress/core/charts/scene';
import { Svg, tipProps, TipTable } from './core';
import { hideTip, showTip } from './tooltip';

// Draws a chart Scene (@congress/core/charts/scene) as SVG: each mark as the element and
// .chart class it names, a mark with a target gets the hover tooltip (and, when the target
// has a pick and the chart an onPick, the click). The native counterpart is
// apps/mobile/src/charts/draw.tsx.

const runs = (t: TipText): ReactNode =>
  typeof t === 'string' ? t : t.map((r, i) => (typeof r === 'string' ? <Fragment key={i}>{r}</Fragment> : <b key={i}>{r.b}</b>));

/** A Tip as the tooltip's content. */
export function TipView({ tip }: { tip: Tip }) {
  return (
    <>
      {tip.map((b, i) =>
        'head' in b ? (
          <Fragment key={i}>{runs(b.head)}</Fragment>
        ) : 'text' in b ? (
          <div key={i} className={b.muted ? 'muted' : undefined}>
            {runs(b.text)}
          </div>
        ) : 'list' in b ? (
          <ul key={i}>
            {b.list.map((t, j) => (
              <li key={j}>{runs(t)}</li>
            ))}
          </ul>
        ) : 'table' in b ? (
          <TipTable key={i} rows={b.table} />
        ) : (
          <div key={i} className="muted">
            {b.hint}
          </div>
        ),
      )}
    </>
  );
}

export function SceneSvg<P>({ name, scene, onPick }: { name: ChartName; scene: Scene<P>; onPick?: (pick: P) => void }) {
  const track = useTrack();
  const [hover, setHover] = useState<number | null>(null);
  const { scrub } = scene;

  const draw = (m: Mark, key: number): ReactNode => {
    const t = m.target != null ? scene.targets[m.target] : undefined;
    const act =
      t && t.pick !== undefined && onPick
        ? () => {
            track('chart', { chart: name, action: 'open' });
            onPick(t.pick as P);
          }
        : undefined;
    const events = t ? tipProps(<TipView tip={t.tip} />, act) : {};
    const s = m.style || act ? { ...m.style, ...(act ? { cursor: 'pointer' } : {}) } : undefined;
    const common = { ...events, className: m.cls, ...(s ? { style: s } : {}) };
    switch (m.kind) {
      case 'line':
        return <line key={key} {...common} x1={m.x1} x2={m.x2} y1={m.y1} y2={m.y2} />;
      case 'rect':
        return <rect key={key} {...common} x={m.x} y={m.y} width={m.width} height={m.height} rx={m.rx} />;
      case 'circle':
        return <circle key={key} {...common} r={m.r} cx={m.cx} cy={m.cy} />;
      case 'path':
        return <path key={key} {...common} d={m.d} />;
      case 'text':
        return (
          <text key={key} {...common} x={m.x} y={m.y} textAnchor={m.anchor} transform={m.transform}>
            {m.text}
          </text>
        );
      case 'g':
        return (
          <g key={key} {...common} aria-hidden={m.hidden || undefined}>
            {m.marks.map(draw)}
          </g>
        );
    }
  };

  const best = scrub && hover != null ? scrub.points[hover] : null;
  return (
    <Svg w={scene.w} h={scene.h} label={scene.label}>
      {scene.marks.map(draw)}
      {best && <g>{best.marks.map(draw)}</g>}
      {scrub && (
        <rect
          className="hit"
          x={scrub.x}
          y={scrub.y}
          width={scrub.width}
          height={scrub.height}
          onPointerMove={(e) => {
            const px = e.clientX - (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect().left;
            let bi = 0;
            scrub.points.forEach((p, i) => {
              if (Math.abs(p.x - px) < Math.abs(scrub.points[bi].x - px)) bi = i;
            });
            setHover(bi);
            showTip(<TipView tip={scrub.points[bi].tip} />, e);
          }}
          onPointerLeave={() => {
            setHover(null);
            hideTip();
          }}
        />
      )}
    </Svg>
  );
}
