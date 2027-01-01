// Until the old names are gone from app/globals.css (slice 4.4), this only proves that the
// scanner `npm run old-names` reads it with finds them. The rule's own tests are in packages/ui.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@jest/globals';
import { scanCss } from '@congress/eslint-config/old-names';

test('finds old names in a stylesheet', () => {
  const sample = '@layer base { button { border-radius: var(--radius-control); font-size: var(--text-control); color: var(--text); } }';
  expect(scanCss(sample).map((f) => f.name)).toEqual(['--radius-control', '--text-control']);
});

test('the real stylesheet is where it is looked for', () => {
  expect(() => scanCss(readFileSync(path.join(__dirname, 'globals.css'), 'utf8'))).not.toThrow();
});
