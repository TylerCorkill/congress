import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { calendarGrid, meetingCalendarTable } from '@congress/core/charts/browse';
import { CHART_ON_SCALE_ROLES, CHART_ROLES } from '@congress/core/charts/scene';
import { BarList } from './BarList';
import { MeetingCalendar } from './MeetingCalendar';

// The two collection charts drawn by components: the nomination stages (BarList) and the
// committee calendar. Their classes may name only the roles the charts share
// (CHART_ROLES; the scene charts are tested in core, charts/collectionCharts.test.ts).

// every colour name Tailwind knows here: the palette, the roles and their old aliases
const NAMES = new Set([...readFileSync(join(process.cwd(), 'src/tokens.css'), 'utf8').matchAll(/--color-([a-z0-9-]+):/g)].map((m) => m[1]!));
const UTILITY: Record<string, string> = { ink: 'text', line: 'border', 'line-strong': 'border-strong' };
const ROLES = [...CHART_ROLES, ...CHART_ON_SCALE_ROLES, 'transparent'];

/** The classes under `root` that paint with a colour a chart may not use, and any colour set by hand. */
function outside(root: Element) {
  const bad: string[] = [];
  for (const el of root.querySelectorAll<HTMLElement>('*')) {
    for (const token of (el.getAttribute('class') ?? '').split(/\s+/)) {
      const utility = token.slice(token.lastIndexOf(':') + 1);
      if (/-\[(#|rgb|hsl|oklch|var)/.test(utility)) bad.push(token);
      const name = utility.match(/^(?:bg|text|border(?:-[trblxy])?|outline|ring|fill|stroke|decoration)-(.+?)(?:\/\d+)?$/)?.[1];
      if (name && NAMES.has(name) && !ROLES.includes(UTILITY[name] ?? name)) bad.push(token);
    }
    for (const property of ['color', 'background', 'background-color', 'border-color', 'fill', 'stroke']) {
      if (el.style.getPropertyValue(property)) bad.push(`${property}: ${el.style.getPropertyValue(property)}`);
    }
  }
  return [...new Set(bad)];
}

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const strip = (name: string, counts: [string, number][]) => ({ name, days: new Map(counts.map(([d, n]) => [day(d), Array.from({ length: n }, () => ({}))])) });
const cal = {
  start: day('2026-11-30'),
  weeks: 2,
  today: day('2026-12-10'),
  strips: [strip('House', [['2026-12-01', 1], ['2026-12-02', 3], ['2026-12-03', 6], ['2026-12-04', 8], ['2026-12-07', 12]]), strip('Senate', [['2026-12-10', 2]]), strip('Joint', [])],
};
const items = [
  { id: 'a', label: 'Confirmed', value: 12, note: 'median 40 days to get there' },
  { id: 'b', label: 'Pending', value: 3 },
  { id: 'c', label: 'Other', value: 0, disabled: true },
];

describe('collection charts drawn by components use only the neutral roles', () => {
  test('the check sees a party class, a vote class and an old name', () => {
    const div = document.createElement('div');
    div.innerHTML = '<span class="bg-dem data-selected:border-rep text-yes bg-masthead text-ink bg-[#fff]" style="color: red"></span>';
    expect(outside(div)).toEqual(['bg-dem', 'data-selected:border-rep', 'text-yes', 'bg-masthead', 'bg-[#fff]', 'color: red']);
  });

  test('the nomination stages, with a choice made', async () => {
    const { container } = render(<BarList label="Stages" items={items} selected="a" onSelect={() => {}} />);
    await userEvent.tab();
    expect(outside(container)).toEqual([]);
  });

  test('the committee calendar, with today and a chosen day', async () => {
    const { container } = render(<MeetingCalendar {...cal} selected={{ strip: 'House', t: day('2026-12-02') }} onSelect={() => {}} />);
    await userEvent.tab();
    expect(outside(container)).toEqual([]);
  });

  test('a calendar square for each row of its table, with the row’s count', () => {
    render(<MeetingCalendar {...cal} onSelect={() => {}} />);
    const named = calendarGrid(cal).blocks.flatMap((b) => b.days.filter((d) => d.list.length).map((d) => d.label));
    expect(screen.getAllByRole('button').map((b) => [b.getAttribute('aria-label'), b.textContent])).toEqual(
      meetingCalendarTable(cal).rows.map((r, i) => [named[i], String(r[2])]),
    );
  });
});
