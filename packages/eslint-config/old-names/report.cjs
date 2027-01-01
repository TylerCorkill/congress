// `npm run old-names [-- --files]`: how many old design names are left, per name and package,
// in code (the lint rule) and in the real stylesheets. --files lists each one. Exits 0 always.
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const path = require('node:path');
const { RULE, scanCss } = require('./index.cjs');

const root = path.resolve(__dirname, '../../..');
const PACKAGES = ['apps/web', 'apps/mobile', 'packages/ui', 'packages/core'];
const STYLESHEETS = { 'apps/web': ['app/globals.css'], 'packages/ui': ['.storybook/preview.css', 'src/tokens.css'] };

async function main() {
  /** `{pkg, file, line, name, message}` for every old name found. */
  const found = [];
  const failed = [];
  for (const pkg of PACKAGES) {
    const cwd = path.join(root, pkg);
    try {
      const { ESLint } = createRequire(path.join(cwd, 'package.json'))('eslint');
      const eslint = new ESLint({ cwd, ruleFilter: ({ ruleId }) => ruleId === RULE, allowInlineConfig: false });
      for (const result of await eslint.lintFiles(['.'])) {
        const file = path.relative(root, result.filePath);
        for (const m of result.messages) {
          if (m.fatal) failed.push(`${file}:${m.line}: ${m.message}`);
          const parts = m.ruleId === RULE && /^Old design name `(.+?)`: (.*)\.$/.exec(m.message);
          if (parts) found.push({ pkg, file, line: m.line, name: parts[1], message: parts[2] });
        }
      }
      for (const sheet of STYLESHEETS[pkg] ?? []) {
        for (const f of scanCss(readFileSync(path.join(cwd, sheet), 'utf8'))) found.push({ pkg, file: `${pkg}/${sheet}`, ...f });
      }
    } catch (error) {
      failed.push(`${pkg}: ${error.message}`);
    }
  }

  const count = (items, key) => items.reduce((n, x) => n.set(x[key], (n.get(x[key]) ?? 0) + 1), new Map());
  const byName = [...count(found, 'name')].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const short = PACKAGES.map((p) => p.split('/')[1]);
  const width = Math.max(4, ...byName.map(([name]) => name.length));
  const row = (name, cells, total, note = '') => `${name.padEnd(width)}  ${cells.map((c, i) => String(c).padStart(Math.max(6, short[i].length))).join('  ')}  ${String(total).padStart(5)}  ${note}`.trimEnd();

  console.log(row('name', short, 'total', 'instead'));
  for (const [name, total] of byName) {
    const uses = found.filter((f) => f.name === name);
    console.log(row(name, PACKAGES.map((p) => uses.filter((f) => f.pkg === p).length), total, uses[0].message));
  }
  console.log(row('TOTAL', PACKAGES.map((p) => found.filter((f) => f.pkg === p).length), found.length));
  console.log(`\n${byName.length} names, ${found.length} uses, ${new Set(found.map((f) => f.file)).size} files`);
  if (process.argv.includes('--files')) {
    console.log('');
    for (const f of found) console.log(`${f.file}:${f.line}  ${f.name}  (${f.message})`);
  }
  if (failed.length) console.log(`\nNOT COUNTED, because of errors:\n${failed.join('\n')}`);
}

main();
