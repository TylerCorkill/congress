import { describe, expect, jest, test } from '@jest/globals';
import { act, fireEvent, render, screen, within } from '@congress/test-utils/render';
import { MeetingCalendar } from './MeetingCalendar';

const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const strip = (name: string, counts: [string, number][]) => ({ name, days: new Map(counts.map(([d, n]) => [day(d), Array.from({ length: n }, (_, i) => ({ title: `${i}` }))])) });
// two weeks from Monday, November 30; today is Thursday, December 10
const window = { start: day('2026-11-30'), weeks: 2, today: day('2026-12-10') };
const house = strip('House', [
  ['2026-12-01', 1],
  ['2026-12-02', 2],
  ['2026-12-03', 3],
  ['2026-12-04', 5],
  ['2026-12-07', 6],
  ['2026-12-08', 9],
  ['2026-12-09', 10],
]);
const press = (key: string) => act(() => void fireEvent.keyDown(document.activeElement!, { key }));
const name = (el: Element | null) => el?.getAttribute('aria-label');

describe('MeetingCalendar', () => {
  test('a block per chamber with its total, shades and counts that match the input', () => {
    render(<MeetingCalendar {...window} strips={[house]} onSelect={() => {}} className="x" />);
    const block = screen.getByRole('group', { name: 'House, 36 meetings' });
    const buttons = within(block).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['1', '2', '3', '5', '6', '9', '10']);
    const shades = buttons.map((b) => /bg-scale-(\d)/.exec(b.className)![1]);
    expect(shades).toEqual(['2', '2', '3', '3', '4', '4', '5']);
    expect(name(buttons[0])).toBe('House, Tuesday, December 1, 1 meeting');
    expect(buttons[0]).toHaveClass('size-11', 'border-mark');
    // today has no meetings: a thicker outline, and read
    expect(screen.getByText('House, Thursday, December 10, no meetings, today').parentElement).toHaveClass('border-3', 'border-ink', 'bg-scale-1');
    expect(screen.getByRole('list', { name: 'Legend' })).toHaveTextContent('01 to 23 to 56 to 910 or moreToday');
  });

  test('one tab stop a block: the latest day up to today, then the one last reached', () => {
    render(<MeetingCalendar {...window} strips={[house, strip('Senate', [['2026-12-11', 1]])]} onSelect={() => {}} />);
    const stops = () => screen.getAllByRole('button').filter((b) => b.tabIndex !== -1).map(name);
    expect(stops()).toEqual(['House, Wednesday, December 9, 10 meetings', 'Senate, Friday, December 11, 1 meeting']);
    const first = screen.getByRole('button', { name: /December 1,/ });
    act(() => first.focus());
    expect(stops()[0]).toBe('House, Tuesday, December 1, 1 meeting');
  });

  test('arrows move a week or a day, skip empty days and stop at the edges', () => {
    render(<MeetingCalendar {...window} strips={[house]} onSelect={() => {}} />);
    act(() => screen.getByRole('button', { name: /December 1,/ }).focus());
    const at = () => name(document.activeElement)!.split(', ')[2];
    press('ArrowLeft');
    expect(at()).toBe('December 1');
    press('ArrowUp');
    expect(at()).toBe('December 1');
    press('ArrowDown');
    expect(at()).toBe('December 2');
    press('ArrowRight');
    expect(at()).toBe('December 9');
    press('ArrowDown');
    expect(at()).toBe('December 9');
    press('ArrowUp');
    expect(at()).toBe('December 8');
    press('ArrowLeft');
    expect(at()).toBe('December 1');
    press('Home');
    expect(at()).toBe('December 1');
  });

  test('a key on something that is not a day does nothing', () => {
    render(<MeetingCalendar {...window} strips={[house]} onSelect={() => {}} />);
    const month = screen.getByText('Dec');
    fireEvent.keyDown(month, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(document.body);
  });

  test('Enter and Space choose a day, and the chosen one has a ring', () => {
    const onSelect = jest.fn();
    const { rerender } = render(<MeetingCalendar {...window} strips={[house]} onSelect={onSelect} />);
    const button = screen.getByRole('button', { name: /December 8/ });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    for (const key of ['Enter', ' ']) {
      act(() => button.focus());
      fireEvent.keyDown(button, { key });
      fireEvent.keyUp(button, { key });
    }
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(onSelect).toHaveBeenLastCalledWith({ t: day('2026-12-08'), strip: 'House', list: house.days.get(day('2026-12-08')) });
    rerender(<MeetingCalendar {...window} strips={[house]} selected={{ strip: 'House', t: day('2026-12-08') }} onSelect={onSelect} />);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button.querySelector('.border-current')).not.toBeNull();
    // the same day of another chamber isn't chosen
    rerender(<MeetingCalendar {...window} strips={[house]} selected={{ strip: 'Senate', t: day('2026-12-08') }} onSelect={onSelect} />);
    expect(button).toHaveAttribute('aria-pressed', 'false');
  });

  test('a chamber without meetings says so, with no grid; so does a calendar without any', () => {
    const { rerender } = render(<MeetingCalendar {...window} strips={[strip('Senate', [])]} onSelect={() => {}} />);
    expect(screen.getByRole('group', { name: 'Senate, 0 meetings' })).toHaveTextContent('No meetings in these weeks.');
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<MeetingCalendar {...window} strips={[]} onSelect={() => {}} />);
    expect(screen.getByText('No meetings in these weeks.')).toBeInTheDocument();
    expect(screen.queryByRole('group')).toBeNull();
  });

  test('opens at its right end', () => {
    const width = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollWidth')!;
    Object.defineProperty(Element.prototype, 'scrollWidth', { configurable: true, get: () => 700 });
    const { container } = render(<MeetingCalendar {...window} strips={[house]} onSelect={() => {}} />);
    expect(container.querySelector('.overflow-x-auto')!.scrollLeft).toBe(700);
    Object.defineProperty(Element.prototype, 'scrollWidth', width);
  });
});
