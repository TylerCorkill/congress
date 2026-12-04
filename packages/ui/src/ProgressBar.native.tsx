import { ActivityIndicator, View, type StyleProp, type ViewStyle } from 'react-native';
import type { LoadingProps, ProgressBarProps, SpinnerProps } from './ProgressBar.types';
import { textOf } from './native/label';
import { Text } from './native/Text';
import { useTheme } from './native/theme';

// Native Spinner, Loading and ProgressBar (ProgressBar.tsx): ActivityIndicator in the
// accent colour, and a determinate bar with an accessible value.
export type { LoadingProps, ProgressBarProps, SpinnerProps };
type Styled = { style?: StyleProp<ViewStyle> };

/** Indeterminate spinner. Give a label when no visible text says what is loading. */
export function Spinner({ label = 'Loading', style }: SpinnerProps & Styled) {
  const t = useTheme();
  return <ActivityIndicator color={t.colors.accent} accessibilityRole="progressbar" accessibilityLabel={label} style={style} />;
}

/** A loading message under a spinner; the message names the progress indicator. */
export function Loading({ msg = 'Loading…', style }: LoadingProps & Styled) {
  const t = useTheme();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={textOf(msg) || 'Loading'}
      accessibilityState={{ busy: true }}
      style={[{ alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 40 }, style]}
    >
      <ActivityIndicator color={t.colors.accent} />
      <Text tone="muted" style={{ textAlign: 'center' }}>
        {msg}
      </Text>
    </View>
  );
}

/** Determinate progress: "Counting supporters… 12 of 50". */
export function ProgressBar({ label, value, max = 100, valueLabel, style }: ProgressBarProps & Styled) {
  const t = useTheme();
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const valueText = valueLabel ?? `${Math.round(pct)}%`;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={textOf(label)}
      accessibilityValue={{ min: 0, max, now: value, text: valueText }}
      style={[{ gap: 6 }, style]}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
        <Text token="small" tone="muted" style={{ flexShrink: 1 }}>
          {label}
        </Text>
        <Text token="small" tone="muted" num>
          {valueText}
        </Text>
      </View>
      <View style={{ height: 8, overflow: 'hidden', borderRadius: 999, backgroundColor: t.colors.surface2 }}>
        <View style={{ height: '100%', width: `${pct}%`, borderRadius: 999, backgroundColor: t.colors.accent }} />
      </View>
    </View>
  );
}
