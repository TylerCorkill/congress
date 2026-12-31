import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { ReactElement } from 'react';
import { render, screen } from '@congress/test-utils/render';
import { connection } from 'next/server';
import RootLayout, { metadata } from './layout';


const KEY = process.env.CONGRESS_API_KEY;
const UMAMI = { id: process.env.UMAMI_WEBSITE_ID, url: process.env.UMAMI_SCRIPT_URL };
const setEnv = (name: string, value: string | undefined) => {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
};
beforeEach(() => {
  jest.mocked(connection).mockClear();
  delete process.env.UMAMI_WEBSITE_ID;
  delete process.env.UMAMI_SCRIPT_URL;
});
afterEach(() => {
  if (KEY === undefined) delete process.env.CONGRESS_API_KEY;
  else process.env.CONGRESS_API_KEY = KEY;
  setEnv('UMAMI_WEBSITE_ID', UMAMI.id);
  setEnv('UMAMI_SCRIPT_URL', UMAMI.url);
});

async function drawBody() {
  const el = (await RootLayout({ children: <p>child</p> })) as ReactElement<{ children: ReactElement<{ children: ReactElement }> }>;
  return render(el.props.children.props.children);
}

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

  test.each([undefined, '', '  '])('no analytics when the website ID is %p', async (id) => {
    setEnv('UMAMI_WEBSITE_ID', id);
    process.env.UMAMI_SCRIPT_URL = 'https://stats.example/c.js';
    await drawBody();
    expect(screen.queryByTestId('next-script')).not.toBeInTheDocument();
  });

  test.each([
    [undefined, 'https://stats.corkill.io/c.js'],
    [' ', 'https://stats.corkill.io/c.js'],
    ['https://stats.example/c.js', 'https://stats.example/c.js'],
  ])('with a website ID and script address %p, the script is there once', async (url, src) => {
    process.env.UMAMI_WEBSITE_ID = ' site-id ';
    setEnv('UMAMI_SCRIPT_URL', url);
    await drawBody();
    expect(screen.getAllByTestId('next-script')).toHaveLength(1);
    expect(screen.getByTestId('next-script')).toHaveAttribute('data-src', src);
    expect(screen.getByTestId('next-script')).toHaveAttribute('data-website-id', 'site-id');
  });

  test('metadata names the site', () => {
    expect(metadata.title).toBe('Congress');
    expect(String(metadata.description)).toContain('congress.gov');
  });
});
