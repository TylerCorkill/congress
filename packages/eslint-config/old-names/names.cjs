// The design names the "Marble and Charcoal" redesign replaced, each with what to use
// instead. One list for the lint rule (rule.cjs), the CSS checks and `npm run old-names`.
// They still work as aliases in packages/ui/src/tokens.css until slice 4.4 deletes them.

const map = (names, message) => Object.fromEntries(names.map((n) => [n, typeof message === 'function' ? message(n) : message]));
const use = (name) => `use \`${name}\``;

const SOFT = ['success-soft', 'warning-soft', 'danger-soft', 'dem-soft', 'rep-soft', 'ind-soft', 'yes-soft', 'no-soft', 'gold-soft'];

/** Colour names: `bg-<name>`, `var(--<name>)`, `t.colors.<camelName>`, `tone="<name>"`. */
const COLORS = {
  'surface-2': use('bg'),
  ...map(SOFT, use('bg')),
  'accent-soft': use('scale-2'),
  navy: use('masthead'),
  'on-navy': use('on-masthead'),
  'on-navy-muted': use('on-masthead'),
  'navy-field': use('band'),
  'navy-line': use('on-masthead'),
  'on-accent': use('on-button'),
  gold: 'use `muted` for text, `gold-rule` for ornament, `accent` for links',
  ...map(['success', 'warning', 'danger'], use('text')),
  white: 'use `on-masthead`, `on-button`, `on-scale-high` or `surface`, by what is behind it',
};

const CHART_COLORS = {
  'c-D': use('dem'),
  'c-R': use('rep'),
  'c-I': use('ind'),
  'c-other': use('mark'),
  'c-pass': use('text'),
  'c-fail': use('mark'),
  'c-house': use('mark'),
  'c-ext': use('scale-3'),
};

/** Tailwind's ramps (`blue-300`, `ramps.blue`). `white` is in COLORS. */
const RAMPS = ['neutral', 'blue', 'red', 'green', 'gold', 'orange', 'purple'];
const RAMP_MESSAGE = 'use a color role';

const RADII = ['tag', 'control', 'card'];
const SHADOWS = ['card', 'pop'];
const REMOVE = 'remove it';

const TEXT_SIZES = {
  'display-xl': use('display-md'),
  title: use('panel'),
  heading: use('body-strong'),
  'body-lg': use('body'),
  control: use('small'),
  label: use('small'),
};

const WEIGHT = 'use `font-bold` in Karla, nothing in the serif';
const WEIGHTS = { medium: WEIGHT, semibold: WEIGHT };
const TRACKING = ['caps', 'tight'];

/** Components and helpers the redesign replaces: reported where they are imported. */
const COMPONENTS = {
  SegmentedControl: use('RadioGroup'),
  Pagination: use('Pager'),
  pageList: use('Pager'),
  Card: 'use `Frame` or a plain section',
  cardClass: 'use `Frame` or a plain section',
  Panel: 'use `Frame` or a plain section',
  AsideCard: 'use `Frame` or a plain section',
  Facts: use('FactList'),
  Fact: use('FactList'),
  Pill: 'use a plain status phrase in `RecordList`',
  Party: 'use `PartyTag`',
  VoteTag: 'use the vote column of the member vote list',
  Badge: 'use `PartyTag` or plain words',
  Spinner: use('Loading'),
  Treemap: use('BarList'),
};

module.exports = { COLORS, CHART_COLORS, RAMPS, RAMP_MESSAGE, RADII, SHADOWS, REMOVE, TEXT_SIZES, WEIGHTS, TRACKING, COMPONENTS };
