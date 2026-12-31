import { describe, expect, test } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { render, renderWithStore, screen } from '@congress/test-utils/native';
import { CHART_ON_SCALE_ROLES, CHART_ROLES } from '@congress/core/charts/scene';
import { BarList } from './BarList.native';
import { MeetingCalendar } from './MeetingCalendar.native';
import { colors, type ColorToken } from './tokens.generated';

// collectionCharts.test.tsx on the phone: every colour in the styles of the nomination
// stages and the committee calendar is one of the shared roles' (CHART_ROLES).

const camel = (role: string) => role.replace(/-(\w)/g, (_, c: string) => c.toUpperCase()) as ColorToken;
const allowed = new Set(['transparent', ...[...CHART_ROLES, ...CHART_ON_SCALE_ROLES].map((r) => colors.light[camel(r)])]);
type Node = { props: { style?: unknown } };

function outside() {
  const bad: string[] = [];
  for (const node of screen.container.queryAll((n) => !!(n as Node).props.style)) {
    const style = StyleSheet.flatten((node as Node).props.style as never) as Record<string, unknown>;
    for (const [key, value] of Object.entries(style)) if (/color/i.test(key) && !allowed.has(value as string)) bad.push(`${key}: ${String(value)}`);
  }
  return [...new Set(bad)];
}

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const strip = (name: string, counts: [string, number][]) => ({ name, days: new Map(counts.map(([d, n]) => [day(d), Array.from({ length: n }, () => ({}))])) });

describe('collection charts drawn by components use only the neutral roles', () => {
  test('no party or vote colour is one of the roles, so it can be told apart', () => {
    for (const name of ['dem', 'rep', 'ind', 'yes', 'no'] as const) expect(allowed.has(colors.light[name])).toBe(false);
  });

  test('the nomination stages, with a choice made', async () => {
    const items = [
      { id: 'a', label: 'Confirmed', value: 12, note: 'median 40 days to get there' },
      { id: 'b', label: 'Pending', value: 3 },
      { id: 'c', label: 'Other', value: 0, disabled: true },
    ];
    await renderWithStore(<BarList label="Stages" items={items} selected="a" onSelect={() => {}} />);
    expect(screen.getAllByTestId('bar').length).toBe(2);
    expect(outside()).toEqual([]);
  });

  test('the committee calendar, with today and a chosen day', async () => {
    const strips = [strip('House', [['2026-12-01', 1], ['2026-12-02', 3], ['2026-12-03', 6], ['2026-12-04', 8], ['2026-12-07', 12]]), strip('Senate', [['2026-12-10', 2]])];
    await render(<MeetingCalendar start={day('2026-11-30')} weeks={2} today={day('2026-12-10')} strips={strips} selected={{ strip: 'House', t: day('2026-12-02') }} onSelect={() => {}} />);
    expect(screen.getAllByRole('button')).toHaveLength(6);
    expect(outside()).toEqual([]);
  });
});
