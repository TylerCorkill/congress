import { afterEach, describe, expect, jest, test } from '@jest/globals';
import { fireEvent, render, screen } from '@congress/test-utils/render';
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

describe('RecordHero with a portrait', () => {
  const portrait = { url: '/p.jpg', name: 'Jane Doe' };
  const band = (extra = {}) => <RecordHero number="Senator, Ohio" title="Jane Doe" status="Independent" actions={<button type="button">Open</button>} {...extra} />;
  const box = (c: HTMLElement) => c.firstElementChild!.firstElementChild!;
  // jsdom loads no pictures; say what a browser would at the moment React attaches
  const loaded = (complete: boolean, naturalWidth: number) => {
    jest.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(complete);
    jest.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(naturalWidth);
  };
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('a 4:5 box in a gold rule, then the text; beside it from 700px', () => {
    loaded(false, 0);
    const { container } = render(band({ portrait }));
    const img = screen.getByRole('img', { name: 'Portrait of Jane Doe' });
    expect(img).toHaveAttribute('src', '/p.jpg');
    expect(img).toHaveClass('size-full', 'object-cover');
    expect(img.parentElement).toHaveClass('aspect-4/5', 'w-32.5', 'tablet:w-37.5', 'desktop:w-42.5');
    const frame = img.parentElement!.parentElement!;
    expect(frame).toHaveClass('peer', 'border-gold-rule');
    expect(frame).toHaveAttribute('data-portrait');
    expect(box(container)).toHaveClass('tablet:has-data-portrait:flex-row', 'tablet:has-data-portrait:text-left');
    expect(frame.nextElementSibling).toContainElement(screen.getByRole('button', { name: 'Open' }));
    // the text and buttons line up as the column does, so both layouts follow from it
    expect(screen.getByRole('heading', { level: 1 }).parentElement).toHaveClass('[align-items:inherit]');
    expect(screen.getByRole('button', { name: 'Open' }).parentElement).toHaveClass('[justify-content:inherit]');
  });

  test('a cached picture stays', () => {
    loaded(true, 200);
    render(band({ portrait }));
    expect(screen.getByRole('img')).toBeInTheDocument();
  });

  test('a picture that fails leaves no frame and no initials; a new address is tried again', () => {
    loaded(false, 0);
    const { container, rerender } = render(band({ portrait }));
    fireEvent.error(screen.getByRole('img'));
    expect(screen.queryByRole('img')).toBeNull();
    expect(container.querySelector('[data-portrait]')).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Jane Doe' })).toBeInTheDocument();
    rerender(band({ portrait: { ...portrait, url: '/q.jpg' } }));
    expect(screen.getByRole('img')).toHaveAttribute('src', '/q.jpg');
  });

  test('one that failed before hydration is caught', () => {
    loaded(true, 0);
    render(band({ portrait }));
    expect(screen.queryByRole('img')).toBeNull();
  });

  test('without a url the band is the plain one, element for element', () => {
    const plain = render(band()).container.innerHTML;
    expect(render(band({ portrait: { name: 'Jane Doe' } })).container.innerHTML).toBe(plain);
    expect(plain).not.toContain('data-portrait');
  });

  test('a long name still steps down', () => {
    loaded(false, 0);
    render(<RecordHero title={title(96)} portrait={portrait} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('text-display-sm');
  });
});
