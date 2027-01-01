// The old design names: the list, the scanners and the lint rule with its flat config.
// CommonJS, so that Jest can require it; the shared ESLint configs import its default.
const names = require('./names.cjs');
const { scanCss, scanString } = require('./scan.cjs');
const { noOldNames } = require('./rule.cjs');

const RULE = 'old-names/no-old-names';

/** A warning until slice 4.4 ends. The rule's own tests spell out old names, so they are left out. */
const oldNamesConfig = {
  ignores: ['**/oldNames*.test.ts'],
  plugins: { 'old-names': { rules: { 'no-old-names': noOldNames } } },
  rules: { [RULE]: 'warn' },
};

module.exports = { ...names, scanCss, scanString, noOldNames, RULE, oldNamesConfig };
