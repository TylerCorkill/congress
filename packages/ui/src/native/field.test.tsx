import { describe, expect, test } from '@jest/globals';
import { colors } from '../tokens.generated';
import { fieldBox, fieldLabel, fieldPlaceholder, fieldRing, fieldText, focusedField } from './field';
import { makeTheme, MIN_TOUCH } from './theme';

const t = makeTheme('light', false);

describe('field styles', () => {
  test('fieldBox is at least a touch target, default tone', () => {
    const s = fieldBox(t);
    expect(s.minHeight).toBe(MIN_TOUCH);
    expect(s.borderColor).toBe(colors.light.borderStrong);
    expect(s.backgroundColor).toBe(colors.light.surface);
    expect(s.borderRadius).toBe(t.radii.control);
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

  test('fieldPlaceholder by tone', () => {
    expect(fieldPlaceholder(t)).toBe(colors.light.muted);
    expect(fieldPlaceholder(t, 'navy')).toBe(colors.light.onNavyMuted);
  });

  test('fieldLabel is upper case and muted by tone', () => {
    expect(fieldLabel(t)).toMatchObject({ textTransform: 'uppercase', color: colors.light.muted });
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
