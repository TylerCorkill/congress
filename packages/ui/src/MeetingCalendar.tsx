'use client';

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from 'react-aria-components';
import { CALENDAR_RANGES, calendarGrid, calendarMove, calendarStop, NO_MEETINGS, type CalendarArrow, type CalendarBlock, type CalendarDay } from '@congress/core/charts/browse';
import type { CalendarMeeting } from '@congress/core/charts/viz';
import { CALENDAR_WEEKDAYS, type MeetingCalendarProps } from './MeetingCalendar.types';
import { cx, focusRing } from './styles';

// Committee meetings per day, a block per chamber: 16 weeks across, Monday to Sunday down.
// A day's square is shaded by its count in the five scale steps and prints the count, so the
// shade is never the only signal. Today has a thicker outline, the chosen day a ring inside.
// Days with meetings are buttons; each block is one tab stop and the arrow keys move in it
// (calendarMove). Days are 44px; a block wider than its box scrolls inside it, opening at its
// right end, where this week is.
export type { MeetingCalendarProps };

// bg-scale-1 to 5 with the text colour that reads on each
const STEPS = ['bg-scale-1 text-on-scale-low', 'bg-scale-2 text-on-scale-low', 'bg-scale-3 text-on-scale-low', 'bg-scale-4 text-on-scale-high', 'bg-scale-5 text-on-scale-high'];
const square = 'relative flex size-11 items-center justify-center rounded-none p-0 font-sans text-caption font-bold';
const outline = (today: boolean) => (today ? 'border-3 border-ink' : 'border border-mark');
const ARROWS: string[] = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];

export function MeetingCalendar<M extends CalendarMeeting>({ selected, onSelect, className, ...cal }: MeetingCalendarProps<M>) {
  const { months, blocks } = calendarGrid<M>(cal);
  if (!blocks.length) return <p className={cx('m-0 text-body text-muted', className)}>{NO_MEETINGS}</p>;
  return (
    <div className={cx('flex min-w-0 flex-col gap-8', className)}>
      {blocks.map((block) => (
        <Block
          key={block.name}
          block={block}
          months={months}
          weeks={cal.weeks}
          today={cal.today}
          chosen={selected?.strip === block.name ? selected.t : undefined}
          onChoose={(d) => onSelect({ t: d.t, list: d.list, strip: block.name })}
        />
      ))}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-caption">
        <span className="text-muted">Meetings a day</span>
        <ul aria-label="Legend" className="m-0 flex list-none flex-wrap items-center gap-x-5 gap-y-2 p-0">
          {CALENDAR_RANGES.map((range, step) => (
            <li key={range} className="num flex items-center gap-2">
              <span aria-hidden="true" className={cx('size-4 flex-none border border-mark forced-color-adjust-none', STEPS[step])} />
              {range}
            </li>
          ))}
          <li className="flex items-center gap-2">
            <span aria-hidden="true" className="size-4 flex-none border-3 border-ink bg-scale-1 forced-color-adjust-none" />
            Today
          </li>
        </ul>
      </div>
    </div>
  );
}

type BlockProps<M> = {
  block: CalendarBlock<M>;
  months: { week: number; span: number; label: string }[];
  weeks: number;
  today: number;
  chosen?: number;
  onChoose: (day: CalendarDay<M>) => void;
};

function Block<M>({ block, months, weeks, today, chosen, onChoose }: BlockProps<M>) {
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  // the day the keyboard last reached; the tab stop stays on it
  const [reached, setReached] = useState<number>();
  const full = block.days.filter((d) => d.list.length);
  const stop = full.some((d) => d.t === reached) ? reached : calendarStop(block.days, today, chosen);

  // open at the right end: this week, with the weeks before it
  const empty = !block.total;
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, [empty]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (!ARROWS.includes(e.key)) return;
    const from = full.find((d) => String(d.t) === (e.target as HTMLElement).dataset.t);
    if (!from) return;
    e.preventDefault();
    const to = calendarMove(full, from, e.key as CalendarArrow);
    grid.current!.querySelector<HTMLElement>(`[data-t="${to.t}"]`)!.focus();
  };

  return (
    <div role="group" aria-label={`${block.name}, ${block.totalText}`} className="min-w-0">
      <p aria-hidden="true" className="m-0 flex flex-wrap items-baseline gap-x-3 pb-1">
        <span className="text-body-strong">{block.name}</span>
        <span className="num text-small text-muted">{block.totalText}</span>
      </p>
      {empty ? (
        <p className="m-0 text-small text-muted">{NO_MEETINGS}</p>
      ) : (
        <div className="flex min-w-0">
          {/* outside the scrolling box, so the weekdays stay in sight */}
          <div aria-hidden="true" className="flex flex-none flex-col gap-0.5 pt-1.5 text-chart text-muted">
            {/* as tall as the row of months */}
            <span>&nbsp;</span>
            {CALENDAR_WEEKDAYS.map((letter, i) => (
              <span key={i} className="flex h-11 w-3.5 items-center">
                {letter}
              </span>
            ))}
          </div>
          {/* the padding keeps a focus ring from being clipped */}
          <div ref={scroller} className="min-w-0 overflow-x-auto p-1.5">
            <div
              ref={grid}
              onKeyDown={onKeyDown}
              className="num grid w-max gap-0.5"
              style={{ gridTemplateColumns: `repeat(${weeks}, 2.75rem)`, gridTemplateRows: 'auto repeat(7, 2.75rem)' }}
            >
              {months.map((m) => (
                <span key={m.week} aria-hidden="true" className="text-chart whitespace-nowrap text-muted" style={{ gridColumn: `${m.week + 1} / span ${m.span}`, gridRow: 1 }}>
                  {m.label}
                </span>
              ))}
              {block.days.map((d) => {
                const place = { gridColumn: d.week + 1, gridRow: d.row + 2 };
                const look = cx(square, 'forced-color-adjust-none', STEPS[d.step], outline(d.today));
                if (!d.list.length) {
                  // an empty day is only drawn, except today, which is also read
                  return d.today ? (
                    <span key={d.t} className={look} style={place}>
                      <span className="sr-only">{d.label}</span>
                    </span>
                  ) : (
                    <span key={d.t} aria-hidden="true" className={look} style={place} />
                  );
                }
                const isChosen = d.t === chosen;
                return (
                  <Button
                    key={d.t}
                    data-t={d.t}
                    aria-label={d.label}
                    aria-pressed={isChosen}
                    excludeFromTabOrder={d.t !== stop}
                    onFocus={() => setReached(d.t)}
                    onPress={() => onChoose(d)}
                    style={place}
                    className={cx(look, 'cursor-pointer data-hovered:underline data-pressed:underline', focusRing)}
                  >
                    {d.list.length}
                    {isChosen && <span aria-hidden="true" className="pointer-events-none absolute inset-0.75 border-2 border-current" />}
                  </Button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
