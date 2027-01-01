import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { LoadingRows } from './LoadingRows';

const rows = (c: HTMLElement) => c.querySelectorAll('[aria-hidden="true"]');
const widths = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('[style]')].map((b) => b.style.width);

describe('LoadingRows', () => {
  test('four still rows by default, hidden from screen readers, with the label announced', () => {
    const { container } = render(<LoadingRows label="Loading bills" className="lr" />);
    expect(container.firstChild).toHaveClass('lr');
    expect(rows(container)).toHaveLength(4);
    expect(rows(container)[0]).toHaveClass('border-t', 'border-line');
    expect(screen.getByRole('status')).toHaveTextContent('Loading bills');
    expect(screen.getByRole('status')).toHaveClass('text-muted', 'mt-4');
    expect(container.innerHTML).not.toContain('animate-');
  });

  test('silent, the label is shown and not announced', () => {
    render(<LoadingRows label="Loading bills" silent />);
    expect(screen.getByText('Loading bills')).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });

  test('a custom number of rows; the bar widths repeat', () => {
    const { container } = render(<LoadingRows rows={8} label="Loading" />);
    expect(rows(container)).toHaveLength(8);
    expect(widths(container).filter((_, i) => i % 2 === 0)).toEqual(['72%', '55%', '83%', '48%', '66%', '77%', '59%', '72%']);
    expect(widths(container).slice(0, 2)).toEqual(['72%', '36%']);
  });

  test('rows={0} shows only the label', () => {
    const { container } = render(<LoadingRows rows={0} label="Loading votes" />);
    expect(rows(container)).toHaveLength(0);
    expect(screen.getByRole('status')).not.toHaveClass('mt-4');
  });
});
