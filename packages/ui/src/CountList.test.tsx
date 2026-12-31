import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@congress/test-utils/render';
import { CountList } from './CountList';

describe('CountList', () => {
  test('labels and their numbers, with commas; 0 is a count and strings stay as given', () => {
    const { container } = render(
      <CountList
        className="x"
        counts={[
          { label: 'Introduced', value: 20654 },
          { label: 'Became law', value: 0 },
          { label: 'Other', value: 'about 2' },
        ]}
      />,
    );
    expect(screen.getAllByRole('term').map((e) => e.textContent)).toEqual(['Introduced', 'Became law', 'Other']);
    expect(screen.getAllByRole('definition').map((e) => e.textContent)).toEqual(['20,654', '0', 'about 2']);
    expect(container.querySelector('dl')).toHaveClass('x');
    expect(screen.getByText('20,654')).toHaveClass('font-serif', 'num');
  });

  test('nothing without counts', () => {
    const { container } = render(<CountList counts={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
