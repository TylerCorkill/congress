import type { TextStyle, ViewStyle } from 'react-native';
import type { FieldTone } from '../classes';
import { MIN_TOUCH, type Theme } from './theme';

// The native counterparts of classes.ts' fieldBox / fieldBoxNavy / fieldLabel: the box of a
// text input or select trigger, its text, and the caps label over it.

export function fieldBox(t: Theme, tone: FieldTone = 'default'): ViewStyle {
  return {
    minHeight: MIN_TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: t.radii.control,
    borderWidth: 1,
    borderColor: tone === 'navy' ? t.colors.navyLine : t.colors.borderStrong,
    backgroundColor: tone === 'navy' ? t.colors.navyField : t.colors.surface,
    paddingHorizontal: 10,
  };
}

export function fieldText(t: Theme, tone: FieldTone = 'default'): TextStyle {
  return { ...t.text('control'), color: tone === 'navy' ? t.colors.onNavy : t.colors.text };
}

export function fieldPlaceholder(t: Theme, tone: FieldTone = 'default'): string {
  return tone === 'navy' ? t.colors.onNavyMuted : t.colors.muted;
}

export function fieldLabel(t: Theme, tone: FieldTone = 'default'): TextStyle {
  return { ...t.text('label'), textTransform: 'uppercase', color: tone === 'navy' ? t.colors.onNavyMuted : t.colors.muted };
}

/** The keyboard focus ring of a field: the theme's (accent), on-masthead on the masthead. */
export const fieldRing = (t: Theme, tone: FieldTone = 'default'): ViewStyle =>
  tone === 'navy' ? { ...t.focusRing, outlineColor: t.colors.onMasthead } : t.focusRing;

/** The ring an input shows while focused (inputFocus on the web). */
export const focusedField = (t: Theme, tone: FieldTone = 'default'): ViewStyle => ({
  ...fieldRing(t, tone),
  borderColor: tone === 'navy' ? t.colors.onMasthead : t.colors.accent,
});
