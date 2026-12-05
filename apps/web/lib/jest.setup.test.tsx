// Smoke test for the jest setup (jest.setup.tsx): the Next mocks and the `@/` alias.
import { describe, expect, test } from '@jest/globals';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { render, screen } from '@congress/test-utils/render';
import { linkCitations } from '@/lib/citations';

describe('jest setup', () => {
  test('next/link renders an anchor and notFound throws', () => {
    render(<Link href="/bill/119/hr/1">Bill</Link>);
    expect(screen.getByRole('link', { name: 'Bill' })).toHaveAttribute('href', '/bill/119/hr/1');
    expect(() => notFound()).toThrow('NEXT_NOT_FOUND');
    expect(linkCitations('', 119)).toEqual([]);
  });
});
