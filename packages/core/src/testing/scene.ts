// A Scene written out one mark per line, for small, readable snapshots.
import { tipText, type Mark, type Scene } from '../charts/scene';

const n = (v: number | undefined) => (v == null ? '-' : String(v));

function markLines(m: Mark, indent: string): string[] {
  const cls = m.cls ? ` .${m.cls.trim().replace(/\s+/g, '.')}` : '';
  const t = m.target != null ? ` #${m.target}` : '';
  const st = m.style ? ` ${JSON.stringify(m.style)}` : '';
  switch (m.kind) {
    case 'line':
      return [`${indent}line ${m.x1},${m.y1} ${m.x2},${m.y2}${cls}${t}${st}`];
    case 'rect':
      return [`${indent}rect ${m.x},${m.y} ${m.width}x${m.height}${m.rx ? ` rx${m.rx}` : ''}${cls}${t}${st}`];
    case 'circle':
      return [`${indent}circle ${m.cx},${m.cy} r${m.r}${cls}${t}${st}`];
    case 'path':
      return [`${indent}path ${m.d}${cls}${t}${st}`];
    case 'text':
      return [`${indent}text ${n(m.x)},${n(m.y)} ${JSON.stringify(m.text)}${m.anchor ? ` ${m.anchor}` : ''}${m.transform ? ` [${m.transform}]` : ''}${cls}${t}${st}`];
    case 'g':
      return [`${indent}g${t}${m.hidden ? ' hidden' : ''}`, ...m.marks.flatMap((c) => markLines(c, indent + '  '))];
  }
}

/** The scene as text: size and label, every mark, then every target's tip and pick. */
export function sceneText<P>(scene: Scene<P> | null): string {
  if (!scene) return 'null';
  const lines = [`${scene.w}x${scene.h} ${JSON.stringify(scene.label)}`, ...scene.marks.flatMap((m) => markLines(m, ''))];
  scene.targets.forEach((tg, i) => lines.push(`target ${i}: ${tipText(tg.tip)}${tg.pick !== undefined ? ` -> ${JSON.stringify(tg.pick)}` : ''}`));
  if (scene.scrub) {
    const s = scene.scrub;
    lines.push(`scrub ${s.x},${s.y} ${s.width}x${s.height}`);
    for (const p of s.points) lines.push(`  @${p.x}: ${tipText(p.tip)}`, ...p.marks.flatMap((m) => markLines(m, '    ')));
  }
  return '\n' + lines.join('\n') + '\n';
}
