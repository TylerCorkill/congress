import { describe, expect, it } from 'vitest';
import { hrefFromLink, legacyHashTarget, redirectedHref, splitHref } from './legacy';

describe('legacyHashTarget', () => {
  it('maps old hash routes', () => {
    expect(legacyHashTarget('#/bill/119/hr/1')).toBe('/bill/119/hr/1');
    expect(legacyHashTarget('#/bills?congress=118')).toBe('/?congress=118');
    expect(legacyHashTarget('#/')).toBe('/');
    expect(legacyHashTarget('#/watchlist')).toBe('/');
    expect(legacyHashTarget('#/members/')).toBe('/members');
  });
  it('ignores other hashes', () => {
    expect(legacyHashTarget('#section')).toBeNull();
    expect(legacyHashTarget('')).toBeNull();
  });
});

describe('splitHref', () => {
  it('splits path and query and drops the hash', () => {
    expect(splitHref('/a?b=1#c')).toEqual({ path: '/a', query: '?b=1' });
    expect(splitHref('a#c')).toEqual({ path: '/a', query: '' });
    expect(splitHref('?x=1')).toEqual({ path: '/', query: '?x=1' });
    expect(splitHref('')).toEqual({ path: '/', query: '' });
  });
});

describe('redirectedHref', () => {
  it('applies the web redirects', () => {
    expect(redirectedHref('/watchlist')).toBe('/');
    expect(redirectedHref('/watchlist/')).toBe('/');
    expect(redirectedHref('/browse/house-votes')).toBe('/votes?chamber=house');
    expect(redirectedHref('/browse/house-votes?congress=118&chamber=senate')).toBe('/votes?congress=118&chamber=house');
    expect(redirectedHref('/bill/1/hr/2/?x=1')).toBe('/bill/1/hr/2?x=1');
    expect(redirectedHref('/')).toBe('/');
  });
});

describe('hrefFromLink', () => {
  it('reads custom-scheme, web and path links', () => {
    expect(hrefFromLink('congress://bill/119/hr/1')).toBe('/bill/119/hr/1');
    expect(hrefFromLink('congress:/members')).toBe('/members');
    expect(hrefFromLink('myapp://x', 'myapp')).toBe('/x');
    expect(hrefFromLink('https://example.com/bill/119/hr/1?x=1')).toBe('/bill/119/hr/1?x=1');
    expect(hrefFromLink('HTTP://example.com')).toBe('/');
    expect(hrefFromLink('https://example.com?q=1')).toBe('/?q=1');
    expect(hrefFromLink('/watchlist')).toBe('/');
  });
  it('follows old hash links', () => {
    expect(hrefFromLink('https://example.com/#/bill/119/hr/1')).toBe('/bill/119/hr/1');
    expect(hrefFromLink('congress://#/watchlist')).toBe('/');
    expect(hrefFromLink('/members#top')).toBe('/members');
    expect(hrefFromLink('https://example.com#top')).toBe('/');
  });
  it('rejects other links', () => {
    expect(hrefFromLink('mailto:a@b.c')).toBeNull();
    expect(hrefFromLink('bill/1')).toBeNull();
  });
});
