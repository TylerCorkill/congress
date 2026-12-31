import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { ProgressSteps } from './ProgressSteps';
import { isDone, stepNote } from './ProgressSteps.types';

const steps = [
  { label: 'Introduced', date: 'Dec 9', done: true },
  { label: 'Committee', done: true },
  { label: 'Passed House', done: false },
  { label: 'Vetoed', date: 'Dec 23', done: false, halted: true },
  { label: 'Failed', done: true, halted: true },
];
const items = () => screen.getAllByRole('listitem');

describe('ProgressSteps', () => {
  test('reached, reached without a date, not reached and halted, each in words', () => {
    render(<ProgressSteps steps={steps} className="ps" />);
    expect(screen.getByRole('list', { name: 'Progress' })).toHaveClass('ps', 'tablet:grid-cols-(--steps)');
    expect(items().map((li) => li.textContent)).toEqual([
      'Introduced, doneDec 9',
      'Committee, doneDate not recorded',
      'Passed HouseNot yet',
      'VetoedDec 23',
      'FailedDate not recorded',
    ]);
    expect(screen.getByRole('list').style.getPropertyValue('--steps')).toBe('repeat(5, minmax(0, 1fr))');
  });

  test('halted steps are marked like reached ones, with no status color', () => {
    render(<ProgressSteps steps={steps} aria-label="Stages" />);
    expect(screen.getByRole('list', { name: 'Stages' }).innerHTML).not.toMatch(/(bg|text|border)-(yes|no|danger|success|rep|dem)/);
    expect(items()[2]).toHaveClass('border-line');
    for (const i of [0, 3, 4]) expect(items()[i]).toHaveClass('border-ink');
  });

  test('nothing without steps', () => {
    const { container } = render(<ProgressSteps steps={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  test('an undone step is "Not yet" even with a date', () => {
    expect(stepNote({ label: 'x', date: 'Dec 1', done: false })).toBe('Not yet');
    expect(isDone({ label: 'x', done: true, halted: true })).toBe(false);
  });
});
