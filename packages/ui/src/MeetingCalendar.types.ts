import type { CalendarMeeting, CalendarPick, CalendarProps } from '@congress/core/charts/viz';

// MeetingCalendar's props on every platform (MeetingCalendar.tsx / .native.tsx). The window,
// the days and their shades and names are meetingCalendar() and calendarGrid() in
// @congress/core/charts/browse; the types of a strip and a pick are core's.
export type MeetingCalendarProps<M extends CalendarMeeting = CalendarMeeting> = CalendarProps<M> & {
  /** The chosen day of a chamber, marked with a ring inside its square. The page holds it. */
  selected?: { strip: string; t: number } | null;
  /** A day with meetings was chosen. */
  onSelect: (pick: CalendarPick<M>) => void;
  /** Web only (Tailwind classes). */
  className?: string;
};

/** The weekday letters beside a block, Monday first. */
export const CALENDAR_WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
