// Prints one Markdown table of test coverage across the monorepo, from what the test runs left:
//   packages/*/coverage/coverage-summary.json   Jest (`npm run test:coverage`)
//   apps/*/coverage/coverage-summary.json       Jest, too
// A package without a report is skipped. In GitHub Actions the table is also appended to the
// job summary ($GITHUB_STEP_SUMMARY). It only reports: Jest enforces each package's thresholds
// (coverageThreshold).
import { appendFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const pct = (covered, total) => (total === 0 ? '–' : `${((100 * covered) / total).toFixed(1)}%`);
const cell = ({ covered, total }) => `${pct(covered, total)} (${covered}/${total})`;

const rows = [];

for (const dir of ['packages', 'apps']) {
  for (const name of readdirSync(join(root, dir)).sort()) {
    const file = join(root, dir, name, 'coverage', 'coverage-summary.json');
    if (!existsSync(file)) continue;
    const pkg = JSON.parse(readFileSync(join(root, dir, name, 'package.json'), 'utf8')).name;
    const { total } = JSON.parse(readFileSync(file, 'utf8'));
    rows.push([`${pkg} (Jest)`, cell(total.statements), cell(total.branches), cell(total.functions), cell(total.lines)]);
  }
}

if (rows.length === 0) {
  console.error('No coverage reports found. Run `npm run test:coverage` first.');
  process.exit(1);
}

const table = [
  '### Test coverage',
  '',
  '| Package | Statements | Branches | Functions | Lines |',
  '| --- | ---: | ---: | ---: | ---: |',
  ...rows.map((r) => `| ${r.join(' | ')} |`),
  '',
  'HTML reports: `packages/<name>/coverage/lcov-report/index.html` (and `apps/<name>/...`).',
  '',
].join('\n');

console.log(table);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, table + '\n');

