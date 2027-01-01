// ESLint: `old-names/no-old-names` reports each old design name and what to use instead.

const { CHART_COLORS, COLORS, COMPONENTS, RADII, RAMP_MESSAGE, RAMPS, REMOVE, SHADOWS, TEXT_SIZES } = require('./names.cjs');
const { scanString } = require('./scan.cjs');

const camel = (s) => s.replace(/-([a-z0-9])/gi, (_, c) => c.toUpperCase());
const both = (names) => Object.fromEntries(Object.entries(names).flatMap(([n, message]) => [[n, message], [camel(n), message]]));
/** As the native theme and the `tone` and `token` props write them, and as CSS does. */
const COLOR = both({ ...COLORS, ...CHART_COLORS });
const SIZE = both(TEXT_SIZES);

// Their `tone` is their own (a notice's kind, a field on a dark band), not a colour.
const OWN_TONE = new Set(['Notice', 'ErrorBox', 'SearchField', 'TextField', 'Select', 'ComboBox', 'Pill']);

/** The property a member expression reads, when it is written out. */
const propertyOf = (node) => (!node.computed && node.property.type === 'Identifier' ? node.property.name : node.property.type === 'Literal' ? String(node.property.value) : undefined);
/** The last name of `a.b.c` or `c`. */
const nameOf = (node) => (node?.type === 'Identifier' ? node.name : node?.type === 'MemberExpression' ? propertyOf(node) : node?.type === 'ChainExpression' ? nameOf(node.expression) : undefined);
const isPalette = (node) => {
  const name = nameOf(node);
  if (name === 'colors' || name === 'palette') return true;
  return (name === 'light' || name === 'dark') && node.type === 'MemberExpression' && nameOf(node.object) === 'colors';
};

/** The strings an expression can be: itself, a ternary's branches, either side of `||`, `??` or `&&`. */
function strings(node) {
  if (!node) return [];
  if (node.type === 'Literal') return typeof node.value === 'string' ? [node] : [];
  if (node.type === 'JSXExpressionContainer' || node.type === 'TSAsExpression' || node.type === 'TSSatisfiesExpression') return strings(node.expression);
  if (node.type === 'ConditionalExpression') return [...strings(node.consequent), ...strings(node.alternate)];
  if (node.type === 'LogicalExpression') return [...strings(node.left), ...strings(node.right)];
  return [];
}

const noOldNames = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Disallow the design names the redesign replaced' },
    schema: [],
    messages: { old: 'Old design name `{{name}}`: {{message}}.' },
  },
  create(context) {
    const report = (node, name, message) => context.report({ node, messageId: 'old', data: { name, message } });
    const reportIn = (node, text) => {
      for (const { name, message } of scanString(text)) report(node, name, message);
    };
    const named = (expression, names) => {
      for (const node of strings(expression)) if (Object.hasOwn(names, node.value)) report(node, node.value, names[node.value]);
    };
    const component = (node, source, imported) => {
      // only this repository's own modules: another library's `Card` is its own
      if (!/^(@congress\/ui(\/|$)|\.|~\/|@\/)/.test(source)) return;
      if (Object.hasOwn(COMPONENTS, imported)) report(node, imported, COMPONENTS[imported]);
    };

    return {
      Literal(node) {
        if (typeof node.value === 'string') reportIn(node, node.value);
      },
      TemplateElement(node) {
        reportIn(node, node.value.raw);
      },
      ImportDeclaration(node) {
        if (node.importKind === 'type') return;
        for (const s of node.specifiers) if (s.type === 'ImportSpecifier' && s.importKind !== 'type') component(s, node.source.value, s.imported.name ?? s.imported.value);
      },
      ExportNamedDeclaration(node) {
        if (!node.source || node.exportKind === 'type') return;
        for (const s of node.specifiers) if (s.exportKind !== 'type') component(s, node.source.value, s.local.name ?? s.local.value);
      },
      MemberExpression(node) {
        const prop = propertyOf(node);
        if (prop === undefined) return;
        const object = nameOf(node.object);
        const read = `${object}.${prop}`;
        if (prop === 'cardShadow') report(node, prop, REMOVE);
        else if (object === 'ramps' && (RAMPS.includes(prop) || prop === 'white')) report(node, read, RAMP_MESSAGE);
        else if (object === 'radii' && RADII.includes(prop)) report(node, read, REMOVE);
        else if ((object === 'shadow' || object === 'shadows') && SHADOWS.includes(prop)) report(node, read, REMOVE);
        else if (isPalette(node.object) && Object.hasOwn(COLOR, prop)) report(node, `colors.${prop}`, COLOR[prop]);
      },
      VariableDeclarator(node) {
        if (node.id.type !== 'ObjectPattern' || !node.init || !isPalette(node.init)) return;
        for (const p of node.id.properties) {
          const key = p.type === 'Property' ? (p.key.name ?? p.key.value) : undefined;
          if (key !== undefined && Object.hasOwn(COLOR, key)) report(p, `colors.${key}`, COLOR[key]);
        }
      },
      // theme.text('heading')
      CallExpression(node) {
        if (node.callee.type === 'MemberExpression' && propertyOf(node.callee) === 'text') named(node.arguments[0], SIZE);
      },
      JSXAttribute(node) {
        const prop = node.name.name;
        const element = node.parent.name.name;
        if (prop === 'token') named(node.value, SIZE);
        else if (prop === 'bg' || prop === 'fg' || (prop === 'tone' && !OWN_TONE.has(element))) named(node.value, COLOR);
      },
      // { token: 'heading' }. Not `tone`, which in an object can be a Notice's.
      Property(node) {
        if ((node.key.name ?? node.key.value) === 'token' && node.parent.type === 'ObjectExpression') named(node.value, SIZE);
      },
      // ({ token = 'control' })
      AssignmentPattern(node) {
        if (node.left.type === 'Identifier' && node.left.name === 'token') named(node.right, SIZE);
      },
    };
  },
};

module.exports = { noOldNames };
