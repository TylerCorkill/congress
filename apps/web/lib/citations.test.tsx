import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@congress/test-utils/render';
import { linkCitations } from './citations';

describe('linkCitations', () => {
  test('links each citation and keeps the text between them', () => {
    const { container } = render(<p>{linkCitations('Passed H.R. 1 and then went on.', 119)}</p>);
    const link = screen.getByRole('link', { name: /H\.R\. 1/ });
    expect(link).toHaveAttribute('href', '/bill/119/hr/1');
    expect(link).toHaveClass('font-medium');
    expect(container).toHaveTextContent('Passed H.R. 1 and then went on.');
  });

  test('plain text has no links; nullish text gives nothing', () => {
    render(<p>{linkCitations('Referred to committee.', 119, '2024-01-01')}</p>);
    expect(screen.queryByRole('link')).toBeNull();
    expect(linkCitations(null, 119)).toEqual([]);
    expect(linkCitations(undefined, 119)).toEqual([]);
  });
});
