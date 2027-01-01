import { describe, expect, test } from '@jest/globals';
import { colors } from '../tokens.generated';
import { FIELD_HEIGHT, fieldBox, fieldLabel, fieldPlaceholder, fieldRing, fieldText, focusedField } from './field';
import { makeTheme } from './theme';

const t = makeTheme('light', false);

describe('field styles', () => {
  test('fieldBox is a square 48px box with 12px sides', () => {
    const s = fieldBox(t);
    expect(FIELD_HEIGHT).toBe(48);
    expect(s).toMatchObject({ minHeight: 48, borderWidth: 1, borderStyle: 'solid', paddingHorizontal: 12 });
    expect(s.borderColor).toBe(colors.light.borderStrong);
    expect(s.backgroundColor).toBe(colors.light.surface);
    expect(s.borderRadius).toBe(0);
  });

  test('fieldText is the text colour', () => {
    expect(fieldText(t).color).toBe(colors.light.text);
  });

  test('disabled: a dashed outline and muted text, no opacity', () => {
    expect(fieldBox(t, true)).toMatchObject({ borderStyle: 'dashed', borderColor: colors.light.borderStrong });
    expect(fieldBox(t, true).opacity).toBeUndefined();
    expect(fieldText(t, true).color).toBe(colors.light.muted);
  });

  test('the ring takes a FocusRingColor, and is the accent without one', () => {
    expect(fieldRing(t).outlineColor).toBe(colors.light.accent);
    expect(fieldRing(t, '#abcdef').outlineColor).toBe('#abcdef');
    expect(focusedField(t, '#abcdef').borderColor).toBe('#abcdef');
  });

  test('the placeholder is muted, and the label body-strong in the caller’s capitalization', () => {
    expect(fieldPlaceholder(t)).toBe(colors.light.muted);
    expect(fieldLabel(t)).toMatchObject({ ...t.text('bodyStrong'), color: colors.light.text });
    expect(fieldLabel(t).textTransform).toBeUndefined();
  });

  test('focusedField adds the ring and an accent border', () => {
    expect(focusedField(t)).toMatchObject({ outlineWidth: 3, borderColor: colors.light.accent });
  });
});
