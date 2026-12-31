import { useContext } from 'react';
import { View } from 'react-native';
import { hasContent, shownFacts, type DetailLayoutProps, type Fact, type FactListProps, type FrameProps, type RecordSectionProps } from './RecordPage.types';
import { FrameCell } from './native/frameCell';
import { boxChildren, inText, Text } from './native/Text';
import { useTheme } from './native/theme';

// Native RecordSection, Frame, FactList and DetailLayout (RecordPage.tsx), with the same
// sizes and spacing from the tokens. DetailLayout steps at 700 and 1100 (theme.step).
export { shownFacts };
export type { DetailLayoutProps, Fact, FactListProps, FrameProps, RecordSectionProps };

/** A part of a record page: a header, an optional note and the content, with no card. */
export function RecordSection({ title, note, children }: RecordSectionProps) {
  if (!hasContent(children)) return null;
  return (
    <View style={{ gap: 20 }}>
      <Text token="section" family="serif" accessibilityRole="header">
        {title}
      </Text>
      {note ? (
        <Text token="small" tone="muted">
          {note}
        </Text>
      ) : null}
      {boxChildren(children)}
    </View>
  );
}

/** A centred title inside two hairlines, on surface. */
export function Frame({ title, children }: FrameProps) {
  const t = useTheme();
  const cell = useContext(FrameCell);
  if (!hasContent(children)) return null;
  const line = { borderWidth: 1, borderColor: t.colors.borderStrong };
  const phone = t.step === 'phone';
  return (
    <View style={[line, { padding: 4 }, cell && { flexGrow: 1, flexBasis: '40%' }]}>
      <View
        style={[
          line,
          {
            flexGrow: 1,
            backgroundColor: t.colors.surface,
            paddingHorizontal: phone ? 20 : 24,
            paddingTop: phone ? 20 : 24,
            paddingBottom: phone ? 16 : 20,
          },
        ]}
      >
        <Text token="panel" family="serif" accessibilityRole="header" style={{ paddingBottom: 16, textAlign: 'center' }}>
          {title}
        </Text>
        {boxChildren(children)}
      </View>
    </View>
  );
}

/** Labelled facts; a fact without a value is left out. */
export function FactList({ facts }: FactListProps) {
  const t = useTheme();
  const shown = shownFacts(facts);
  if (!shown.length) return null;
  return (
    <View>
      {shown.map(({ label, value }) => (
        <View key={label} style={{ flexDirection: 'row', gap: 12, paddingVertical: 12, borderTopWidth: 1, borderTopColor: t.colors.border }}>
          <Text tone="muted" style={{ width: 112 }}>
            {label}
          </Text>
          <View style={{ flex: 1, alignItems: 'flex-start' }}>{inText(value)}</View>
        </View>
      ))}
    </View>
  );
}

/** Sections, with the frames beside them from 1100, two across from 700, stacked below. */
export function DetailLayout({ children, aside }: DetailLayoutProps) {
  const { step } = useTheme();
  const beside = step === 'desktop';
  const across = step === 'tablet';
  return (
    <View style={beside ? { flexDirection: 'row', alignItems: 'flex-start', gap: 64 } : { gap: 40 }}>
      <View style={[{ gap: beside ? 48 : 40 }, beside && { flex: 1, minWidth: 0 }]}>{children}</View>
      {hasContent(aside) && (
        <FrameCell.Provider value={across}>
          <View style={[{ gap: 32 }, across && { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start' }, beside && { width: 350 }]}>{aside}</View>
        </FrameCell.Provider>
      )}
    </View>
  );
}
