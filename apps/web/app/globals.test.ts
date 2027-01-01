// Rules in globals.css that no component test can see.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@jest/globals';
import { scanCss } from '@congress/eslint-config/old-names';

const css = readFileSync(path.join(__dirname, 'globals.css'), 'utf8');
const base = css.slice(css.indexOf('@layer base'), css.indexOf('@layer components'));

test("a plain link has the system's 3px focus ring, in a layer that utilities override", () => {
  expect(base).toMatch(/\n  a:focus-visible \{\n    outline: 3px solid var\(--focus-ring, var\(--accent\)\);\n    outline-offset: 3px;\n  \}/);
});

// ESLint does not read stylesheets, so the old-names rule checks this one here.
test('no old design name', () => {
  expect(scanCss(css)).toEqual([]);
});
