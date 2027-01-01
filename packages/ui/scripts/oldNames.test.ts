// The lint rule against the old design names (@congress/eslint-config/old-names), run
// through the flat config the shared configs include. Its samples spell old names out, so the rule
// leaves files named oldNames*.test.ts alone.
import { describe, expect, test } from '@jest/globals';
import * as tsParser from '@typescript-eslint/parser';
import { Linter } from 'eslint';
import { oldNamesConfig, RULE } from '@congress/eslint-config/old-names';

const linter = new Linter();
const config: Linter.Config[] = [{ files: ['**/*.{ts,tsx}'], languageOptions: { parser: tsParser as Linter.Parser, parserOptions: { ecmaFeatures: { jsx: true } } } }, oldNamesConfig];

/** What the rule says about a file of code, as "name: what to do". */
function lint(code: string, filename = 'sample.tsx') {
  const messages = linter.verify(code, config, { filename });
  return messages.map((m) => {
    if (m.fatal) throw new Error(m.message);
    expect([m.ruleId, m.severity]).toEqual([RULE, 1]); // a warning until the slice ends
    const [, name, say] = /^Old design name `(.+?)`: (.*)\.$/.exec(m.message)!;
    return `${name}: ${say}`;
  });
}
const names = (code: string) => lint(code).map((m) => m.slice(0, m.indexOf(': ')));

describe('old names in classes', () => {
  test('with and without variants, sides, opacity and !', () => {
    expect(lint('const a = "data-hovered:bg-surface-2 max-md:hover:text-on-navy-muted"')).toEqual(['bg-surface-2: use `bg`', 'text-on-navy-muted: use `on-masthead`']);
    expect(names('const a = "[&_a]:text-gold border-t-navy bg-blue-300/50 !bg-white shadow-navy data-[x=a:b]:fill-c-D"')).toEqual(['text-gold', 'border-t-navy', 'bg-blue-300', 'bg-white', 'shadow-navy', 'fill-c-D']);
    expect(names('const a = `p-4 ${x} rounded-card ${y} rounded-tl-control`')).toEqual(['rounded-card', 'rounded-tl-control']);
  });

  test('corners, shadows, sizes, weights and tracking', () => {
    expect(lint('cx("rounded-tag", "shadow-pop", "tracking-caps", "font-medium", "text-display-xl", "text-title")')).toEqual([
      'rounded-tag: remove it',
      'shadow-pop: remove it',
      'tracking-caps: remove it',
      'font-medium: use `font-bold` in Karla, nothing in the serif',
      'text-display-xl: use `display-md`',
      'text-title: use `panel`',
    ]);
  });

  test('the names that stay are left alone', () => {
    const stays = 'bg-bg bg-surface text-ink text-muted border-line border-line-strong border-border-strong text-accent bg-gold-rule text-dem text-rep text-ind text-yes text-no';
    const sizes = 'text-display text-display-md text-body text-body-strong text-small text-caption text-figure font-bold rounded-full rounded-none px-card gap-stack';
    expect(lint(`const a = "${stays} ${sizes} aria-label title label control gold white navy"`)).toEqual([]);
    expect(lint('const a = <div aria-label="Card" title="title" />')).toEqual([]);
  });
});

describe('old names as CSS variables', () => {
  test('in var() and in arbitrary values', () => {
    expect(names('const a = { color: "var(--navy)", fill: "var(--color-blue-300)", stroke: "var(--c-D)" }')).toEqual(['--navy', '--color-blue-300', '--c-D']);
    expect(names('const a = "var(--color-surface-2) text-(color:--on-navy) var(--radius-card) var(--shadow) var(--shadow-pop)"')).toEqual(['--color-surface-2', '--on-navy', '--radius-card', '--shadow', '--shadow-pop']);
    expect(names('const a = "var(--text-title--line-height) var(--font-weight-semibold) var(--tracking-tight)"')).toEqual(['--text-title--line-height', '--font-weight-semibold', '--tracking-tight']);
  });

  test('the ones that stay', () => {
    expect(lint('const a = "var(--gold-rule) var(--text) var(--color-muted) var(--text-display) var(--spacing-card) var(--font-sans) var(--color-scale-1)"')).toEqual([]);
  });
});

describe('old names in native code', () => {
  test('theme reads', () => {
    expect(names('t.colors.surface2; theme.colors["navy"]; colors.light.onAccent; palette.cD; t?.colors?.demSoft')).toEqual(['colors.surface2', 'colors.navy', 'colors.onAccent', 'colors.cD', 'colors.demSoft']);
    expect(lint('t.radii.card; t.shadow.card; t.cardShadow; shadows.pop; ramps.blue["700"]; ramps.white; t.text("heading")')).toEqual([
      'radii.card: remove it',
      'shadow.card: remove it',
      'cardShadow: remove it',
      'shadows.pop: remove it',
      'ramps.blue: use a color role',
      'ramps.white: use a color role',
      'heading: use `body-strong`',
    ]);
  });

  test('after destructuring', () => {
    expect(names('const { colors } = useTheme(); colors.navy')).toEqual(['colors.navy']);
    expect(names('const { navy, surface2: s, ...rest } = t.colors')).toEqual(['colors.navy', 'colors.surface2']);
  });

  test('Text props, ternaries, objects and defaults', () => {
    expect(names('const a = <Text tone="danger" token="heading" />')).toEqual(['danger', 'heading']);
    expect(names('const a = <Text tone={on ? "navy" : other ?? "gold"} token={wide ? "title" : "body"} />')).toEqual(['navy', 'gold', 'title']);
    expect(names('const a = <Tag bg="danger" fg={"onAccent" as const} token="bodyLg" />')).toEqual(['danger', 'onAccent', 'bodyLg']);
    expect(names('const a = { token: "heading" }; const b = { token: on ? "control" : "small" }')).toEqual(['heading', 'control']);
    expect(names('function f({ token = "label" }) { return token }')).toEqual(['label']);
  });

  test('a tone that is the component’s own, and what is not a name at all', () => {
    expect(lint('const a = <><Notice tone="danger" /><SearchField tone="navy" /><Select tone="navy" /><ErrorBox tone="danger" /></>')).toEqual([]);
    expect(lint('const a = { tone: "danger" }; const b = <Text tone="muted" token="small" title="title" label="label" />')).toEqual([]);
    expect(lint('t.colors.muted; t.colors.goldRule; list.title; doc.heading; chart.colors[i]; const { muted } = t.colors; const { title } = record')).toEqual([]);
  });
});

describe('old components', () => {
  test('imported or re-exported from this repository', () => {
    expect(lint('import { Card, Notice, Pill as P } from "@congress/ui"; export { Facts } from "./Card"; import { Treemap } from "~/charts"')).toEqual([
      'Card: use `Frame` or a plain section',
      'Pill: use a plain status phrase in `RecordList`',
      'Facts: use `FactList`',
      'Treemap: use `BarList`',
    ]);
    expect(names('import { cardClass, pageList } from "../classes"; import { Panel, AsideCard } from "@/components/page"')).toEqual(['cardClass', 'pageList', 'Panel', 'AsideCard']);
  });

  test('types, other libraries and what stays', () => {
    const code = 'import type { Party } from "./types"; import { type Fact } from "./types"; import { Card } from "some-library"; export type { Badge } from "./x"';
    expect(lint(code, 'sample.ts')).toEqual([]);
    expect(lint('import { ShareBars, Section, FactList, DetailLayout, StatTiles, VoteList, Notice, ErrorBox } from "@congress/ui"')).toEqual([]);
  });
});

test('the rule’s own samples are left out', () => {
  expect(oldNamesConfig.ignores).toEqual(['**/oldNames*.test.ts']);
  expect(lint('const a = "bg-navy"', 'scripts/oldNames.test.ts')).toEqual([]);
});
