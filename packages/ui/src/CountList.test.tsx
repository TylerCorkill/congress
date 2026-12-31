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

  test('with links, each row is one, named as a phrase, with room kept for its number', () => {
    render(
      <CountList
        counts={[
          { label: 'Amendments', value: 7308, href: '/browse/amendments', testID: 'a' },
          { label: 'Treaties', value: 0, href: '/browse/treaties' },
          { label: 'House', href: '/votes?chamber=house' },
        ]}
      />,
    );
    const links = screen.getAllByRole('link');
    expect(links.map((l) => [l.getAttribute('aria-label'), l.getAttribute('href')])).toEqual([
      ['Amendments, 7,308', '/browse/amendments'],
      ['Treaties, 0', '/browse/treaties'],
      ['House', '/votes?chamber=house'],
    ]);
    expect(screen.getByTestId('a')).toBe(links[0]);
    expect(screen.getAllByText('000,000')).toHaveLength(3);
    for (const l of links) expect(l).toHaveClass('min-h-11');
  });

  test('a row with no value leaves the place empty', () => {
    render(<CountList counts={[{ label: 'House' }]} />);
    expect(screen.getByRole('definition').textContent).toBe('');
  });

  test('nothing without counts', () => {
    const { container } = render(<CountList counts={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
