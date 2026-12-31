import { useRef } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native';
import { CALENDAR_RANGES, calendarGrid, NO_MEETINGS, type CalendarBlock, type CalendarDay } from '@congress/core/charts/browse';
import { STATE_STEPS } from '@congress/core/charts/fingerprint';
import type { CalendarMeeting } from '@congress/core/charts/viz';
import { CALENDAR_WEEKDAYS, type MeetingCalendarProps } from './MeetingCalendar.types';
import { Text, useFocusRing } from './native/Text';
import { maxScale, useTheme, type Theme } from './native/theme';

// Native MeetingCalendar (MeetingCalendar.tsx): a block per chamber of 44-point days, 16
// weeks across, which scrolls sideways in its own box and opens at its right end. A day with
// meetings is a button named like "House, Tuesday, December 8, 4 meetings"; the others are
// only drawn, except today. Squares and letters grow with the text up to the chart text's cap.
export type { MeetingCalendarProps };

const DAY = 44;
const GAP = 2;
const MONTHS = 20;
const FIT = { numberOfLines: 1, maxFontSizeMultiplier: maxScale.chart } as const;

const tone = (t: Theme, step: number) => ({ bg: t.color(STATE_STEPS[step][0]), fg: t.color(STATE_STEPS[step][1]) });

export function MeetingCalendar<M extends CalendarMeeting>({ selected, onSelect, style, ...cal }: MeetingCalendarProps<M> & { style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const scale = Math.min(maxScale.chart, Math.max(1, useWindowDimensions().fontScale));
  const size = Math.round(DAY * scale);
  const { months, blocks } = calendarGrid<M>(cal);
  if (!blocks.length) {
    return (
      <View style={style}>
        <Text tone="muted">{NO_MEETINGS}</Text>
      </View>
    );
  }
  const swatch = 16 * scale;
  return (
    <View style={[{ gap: 24 }, style]}>
      {blocks.map((block) => (
        <Block
          key={block.name}
          block={block}
          months={months}
          weeks={cal.weeks}
          size={size}
          monthsHeight={Math.round(MONTHS * scale)}
          chosen={selected?.strip === block.name ? selected.t : undefined}
          onChoose={(d) => onSelect({ t: d.t, list: d.list, strip: block.name })}
        />
      ))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 20, rowGap: 8 }}>
        {[...CALENDAR_RANGES, 'Today'].map((label, step) => {
          const today = step === CALENDAR_RANGES.length;
          return (
            <View key={label} accessible accessibilityLabel={label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View
                style={{ width: swatch, height: swatch, backgroundColor: tone(t, today ? 0 : step).bg, borderWidth: today ? 3 : 1, borderColor: today ? t.colors.text : t.colors.mark }}
              />
              <Text token="caption" num maxFontSizeMultiplier={maxScale.chart}>
                {label}
              </Text>
            </View>
          );
        })}
        <Text token="caption" tone="muted" maxFontSizeMultiplier={maxScale.chart}>
          meetings a day
        </Text>
      </View>
    </View>
  );
}

type BlockProps<M> = {
  block: CalendarBlock<M>;
  months: { week: number; span: number; label: string }[];
  weeks: number;
  size: number;
  monthsHeight: number;
  chosen?: number;
  onChoose: (day: CalendarDay<M>) => void;
};

function Block<M>({ block, months, weeks, size, monthsHeight, chosen, onChoose }: BlockProps<M>) {
  const t = useTheme();
  const scroller = useRef<ScrollViewInstance>(null);
  const step = size + GAP;
  return (
    <View style={{ gap: 4 }}>
      <View accessible accessibilityRole="header" accessibilityLabel={`${block.name}, ${block.totalText}`} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12 }}>
        <Text weight={700}>{block.name}</Text>
        <Text token="small" tone="muted" num>
          {block.totalText}
        </Text>
      </View>
      {!block.total ? (
        <Text token="small" tone="muted">
          {NO_MEETINGS}
        </Text>
      ) : (
        <View style={{ flexDirection: 'row' }}>
          {/* outside the scrolling box, so the weekdays stay in sight */}
          <View style={{ paddingTop: monthsHeight + GAP, gap: GAP, paddingRight: 6 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {CALENDAR_WEEKDAYS.map((letter, i) => (
              <View key={i} style={{ height: size, justifyContent: 'center' }}>
                <Text token="chart" tone="muted" {...FIT}>
                  {letter}
                </Text>
              </View>
            ))}
          </View>
          <ScrollView ref={scroller} testID="calendar-scroll" horizontal onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}>
            <View style={{ width: weeks * step - GAP, height: monthsHeight + 7 * step }}>
              {months.map((m) => (
                <Text key={m.week} token="chart" tone="muted" hidden style={{ position: 'absolute', left: m.week * step, top: 0, width: m.span * step }} {...FIT}>
                  {m.label}
                </Text>
              ))}
              {block.days.map((d) => (
                <Day
                  key={d.t}
                  day={d}
                  chosen={d.t === chosen}
                  onPress={() => onChoose(d)}
                  box={{ position: 'absolute', left: d.week * step, top: monthsHeight + GAP + d.row * step, width: size, height: size, ...tonedBox(t, d) }}
                  color={tone(t, d.step).fg}
                />
              ))}
            </View>
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const tonedBox = <M,>(t: Theme, d: CalendarDay<M>): ViewStyle => ({
  backgroundColor: tone(t, d.step).bg,
  borderWidth: d.today ? 3 : 1,
  borderColor: d.today ? t.colors.text : t.colors.mark,
  alignItems: 'center',
  justifyContent: 'center',
});

function Day<M>({ day, chosen, onPress, box, color }: { day: CalendarDay<M>; chosen: boolean; onPress: () => void; box: ViewStyle; color: string }) {
  const focus = useFocusRing();
  if (!day.list.length) {
    return day.today ? <View accessible accessibilityLabel={day.label} style={box} /> : <View style={box} />;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={day.label}
      accessibilityState={{ selected: chosen }}
      onPress={onPress}
      {...focus.handlers}
      style={({ pressed }) => [box, { opacity: pressed ? 0.5 : 1 }, focus.ring]}
    >
      <Text token="caption" weight={700} num style={{ color }} {...FIT}>
        {day.list.length}
      </Text>
      {chosen && <View pointerEvents="none" style={{ position: 'absolute', top: 3, right: 3, bottom: 3, left: 3, borderWidth: 2, borderColor: color }} />}
    </Pressable>
  );
}
