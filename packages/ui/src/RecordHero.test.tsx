import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@congress/test-utils/render';
import { RecordHero } from './RecordHero';
import { hasActions, heroTitleSize } from './RecordHero.types';

const title = (n: number) => 'x'.repeat(n);

describe('heroTitleSize', () => {
  test.each([
    [48, 'display'],
    [49, 'displayMd'],
    [95, 'displayMd'],
    [96, 'displaySm'],
  ])('%i characters is %s', (n, size) => {
    expect(heroTitleSize(title(n))).toBe(size);
  });
});

test('hasActions: nothing, false and empty lists are no actions', () => {
  for (const none of [undefined, null, false, '', [], [false, null]]) expect(hasActions(none)).toBe(false);
  expect(hasActions([false, 'Share'])).toBe(true);
  expect(hasActions('Share')).toBe(true);
});

describe('RecordHero', () => {
  test('the number above the h1, the status and the actions, on a band', () => {
    const { container } = render(<RecordHero number="House vote 355" title="Farm Act" status="The House passed it." actions={<button type="button">Copy link</button>} />);
    const h1 = screen.getByRole('heading', { level: 1, name: 'Farm Act' });
    expect(h1).toHaveClass('text-display', 'font-serif');
    expect(h1.previousElementSibling).toHaveTextContent('House vote 355');
    expect(screen.getByText('The House passed it.')).toHaveClass('text-standfirst', 'italic');
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeInTheDocument();
    const band = container.firstElementChild!;
    expect(band).toHaveAttribute('data-band');
    expect(band).toHaveClass('bg-band', 'text-on-masthead', '[--focus-ring:var(--on-masthead)]');
  });

  test.each([
    [49, 'text-display-md'],
    [96, 'text-display-sm'],
  ])('a title of %i characters is %s', (n, cls) => {
    render(<RecordHero number="H.R. 1" title={title(n)} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass(cls);
  });

  test('without a number the h1 comes first, with no empty paragraph', () => {
    const { container } = render(<RecordHero title="House vote 355" />);
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.previousElementSibling).toBeNull();
    expect(container.querySelector('p')).toBeNull();
  });

  test('without status or actions there is no empty element', () => {
    const { container } = render(<RecordHero number="H.R. 1" title="A bill" status="" actions={false} />);
    const box = container.firstElementChild!.firstElementChild!;
    expect(box.children).toHaveLength(1);
    expect(box.firstElementChild!.children).toHaveLength(2);
  });
});
