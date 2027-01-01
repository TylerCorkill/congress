import { afterEach, beforeEach, describe, expect, jest, test } from '@jest/globals';
import type { ReactElement } from 'react';
import { render, screen } from '@congress/test-utils/render';
import { connection } from 'next/server';
import { colors } from '@congress/ui/tokens';
import RootLayout, { metadata } from './layout';
import { pageBox, pageFrame } from '@/components/shell/frame';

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
    expect(await demoKeyFor('DEMO_KEY')).toBe(true);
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
    // not a live region: it would read out every page that loads
    expect(screen.getByText('child').closest('main')).not.toHaveAttribute('aria-live');
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Demo key.');
    expect(screen.getByText('All collections')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toHaveTextContent('This is not a government website.');
  });

  // jsdom has no layout: these check the structure and the classes that draw it.
  async function frame(children: React.ReactNode) {
    delete process.env.CONGRESS_API_KEY;
    const el = await RootLayout({ children });
    const html = el as ReactElement<{ children: ReactElement<{ children: ReactElement }> }>;
    return render(html.props.children.props.children);
  }

  test('ordinary content sits in the center column of the one <main>', async () => {
    await frame(
      <>
        <h1>Title</h1>
        <p>child</p>
      </>,
    );
    const [main, ...others] = screen.getAllByRole('main');
    expect(others).toHaveLength(0);
    expect([...main.children].map((c) => c.textContent)).toEqual(['Title', 'child']);
    expect(main).toHaveClass(...pageFrame.split(' '));
    expect(main).toHaveClass('[&>*]:col-start-2');
  });

  test('a data-band child is a direct child of <main>, which spans it and drops the top padding', async () => {
    await frame(
      <>
        <div data-band="">band</div>
        <p>child</p>
      </>,
    );
    const main = screen.getByRole('main');
    expect(screen.getByText('band').parentElement).toBe(main);
    expect(main).toHaveClass('[&>[data-band]]:col-[1/-1]', 'has-[>[data-band]:first-child]:pt-0');
  });

  test('the notice comes before the masthead, and they share the page box', async () => {
    await frame(<p>child</p>);
    const notice = screen.getByRole('status');
    const masthead = screen.getByRole('banner');
    expect(notice.compareDocumentPosition(masthead) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The notice sits in the box; its strip spans the window.
    for (const inner of [notice.parentElement, masthead.firstElementChild, screen.getByRole('contentinfo').firstElementChild]) {
      expect(inner).toHaveClass(...pageBox.split(' '));
    }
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

  test('the tab icon is a square SVG in the masthead colors, safe in a data URL', () => {
    const { icon } = metadata.icons as { icon: string };
    expect(icon.startsWith('data:image/svg+xml,')).toBe(true);
    // A bare # would end the URL there.
    expect(icon).not.toContain('#');
    const svg = decodeURIComponent(icon);
    expect(svg).toContain(colors.light.masthead);
    expect(svg).toContain(colors.light.goldRule);
    expect(svg).not.toContain('rx=');
  });
});
