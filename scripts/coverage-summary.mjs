// Prints one Markdown table of test coverage across the monorepo, from what the test runs left:
//   packages/*/coverage/coverage-summary.json   Jest (`npm run test:coverage`)
//   apps/*/coverage/coverage-summary.json       Jest, too
//   apps/web/coverage/go.out                    Go (`go test -coverprofile=coverage/go.out ./internal/...`)
// A package without a report is skipped. In GitHub Actions the table is also appended to the
// job summary ($GITHUB_STEP_SUMMARY). It reports; the only failure is Go coverage below
// GO_COVERAGE_MIN (percent, default 0). Jest enforces its own thresholds (coverageThreshold).
import { appendFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const pct = (covered, total) => (total === 0 ? '–' : `${((100 * covered) / total).toFixed(1)}%`);
const cell = ({ covered, total }) => `${pct(covered, total)} (${covered}/${total})`;

const rows = [];
let goPct = null;

for (const dir of ['packages', 'apps']) {
  for (const name of readdirSync(join(root, dir)).sort()) {
    const file = join(root, dir, name, 'coverage', 'coverage-summary.json');
    if (!existsSync(file)) continue;
    const pkg = JSON.parse(readFileSync(join(root, dir, name, 'package.json'), 'utf8')).name;
    const { total } = JSON.parse(readFileSync(file, 'utf8'));
    rows.push([`${pkg} (Jest)`, cell(total.statements), cell(total.branches), cell(total.functions), cell(total.lines)]);
  }
}

// Go cover profile: "mode: set" then "file:start.col,end.col statements count" per block.
const goProfile = join(root, 'apps/web/coverage/go.out');
if (existsSync(goProfile)) {
  const blocks = new Map();
  for (const line of readFileSync(goProfile, 'utf8').split('\n').slice(1)) {
    const m = /^(\S+) (\d+) (\d+)$/.exec(line.trim());
    if (!m) continue;
    // A block can appear more than once (one per test binary); covered if any run hit it.
    const prev = blocks.get(m[1]);
    blocks.set(m[1], { n: Number(m[2]), hit: (prev?.hit ?? false) || Number(m[3]) > 0 });
  }
  const total = [...blocks.values()].reduce((s, b) => s + b.n, 0);
  const covered = [...blocks.values()].reduce((s, b) => s + (b.hit ? b.n : 0), 0);
  rows.push(['@congress/web internal/server (Go)', cell({ covered, total }), '–', '–', '–']);
  goPct = total === 0 ? 100 : (100 * covered) / total;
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
  'HTML reports: `packages/<name>/coverage/lcov-report/index.html`; Go: `go tool cover -html=coverage/go.out` in `apps/web`.',
  '',
].join('\n');

console.log(table);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, table + '\n');

const goMin = Number(process.env.GO_COVERAGE_MIN ?? 0);
if (goPct !== null && goPct < goMin) {
  console.error(`Go coverage ${goPct.toFixed(1)}% is below GO_COVERAGE_MIN=${goMin}%.`);
  process.exit(1);
}
