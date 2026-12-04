import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@congress/test-utils/render';
import { ErrorBox, ExtLinks, Grid, LinkCard, SafeHtml, photoUrl } from './ui';

describe('ErrorBox', () => {
  test('shows the message of an Error or a thrown value', () => {
    const { rerender } = render(<ErrorBox error={new Error('boom')} />);
    expect(screen.getByText('boom')).toBeInTheDocument();
    rerender(<ErrorBox error={{ status: 500, data: { error: 'upstream down' } }} />);
    expect(screen.getByText(/upstream down|500/)).toBeInTheDocument();
  });
});

describe('photoUrl', () => {
  test('builds the photo URL from a Bioguide ID', () => {
    expect(photoUrl('A000360')).toBe('https://unitedstates.github.io/images/congress/225x275/A000360.jpg');
    expect(photoUrl()).toBeUndefined();
  });
});

describe('LinkCard', () => {
  test('is a link with a name, and a line per sub, ignoring empty ones', () => {
    render(<LinkCard href="/member/A1" name="Jane" sub={['Oregon', '', 'Senate']} lead={<i data-testid="lead" />} />);
    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '/member/A1');
    expect(link).toHaveTextContent('JaneOregonSenate');
    expect(screen.getByTestId('lead')).toBeInTheDocument();
  });

  test('without an href it is a plain block; a single sub works', () => {
    render(<LinkCard name="Plain" sub="one line" />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('one line')).toBeInTheDocument();
  });

  test('no sub at all', () => {
    render(<LinkCard name="Only" />);
    expect(screen.getByText('Only')).toBeInTheDocument();
  });
});

describe('Grid', () => {
  test('wraps children, and renders nothing when empty', () => {
    const { container, rerender } = render(<Grid>{[<span key="a">a</span>]}</Grid>);
    expect(container.querySelector('.people')).toHaveTextContent('a');
    rerender(<Grid>{[]}</Grid>);
    expect(container).toBeEmptyDOMElement();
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
