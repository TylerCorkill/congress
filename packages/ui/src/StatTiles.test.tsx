import { describe, expect, jest, test } from '@jest/globals';
import { fireEvent, render, screen } from '@congress/test-utils/render';
import { RouterProvider } from 'react-aria-components';
import { StatTiles } from './StatTiles';

describe('StatTiles', () => {
  test('a list of labels and counts, with commas; 0 is a count and strings stay as given', () => {
    const { container } = render(
      <StatTiles
        className="x"
        items={[
          { label: 'Bills', value: 20654 },
          { label: 'Laws', value: 0 },
          { label: 'Reports', value: 'about 2' },
        ]}
      />,
    );
    expect(screen.getAllByRole('term').map((e) => e.textContent)).toEqual(['Bills', 'Laws', 'Reports']);
    expect(screen.getAllByRole('definition').map((e) => e.textContent)).toEqual(['20,654', '0', 'about 2']);
    expect(container.querySelector('dl')).toHaveClass('x', 'tablet:grid-cols-4');
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('a tile with href is a link to it, read with its count and at least 44px tall', () => {
    const push = jest.fn();
    const onPress = jest.fn();
    render(
      <RouterProvider navigate={push}>
        <StatTiles routerOptions={{ scroll: false }} items={[{ label: 'Reports', value: 1200, href: '/reports', onPress }]} />
      </RouterProvider>,
    );
    const link = screen.getByRole('link', { name: 'Reports' });
    expect(link).toHaveAccessibleDescription('1,200');
    expect(link).toHaveClass('underline', 'after:inset-0');
    expect(link.closest('div')).toHaveClass('min-h-11', 'relative');
    fireEvent.click(link);
    expect(push).toHaveBeenCalledWith('/reports', { scroll: false });
    expect(onPress).toHaveBeenCalled();
  });

  test('a tile with only onPress is a button', () => {
    const onPress = jest.fn();
    render(<StatTiles items={[{ label: 'Nominations', value: 3, onPress }]} />);
    const button = screen.getByRole('button', { name: 'Nominations' });
    expect(button).toHaveAccessibleDescription('3');
    fireEvent.click(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('nothing without items', () => {
    const { container } = render(<StatTiles items={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
