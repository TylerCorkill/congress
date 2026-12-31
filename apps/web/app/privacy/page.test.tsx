import { describe, expect, test } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import PrivacyPage, { metadata } from './page';

describe('PrivacyPage', () => {
  test('is titled Privacy, with its own tab title', () => {
    render(<PrivacyPage />);
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy' })).toBeInTheDocument();
    expect(metadata.title).toBe('Privacy · Congress');
  });

  test('covers the website and the mobile app separately', () => {
    render(<PrivacyPage />);
    expect(screen.getByRole('heading', { level: 2, name: 'The website' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'The mobile app' })).toBeInTheDocument();
  });

  test('gives the GitHub issues page as the contact', () => {
    render(<PrivacyPage />);
    const url = 'https://github.com/TylerCorkill/congress/issues';
    expect(screen.getByRole('link', { name: url })).toHaveAttribute('href', url);
  });
});
