import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { PageTitle } from './PageTitle';

describe('PageTitle', () => {
  test('an h1 and the sentence under it', () => {
    const { container } = render(<PageTitle title="Nominations" intro="Who the President has named." className="mb-4" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Nominations' })).toBeTruthy();
    expect(container.querySelector('p')!.textContent).toBe('Who the President has named.');
    expect(container.firstElementChild!.className).toContain('mb-4');
  });

  test('no paragraph without a sentence', () => {
    const { container } = render(<PageTitle title="Treaties" />);
    expect(container.querySelector('p')).toBeNull();
  });
});
