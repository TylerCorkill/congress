// Every story, in light and dark: it renders without Storybook's error display or a page
// error, and axe finds no violations in it (the same check as the a11y panel, which is set
// to `test: 'error'`). Reads the story list from storybook-static/index.json and visits the
// built Storybook served at STORYBOOK_URL (default http://127.0.0.1:6006).
import { afterAll, beforeAll, describe, expect, test } from '@jest/globals';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright';

const URL_BASE = (process.env.STORYBOOK_URL ?? 'http://127.0.0.1:6006').replace(/\/$/, '');
const index = JSON.parse(readFileSync(join(__dirname, '..', 'storybook-static', 'index.json'), 'utf8')) as {
  entries: Record<string, { id: string; title: string; name: string; type: string; parameters?: { a11y?: { test?: string } } }>;
};
const stories = Object.values(index.entries).filter((e) => e.type === 'story');

let browser: Browser;
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
});

describe.each(['light', 'dark'])('%s', (theme) => {
  test.each(stories.map((s) => [`${s.title} / ${s.name}`, s.id] as const))('%s', async (_name, id) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    try {
      // a11y.manual stops addon-a11y's own axe run after each story, which would race ours
      // ("Axe is already running"); this test runs the same check itself.
      await page.goto(`${URL_BASE}/iframe.html?id=${encodeURIComponent(id)}&viewMode=story&globals=theme:${theme};a11y.manual:!true`);
      await page.waitForSelector('body.sb-show-main, body.sb-show-errordisplay', { timeout: 20_000 });
      const shown = await page.evaluate(() => (document.body.classList.contains('sb-show-errordisplay') ? document.body.innerText : ''));
      expect(shown).toBe('');
      expect(errors).toEqual([]);
      // addon-themes sets data-theme in an effect, after the story first renders.
      await page.waitForSelector(`html[data-theme="${theme}"]`, { state: 'attached', timeout: 5_000 });
      const { violations } = await new AxeBuilder({ page }).include('#storybook-root').analyze();
      expect(violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`)).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
