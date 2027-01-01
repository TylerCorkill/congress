// Until the old names are gone from the stylesheets (slice 4.4), this only proves that the
// scanner `npm run old-names` reads .storybook/preview.css with finds them.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@jest/globals';
import { scanCss } from '@congress/eslint-config/old-names';

test('finds old names in a stylesheet, with their lines, and not in its comments', () => {
  const sample = [
    '/* var(--navy) in a comment,',
    '   over two lines */',
    '.a { color: var(--on-navy); border-color: var(--border-strong); }',
    '.b { @apply rounded-card bg-surface text-muted; }',
    '.c { font-size: var(--text-title); line-height: var(--text-title--line-height); box-shadow: var(--shadow); }',
    '.title { font-weight: 600; } .d { color: var(--gold-rule); }',
  ].join('\n');
  expect(scanCss(sample).map((f) => `${f.line} ${f.name}`)).toEqual(['3 --on-navy', '4 rounded-card', '5 --text-title', '5 --text-title--line-height', '5 --shadow']);
});

test('the real stylesheet is where it is looked for', () => {
  expect(() => scanCss(readFileSync(path.join(__dirname, '../.storybook/preview.css'), 'utf8'))).not.toThrow();
});
