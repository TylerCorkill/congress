// Finds old design names in text: a string in code, or a stylesheet.

const { CHART_COLORS, COLORS, RADII, RAMPS, RAMP_MESSAGE, REMOVE, SHADOWS, TEXT_SIZES, TRACKING, WEIGHTS } = require('./names.cjs');

const COLOR_NAMES = { ...COLORS, ...CHART_COLORS };
const RAMP_STEP = new RegExp(`^(?:${RAMPS.join('|')})-\\d{2,3}$`);

// The utilities that take a colour. `border` and `divide` also with a side (border-t-navy).
const COLOR_UTILITY = /^(?:bg|text|border(?:-[xytrblse])?|divide(?:-[xy])?|ring(?:-offset)?|outline|fill|stroke|from|via|to|decoration|accent|caret|placeholder|shadow)-(.+)$/;
const RADIUS_UTILITY = new RegExp(`^rounded(?:-(?:[tblrse]|tl|tr|bl|br|ss|se|ee|es))?-(?:${RADII.join('|')})$`);
const SHADOW_UTILITY = new RegExp(`^shadow-(?:${SHADOWS.join('|')})$`);
const TRACKING_UTILITY = new RegExp(`^tracking-(?:${TRACKING.join('|')})$`);

// The class a variant applies: what follows the last ':' outside [...] and (...).
function utilityOf(token) {
  let depth = 0;
  let from = 0;
  for (let i = 0; i < token.length; i++) {
    const c = token[i];
    if (c === '[' || c === '(') depth++;
    else if (c === ']' || c === ')') depth--;
    else if (c === ':' && !depth) from = i + 1;
  }
  return token
    .slice(from)
    .replace(/^[!-]+/, '')
    .replace(/[!.,;]+$/, '')
    .replace(/\/(?:\d+(?:\.\d+)?|\[[^\]]*\])$/, '');
}

/** What is old about one Tailwind class, or undefined. */
function classMessage(cls) {
  const color = COLOR_UTILITY.exec(cls)?.[1];
  if (color && Object.hasOwn(COLOR_NAMES, color)) return COLOR_NAMES[color];
  if (color && RAMP_STEP.test(color)) return RAMP_MESSAGE;
  const size = /^text-(.+)$/.exec(cls)?.[1];
  if (size && Object.hasOwn(TEXT_SIZES, size)) return TEXT_SIZES[size];
  const weight = /^font-(.+)$/.exec(cls)?.[1];
  if (weight && Object.hasOwn(WEIGHTS, weight)) return WEIGHTS[weight];
  if (RADIUS_UTILITY.test(cls) || SHADOW_UTILITY.test(cls) || TRACKING_UTILITY.test(cls)) return REMOVE;
}

const alternation = (names) => [...names].sort((a, b) => b.length - a.length).join('|');
// CSS variables, by what they name. The end lookahead keeps `--gold-rule` from reading as `--gold`.
const VARIABLES = [
  [new RegExp(`--(?:color-)?(${alternation(Object.keys(COLOR_NAMES))})(?![\\w-])`, 'g'), (n) => COLOR_NAMES[n]],
  [new RegExp(`--color-(?:${RAMPS.join('|')})-\\d{2,3}(?![\\w-])`, 'g'), () => RAMP_MESSAGE],
  [new RegExp(`--radius-(?:${RADII.join('|')})(?![\\w-])`, 'g'), () => REMOVE],
  [new RegExp(`--shadow(?:-(?:${SHADOWS.join('|')}))?(?![\\w-])`, 'g'), () => REMOVE],
  [new RegExp(`--text-(${alternation(Object.keys(TEXT_SIZES))})(?=--|[^\\w-]|$)(?:--[a-z-]+)?`, 'g'), (n) => TEXT_SIZES[n]],
  [new RegExp(`--font-weight-(${alternation(Object.keys(WEIGHTS))})(?![\\w-])`, 'g'), (n) => WEIGHTS[n]],
  [new RegExp(`--tracking-(?:${TRACKING.join('|')})(?![\\w-])`, 'g'), () => REMOVE],
];

const variables = (text) =>
  VARIABLES.flatMap(([pattern, message]) => [...text.matchAll(pattern)].map((m) => ({ name: m[0], message: message(m[1]), index: m.index })));

const classes = (text) =>
  [...text.matchAll(/[^\s"'`{}]+/g)].flatMap((m) => {
    const name = utilityOf(m[0]);
    const message = classMessage(name);
    return message ? [{ name, message, index: m.index }] : [];
  });

/** Old names in a string of code: classes and CSS variables. */
const scanString = (text) => [...classes(text), ...variables(text)];

/** Old names in a stylesheet (CSS variables and `@apply` classes, not comments), with their lines. */
function scanCss(css) {
  // blanked rather than cut, so that positions still count lines
  const code = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const applied = [...code.matchAll(/@apply\s+[^;}]*/g)].flatMap((m) => classes(m[0]).map((f) => ({ ...f, index: m.index + f.index })));
  return [...variables(code), ...applied]
    .sort((a, b) => a.index - b.index)
    .map(({ name, message, index }) => ({ name, message, line: code.slice(0, index).split('\n').length }));
}

module.exports = { scanString, scanCss };
