import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { ReactElement } from 'react';
import { render, screen } from '@congress/test-utils/render';
import { connection } from 'next/server';
import RootLayout, { metadata } from './layout';


const KEY = process.env.CONGRESS_API_KEY;
beforeEach(() => {
  jest.mocked(connection).mockClear();
});
afterEach(() => {
  if (KEY === undefined) delete process.env.CONGRESS_API_KEY;
  else process.env.CONGRESS_API_KEY = KEY;
});

async function demoKeyFor(env: string | undefined) {
  if (env === undefined) delete process.env.CONGRESS_API_KEY;
  else process.env.CONGRESS_API_KEY = env;
  const el = (await RootLayout({ children: <p>child</p> })) as ReactElement<{ children: ReactElement<{ children: ReactElement<{ config: { demoKey: boolean } }> }> }>;
  return el.props.children.props.children.props.config.demoKey;
}

describe('RootLayout', () => {
  test('waits for the request, and reads the key at request time', async () => {
    expect(await demoKeyFor(undefined)).toBe(true);
    expect(connection).toHaveBeenCalled();
    expect(await demoKeyFor('')).toBe(true);
    expect(await demoKeyFor('real-key')).toBe(false);
  });

  test('the page frame wraps the children', async () => {
    delete process.env.CONGRESS_API_KEY;
    const el = await RootLayout({ children: <p>child</p> });
    // <html> can't be rendered into a div: render its body's contents.
    const html = el as ReactElement<{ lang: string; className: string; children: ReactElement<{ children: ReactElement }> }>;
    expect(html.props.lang).toBe('en');
    expect(html.props.className).toContain('font-mock');
    render(html.props.children.props.children);
    expect(screen.getByText('child').closest('main')).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Demo key.');
    expect(screen.getByText('All collections')).toBeInTheDocument();
  });

  test('metadata names the site', () => {
    expect(metadata.title).toBe('Congress');
    expect(String(metadata.description)).toContain('congress.gov');
  });
});
