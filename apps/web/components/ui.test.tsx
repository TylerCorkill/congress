import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@congress/test-utils/render';
import { ErrorBox, ExtLinks, SafeHtml } from './ui';

describe('ErrorBox', () => {
  test('shows the message of an Error or a thrown value', () => {
    const { rerender } = render(<ErrorBox error={new Error('boom')} />);
    expect(screen.getByText('boom')).toBeInTheDocument();
    rerender(<ErrorBox error={{ status: 500, data: { error: 'upstream down' } }} />);
    expect(screen.getByText(/upstream down|500/)).toBeInTheDocument();
  });
});

describe('ExtLinks', () => {
  test('links each distinct safe URL, labelled by label, type, format, name or "Link"', () => {
    render(
      <ExtLinks
        list={[
          { url: 'https://a.test/1', label: 'Label' },
          { url: 'https://a.test/2', type: 'PDF' },
          { url: 'https://a.test/3', format: 'Formatted Text' },
          { url: 'https://a.test/4', name: 'Named' },
          { url: 'https://a.test/5' },
          { url: 'https://a.test/1', label: 'Duplicate' },
          { url: 'javascript:alert(1)', label: 'Unsafe' },
          { label: 'No URL' },
        ]}
      />,
    );
    const names = screen.getAllByRole('link').map((l) => l.textContent);
    expect(names).toEqual(['Label ↗', 'PDF ↗', 'Formatted Text ↗', 'Named ↗', 'Link ↗']);
  });

  test('renders nothing for an empty or missing list', () => {
    const { container, rerender } = render(<ExtLinks />);
    expect(container).toBeEmptyDOMElement();
    rerender(<ExtLinks list={[{ url: 'javascript:x' }]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('SafeHtml', () => {
  test('renders the sanitized markup', () => {
    const { container } = render(<SafeHtml html={'<p onclick="x()">hello <u>there</u></p>'} />);
    expect(container.querySelector('.summary')?.innerHTML).toBe('<p>hello there</p>');
  });
});
