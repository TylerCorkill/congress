import { describe, expect, test } from '@jest/globals';
import { sanitize } from './sanitize';

describe('sanitize', () => {
  test('keeps allowed tags', () => {
    expect(sanitize('<p>Hello <b>bold</b> <em>it</em></p><ul><li>one</li></ul>')).toBe('<p>Hello <b>bold</b> <em>it</em></p><ul><li>one</li></ul>');
  });

  test('unwraps disallowed tags but keeps their text and allowed children', () => {
    expect(sanitize('<p>a<blink>b<i>c</i></blink> <a href="https://x.test/">link</a></p>')).toBe('<p>ab<i>c</i> link</p>');
  });

  test('removes every attribute', () => {
    expect(sanitize('<p onclick="alert(1)" class="c">hi <b style="x">b</b></p>')).toBe('<p>hi <b>b</b></p>');
  });

  test('returns an empty string without a DOMParser', () => {
    const real = globalThis.DOMParser;
    // @ts-expect-error simulating the server
    delete globalThis.DOMParser;
    try {
      expect(sanitize('<p>x</p>')).toBe('');
    } finally {
      globalThis.DOMParser = real;
    }
  });
});
