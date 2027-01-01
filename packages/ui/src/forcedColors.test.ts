import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, test } from '@jest/globals';

// Forced colors (Windows contrast themes) paint over backgrounds and show transparent outlines.
const web = path.join(__dirname, '../../../apps/web');
const sources = (dir: string) =>
  (readdirSync(dir, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/\.(test|native|stories)\./.test(f)).map((f) => path.join(dir, f));
const read = (file: string) => readFileSync(file, 'utf8');

describe('forced colors', () => {
  test('no outline-hidden: it draws a box around every link there', () => {
    const files = [...sources(__dirname), ...sources(path.join(web, 'components'))];
    expect(files.filter((f) => /\boutline-hidden\b/.test(read(f)))).toEqual([]);
  });

  test.each(['BarListBody', 'Checkbox', 'DivergingBars', 'MeetingCalendar', 'PartySplit', 'ProgressBar', 'RadioGroup', 'ShareBars', 'StateTileMap', 'VoteTotals'])(
    '%s keeps its bars, fills and marks',
    (name) => {
      expect(read(path.join(__dirname, `${name}.tsx`))).toContain('forced-color-adjust-none');
    },
  );

  test("the web's own swatches and bar rows keep theirs", () => {
    expect(read(path.join(web, 'app/globals.css'))).toContain('forced-color-adjust: none');
    for (const file of ['components/page.tsx', 'components/views/bill/charts.tsx']) expect(read(path.join(web, file))).toContain('forced-color-adjust-none');
  });
});
