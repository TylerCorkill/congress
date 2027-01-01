import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { GlanceFrame, LinksFrame } from './pageParts';

describe('the frames beside a record', () => {
  test('a fact is lines, links in a row or plain words; none, no frame', () => {
    const { container, rerender } = render(<GlanceFrame facts={[]} />);
    expect(container).toBeEmptyDOMElement();
    rerender(
      <GlanceFrame
        facts={[
          { label: 'Lines', values: [{ text: 'One', href: '/one' }, { text: 'Two' }] },
          { label: 'Row', links: [{ label: 'A', href: '/a' }, { label: 'B' }] },
          { label: 'Words', value: 'Plain' },
        ]}
      />,
    );
    expect(screen.getByRole('link', { name: 'One' })).toHaveAttribute('href', '/one');
    expect(screen.getByRole('link', { name: 'A' }).parentElement).toHaveTextContent('A, B');
    expect(screen.getByText('Plain')).toBeInTheDocument();
  });

  test('links with and without a heading; empty groups, no frame', () => {
    const { container, rerender } = render(<LinksFrame title="Related" groups={[{ heading: 'Reports', items: [] }]} />);
    expect(container).toBeEmptyDOMElement();
    rerender(<LinksFrame title="Related" groups={[{ items: [{ key: 'x', label: 'Linked', href: '/x', sub: 'Under it' }] }, { heading: 'Also', items: [{ label: 'Unlinked' }] }]} />);
    expect(screen.getByRole('link', { name: 'Linked' })).toHaveAttribute('href', '/x');
    expect(screen.getByText('Under it')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Also' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Unlinked' })).toBeNull();
  });
});
