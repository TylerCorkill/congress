import type { TextStyle, ViewStyle } from 'react-native';
import type { Theme } from './theme';

// The native counterparts of classes.ts' fieldBox / fieldLabel: the box of a text input or
// select trigger (square, 48px, dashed when disabled), its text, and the label over it.

export const FIELD_HEIGHT = 48;

export function fieldBox(t: Theme, disabled = false): ViewStyle {
  return {
    minHeight: FIELD_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 0,
    borderWidth: 1,
    borderStyle: disabled ? 'dashed' : 'solid',
    borderColor: t.colors.borderStrong,
    backgroundColor: t.colors.surface,
    paddingHorizontal: 12,
  };
}

export function fieldText(t: Theme, disabled = false): TextStyle {
  return { ...t.text('body'), color: disabled ? fieldPlaceholder(t) : t.colors.text };
}

/** fieldText for a TextInput: without the line height, which iOS adds above the glyphs, so the text sits low in the box. */
export const inputText = (t: Theme, disabled = false): TextStyle => ({ ...fieldText(t, disabled), lineHeight: undefined });

export function fieldPlaceholder(t: Theme): string {
  return t.colors.muted;
}

export function fieldLabel(t: Theme): TextStyle {
  return { ...t.text('bodyStrong'), color: t.colors.text };
}

/** The keyboard focus ring of a field: the theme's (accent, or `color` from FocusRingColor). */
export const fieldRing = (t: Theme, color?: string | null): ViewStyle => (color ? { ...t.focusRing, outlineColor: color } : t.focusRing);

/** The ring an input shows while focused (inputFocus on the web). */
export const focusedField = (t: Theme, color?: string | null): ViewStyle => {
  const ring = fieldRing(t, color);
  return { ...ring, borderColor: ring.outlineColor };
};
