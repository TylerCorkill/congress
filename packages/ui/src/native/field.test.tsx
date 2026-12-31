import { describe, expect, test } from '@jest/globals';
import { colors } from '../tokens.generated';
import { FIELD_HEIGHT, fieldBox, fieldLabel, fieldPlaceholder, fieldRing, fieldText, focusedField } from './field';
import { makeTheme } from './theme';

const t = makeTheme('light', false);

describe('field styles', () => {
  test('fieldBox is a square 48px box with 12px sides, default tone', () => {
    const s = fieldBox(t);
    expect(FIELD_HEIGHT).toBe(48);
    expect(s).toMatchObject({ minHeight: 48, borderWidth: 1, borderStyle: 'solid', paddingHorizontal: 12 });
    expect(s.borderColor).toBe(colors.light.borderStrong);
    expect(s.backgroundColor).toBe(colors.light.surface);
    expect(s.borderRadius).toBe(0);
  });

  test('fieldBox navy tone', () => {
    const s = fieldBox(t, 'navy');
    expect(s.borderColor).toBe(colors.light.navyLine);
    expect(s.backgroundColor).toBe(colors.light.navyField);
  });

  test('fieldText colours by tone', () => {
    expect(fieldText(t).color).toBe(colors.light.text);
    expect(fieldText(t, 'navy').color).toBe(colors.light.onNavy);
  });

  test('disabled: a dashed outline and muted text, no opacity', () => {
    expect(fieldBox(t, 'default', true)).toMatchObject({ borderStyle: 'dashed', borderColor: colors.light.borderStrong });
    expect(fieldBox(t, 'default', true).opacity).toBeUndefined();
    expect(fieldText(t, 'default', true).color).toBe(colors.light.muted);
    expect(fieldText(t, 'navy', true).color).toBe(colors.light.onNavyMuted);
  });

  test('the ring takes a FocusRingColor, except on the masthead', () => {
    expect(fieldRing(t, 'default', '#abcdef').outlineColor).toBe('#abcdef');
    expect(focusedField(t, 'default', '#abcdef').borderColor).toBe('#abcdef');
    expect(fieldRing(t, 'navy', '#abcdef')).toMatchObject({ outlineColor: colors.light.onMasthead, outlineOffset: -3 });
  });

  test('fieldPlaceholder by tone', () => {
    expect(fieldPlaceholder(t)).toBe(colors.light.muted);
    expect(fieldPlaceholder(t, 'navy')).toBe(colors.light.onNavyMuted);
  });

  test("fieldLabel is body-strong in the caller's capitalization, coloured by tone", () => {
    expect(fieldLabel(t)).toMatchObject({ ...t.text('bodyStrong'), color: colors.light.text });
    expect(fieldLabel(t).textTransform).toBeUndefined();
    expect(fieldLabel(t, 'navy').color).toBe(colors.light.onNavyMuted);
  });

  test('the navy tone rings in on-masthead; the default in accent', () => {
    expect(fieldRing(t).outlineColor).toBe(colors.light.accent);
    expect(fieldRing(t, 'navy').outlineColor).toBe(colors.light.onMasthead);
    expect(focusedField(t, 'navy')).toMatchObject({ outlineColor: colors.light.onMasthead, borderColor: colors.light.onMasthead });
  });

  test('focusedField adds the ring and an accent border', () => {
    expect(focusedField(t)).toMatchObject({ outlineWidth: 3, borderColor: colors.light.accent });
  });
});
