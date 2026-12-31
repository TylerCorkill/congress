import type { TextStyle, ViewStyle } from 'react-native';
import type { FieldTone } from '../classes';
import type { Theme } from './theme';

// The native counterparts of classes.ts' fieldBox / fieldBoxNavy / fieldLabel: the box of a
// text input or select trigger (square, 48px, dashed when disabled), its text, and the
// label over it.

export const FIELD_HEIGHT = 48;

export function fieldBox(t: Theme, tone: FieldTone = 'default', disabled = false): ViewStyle {
  return {
    minHeight: FIELD_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 0,
    borderWidth: 1,
    borderStyle: disabled ? 'dashed' : 'solid',
    borderColor: tone === 'navy' ? t.colors.navyLine : t.colors.borderStrong,
    backgroundColor: tone === 'navy' ? t.colors.navyField : t.colors.surface,
    paddingHorizontal: 12,
  };
}

export function fieldText(t: Theme, tone: FieldTone = 'default', disabled = false): TextStyle {
  if (disabled) return { ...t.text('body'), color: fieldPlaceholder(t, tone) };
  return { ...t.text('body'), color: tone === 'navy' ? t.colors.onNavy : t.colors.text };
}

/** fieldText for a TextInput: without the line height, which iOS adds above the glyphs, so the text sits low in the box. */
export const inputText = (t: Theme, tone: FieldTone = 'default', disabled = false): TextStyle => ({ ...fieldText(t, tone, disabled), lineHeight: undefined });

export function fieldPlaceholder(t: Theme, tone: FieldTone = 'default'): string {
  return tone === 'navy' ? t.colors.onNavyMuted : t.colors.muted;
}

export function fieldLabel(t: Theme, tone: FieldTone = 'default'): TextStyle {
  return { ...t.text('bodyStrong'), color: tone === 'navy' ? t.colors.onNavyMuted : t.colors.text };
}

/**
 * The keyboard focus ring of a field: the theme's (accent, or `color` from FocusRingColor);
 * on the masthead, on-masthead inside the box.
 */
export const fieldRing = (t: Theme, tone: FieldTone = 'default', color?: string | null): ViewStyle =>
  tone === 'navy' ? { ...t.focusRing, outlineColor: t.colors.onMasthead, outlineOffset: -3 } : color ? { ...t.focusRing, outlineColor: color } : t.focusRing;

/** The ring an input shows while focused (inputFocus on the web). */
export const focusedField = (t: Theme, tone: FieldTone = 'default', color?: string | null): ViewStyle => {
  const ring = fieldRing(t, tone, color);
  return { ...ring, borderColor: ring.outlineColor };
};
