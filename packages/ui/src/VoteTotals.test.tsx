import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@congress/test-utils/render';
import { VoteTotals, voteShares } from './VoteTotals';

const bar = (c: HTMLElement) => Array.from(c.querySelector('[aria-hidden="true"]')!.children) as HTMLElement[];

describe('VoteTotals', () => {
  test('each count has its word, Yes first; the bar is hidden and shares yes and no only', () => {
    const { container } = render(<VoteTotals yes={376} no={43} />);
    const yes = screen.getByText('Yes').parentElement!;
    const no = screen.getByText('No').parentElement!;
    expect(yes).toHaveClass('text-yes');
    expect(yes).toHaveTextContent('376 Yes');
    expect(no).toHaveClass('text-no');
    expect(no).toHaveTextContent('43 No');
    expect(yes.compareDocumentPosition(no)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByText('376')).toHaveClass('font-serif', 'text-vote-total');
    expect(container.querySelector('.num')).not.toBeNull();
    const [y, n] = bar(container);
    expect(y).toHaveClass('bg-yes');
    expect(Number(y.style.flexGrow)).toBeCloseTo(376 / 419);
    expect(n).toHaveClass('bg-no');
  });

  test('compact: one line each, grouped, over a thinner bar', () => {
    const { container } = render(<VoteTotals yes={1204} no={43} compact className="x" />);
    expect(screen.getByText('1,204 yes')).toHaveClass('text-yes');
    expect(screen.getByText('43 no')).toHaveClass('text-no');
    expect(container.firstElementChild).toHaveClass('x');
    expect(container.querySelector('[aria-hidden="true"]')).toHaveClass('h-2.5');
  });

  test.each([
    [435, 0, ['bg-yes']],
    [0, 99, ['bg-no']],
    [0, 0, ['bg-scale-2']],
  ])('%i to %i: no sliver for a zero side', (yes, no, classes) => {
    const { container } = render(<VoteTotals yes={yes} no={no} />);
    expect(bar(container)).toHaveLength(1);
    expect(bar(container)[0]).toHaveClass(classes[0]);
  });

  test('voteShares', () => {
    expect(voteShares(3, 1)).toEqual([0.75, 0.25]);
    expect(voteShares(435, 0)).toEqual([1, 0]);
    expect(voteShares(0, 0)).toEqual([0, 0]);
  });
});
