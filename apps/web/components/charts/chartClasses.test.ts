import { describe, expect, test } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHART_ROLES } from '@congress/core/charts/scene';

// The classes the collection charts' scenes use (core charts/collectionCharts.test.ts) take
// their colours from globals.css: those are the shared roles too.
const css = readFileSync(join(process.cwd(), 'app/globals.css'), 'utf8');

describe('chart classes', () => {
  test.each(['.grid', '.grid.base', '.tick', '.hit'])('.chart %s paints with a chart role', (cls) => {
    const body = css.split(`\n  .chart ${cls} {`)[1]!.split('}')[0]!;
    const painted = [...body.matchAll(/(?:^|\s)(?:fill|stroke|color):\s*([^;]+);/g)].map((m) => m[1]!);
    expect(painted.length).toBeGreaterThan(0);
    for (const value of painted) expect(['transparent', ...CHART_ROLES.map((r) => `var(--${r})`)]).toContain(value);
  });
});
