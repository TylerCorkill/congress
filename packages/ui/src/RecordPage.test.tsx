import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@congress/test-utils/render';
import { DetailLayout, FactList, Frame, RecordSection } from './RecordPage';
import { hasContent } from './RecordPage.types';

test('hasContent: null, booleans, empty strings and lists of them are nothing', () => {
  for (const none of [undefined, null, false, true, '', [], [false, '', null]]) expect(hasContent(none)).toBe(false);
  expect(hasContent(0)).toBe(true);
  expect(hasContent([false, 'x'])).toBe(true);
});

describe('RecordSection', () => {
  test('an h2, the note and the content', () => {
    render(
      <RecordSection title="How the House voted" note="A note.">
        <p>Body</p>
      </RecordSection>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'How the House voted' })).toHaveClass('text-section');
    expect(screen.getByText('A note.')).toHaveClass('text-muted');
    expect(screen.getByText('Body')).toBeInTheDocument();
  });
  test('no note: no empty element; no content: nothing', () => {
    const { container, rerender } = render(<RecordSection title="T">Body</RecordSection>);
    expect(container.firstElementChild!.children).toHaveLength(1);
    rerender(<RecordSection title="T">{false}</RecordSection>);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('Frame', () => {
  test('a centred h2 inside two lines', () => {
    const { container } = render(<Frame title="At a glance">Body</Frame>);
    expect(screen.getByRole('heading', { level: 2, name: 'At a glance' })).toHaveClass('text-panel', 'text-center');
    const outer = container.firstElementChild!;
    expect(outer).toHaveClass('border-line-strong', 'p-1');
    expect(outer.firstElementChild).toHaveClass('border-line-strong', 'bg-surface');
  });
  test('no content: nothing', () => {
    const { container } = render(<Frame title="At a glance">{null}</Frame>);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('FactList', () => {
  test('a description list: 0 and a node are kept, empty values are left out', () => {
    const { container } = render(
      <FactList
        facts={[
          { label: 'Bill', value: <a href="/bill/119/hr/1">H.R. 1</a> },
          { label: 'Cosponsors', value: 0 },
          { label: 'Undefined', value: undefined },
          { label: 'Null', value: null },
          { label: 'False', value: false },
          { label: 'Empty', value: '' },
        ]}
      />,
    );
    expect(container.firstElementChild!.tagName).toBe('DL');
    expect(screen.getAllByRole('term').map((e) => e.textContent)).toEqual(['Bill', 'Cosponsors']);
    expect(screen.getAllByRole('definition').map((e) => e.textContent)).toEqual(['H.R. 1', '0']);
    expect(screen.getByRole('link', { name: 'H.R. 1' })).toBeInTheDocument();
  });
  test('no facts: nothing', () => {
    const { container, rerender } = render(<FactList facts={[]} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<FactList facts={[{ label: 'A', value: '' }]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('DetailLayout', () => {
  test('the sections and the aside', () => {
    const { container } = render(<DetailLayout aside={<p>Frames</p>}>Sections</DetailLayout>);
    const [main, aside] = container.firstElementChild!.children;
    expect(main).toHaveTextContent('Sections');
    expect(aside).toHaveAttribute('data-aside');
    expect(aside).toHaveTextContent('Frames');
  });
  test('no aside: only the sections', () => {
    const { container } = render(<DetailLayout aside={false}>Sections</DetailLayout>);
    expect(container.firstElementChild!.children).toHaveLength(1);
  });
});
