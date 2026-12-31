import type { Meta, StoryObj } from '@storybook/react-vite';
import { MeetingCalendar } from './MeetingCalendar';

// Sample meetings, not real data. "Today" is Thursday, December 10, 2026, so the window is
// the 16 weeks from Monday, September 7 to Sunday, December 27.
const DAY = 864e5;
const START = Date.UTC(2026, 8, 7);
const TODAY = Date.UTC(2026, 11, 10);
const WEEKS = 16;

// A repeatable spread: each weekday of each week gets count(week, weekday) meetings.
const strip = (name: string, count: (week: number, weekday: number) => number) => ({
  name,
  days: new Map(
    Array.from({ length: WEEKS * 7 }, (_, i) => [START + i * DAY, Array.from({ length: count(Math.floor(i / 7), i % 7) }, (_, k) => ({ title: `Meeting ${k + 1}` }))] as const).filter(
      ([, list]) => list.length,
    ),
  ),
});

// Weekdays only, heavier mid-week, with a few very busy weeks, a recess and little ahead.
const busy = (seed: number) => (week: number, weekday: number) => {
  if (weekday > 4 || week === 4 || week === 8) return 0;
  const base = ((week * 7 + weekday * 11 + seed) % 6) + (weekday === 1 || weekday === 2 ? 2 : 0);
  const peak = week === 12 && (weekday === 1 || weekday === 2) ? 8 : week === 2 && weekday === 2 ? 6 : 0;
  return week > 13 ? Math.max(0, base - 5) : base + peak;
};
const quiet = (week: number, weekday: number) => ((week === 3 && weekday === 1) || (week === 9 && weekday === 3) ? 1 : week === 12 && weekday === 2 ? 2 : 0);

const meta = {
  title: 'Charts/MeetingCalendar',
  component: MeetingCalendar,
  args: { strips: [strip('House', busy(0)), strip('Senate', busy(3))], start: START, weeks: WEEKS, today: TODAY, onSelect: () => {} },
  parameters: {
    docs: {
      description: {
        component:
          'Committee meetings per day, a block per chamber (House, Senate, then Joint, which shows only with meetings): 16 weeks across, Monday to Sunday down. A square is shaded by its count in the five scale steps and prints it. Today has a thicker outline, the chosen day (`selected`) a ring inside. Days with meetings are buttons: **Tab** goes to a block, **Left/Right** move a week, **Up/Down** a day in the week (empty days are skipped), **Enter** or **Space** chooses. A block wider than its box scrolls inside it and opens at this week. Sample data.',
      },
    },
  },
} satisfies Meta<typeof MeetingCalendar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Busy: Story = {};

export const Quiet: Story = { args: { strips: [strip('House', quiet), strip('Senate', (w, d) => quiet(w + 1, d))] } };

export const OneChamber: Story = { args: { strips: [strip('Senate', busy(3))] } };

export const WithJoint: Story = { args: { strips: [strip('House', busy(0)), strip('Senate', busy(3)), strip('Joint', quiet)] } };

export const NoMeetings: Story = { args: { strips: [] } };

export const OneChamberEmpty: Story = { args: { strips: [strip('House', busy(0)), strip('Senate', () => 0)] } };

export const TodayWithMeetings: Story = { args: { strips: [strip('House', busy(0))], today: Date.UTC(2026, 11, 1) } };

export const ChosenDay: Story = { args: { strips: [strip('House', busy(0)), strip('Senate', busy(3))], selected: { strip: 'House', t: Date.UTC(2026, 11, 1) } } };
