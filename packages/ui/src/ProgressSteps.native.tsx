import { View, type StyleProp, type ViewStyle } from 'react-native';
import { DONE, isDone, stepNote, type ProgressStep, type ProgressStepsProps } from './ProgressSteps.types';
import { Text } from './native/Text';
import { useLargeText, useTheme } from './native/theme';

// Native ProgressSteps (ProgressSteps.tsx): a row from 700, one under another below that and
// with large text. Each step reads as one element: "Introduced, done, Dec 9, 2026".
export type { ProgressStep, ProgressStepsProps };

export function ProgressSteps({ steps, 'aria-label': label = 'Progress', style }: ProgressStepsProps & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const large = useLargeText();
  const row = t.step !== 'phone' && !large;
  if (!steps.length) return null;
  return (
    <View role="list" accessibilityLabel={label} style={[{ flexDirection: row ? 'row' : 'column', gap: 3 }, style]}>
      {steps.map((step, i) => {
        const marked = step.done || step.halted;
        const color = marked ? t.colors.text : t.colors.border;
        return (
          <View
            key={i}
            role="listitem"
            accessible
            accessibilityLabel={[step.label, isDone(step) && DONE, stepNote(step)].filter(Boolean).join(', ')}
            style={[
              row
                ? { flex: 1, minWidth: 0, borderTopWidth: 5, borderTopColor: color, paddingTop: 12 }
                : { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 16, borderLeftWidth: 5, borderLeftColor: color, paddingVertical: 12, paddingLeft: 12 },
            ]}
          >
            <Text weight={marked ? 700 : 400}>{step.label}</Text>
            <Text tone="muted">{stepNote(step)}</Text>
          </View>
        );
      })}
    </View>
  );
}
