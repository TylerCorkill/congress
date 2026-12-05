import { describe, expect, test } from '@jest/globals';
import { hrefFromLink, legacyHashTarget, redirectedHref, splitHref } from './legacy';

describe('legacyHashTarget', () => {
  test.each([
    ['#/bill/119/hr/1', '/bill/119/hr/1'],
    ['#/bills?congress=118', '/?congress=118'],
    ['#/bills', '/'],
    ['#/', '/'],
    ['#/watchlist', '/'],
    ['#/members/', '/members'],
    ['#/votes?chamber=house', '/votes?chamber=house'],
    ['#section', null],
    ['', null],
    ['#', null],
  ])('%s', (hash, out) => {
    expect(legacyHashTarget(hash)).toBe(out);
  });
});

describe('splitHref', () => {
  test.each([
    ['/bill/1?x=1#frag', '/bill/1', '?x=1'],
    ['/bill/1#frag', '/bill/1', ''],
    ['/bill/1', '/bill/1', ''],
    ['?x=1', '/', '?x=1'],
    ['#x', '/', ''],
    ['', '/', ''],
    ['members?a=b', '/members', '?a=b'],
  ])('%s', (href, path, query) => {
    expect(splitHref(href)).toEqual({ path, query });
  });
});

describe('redirectedHref', () => {
  test.each([
    ['/watchlist', '/'],
    ['/watchlist/', '/'],
    ['/browse/house-votes', '/votes?chamber=house'],
    ['/browse/house-votes?session=1&chamber=senate', '/votes?session=1&chamber=house'],
    ['/bill/119/hr/1/', '/bill/119/hr/1'],
    ['/', '/'],
    ['/members?state=OR', '/members?state=OR'],
  ])('%s', (href, out) => {
    expect(redirectedHref(href)).toBe(out);
  });
});

describe('hrefFromLink', () => {
  test.each([
    ['congress://bill/119/hr/1', '/bill/119/hr/1'],
    ['congress:///bill/119/hr/1', '/bill/119/hr/1'],
    ['congress:', '/'],
    ['https://host.example/bill/119/hr/1?x=1', '/bill/119/hr/1?x=1'],
    ['http://host.example', '/'],
    ['https://host.example?q=1', '/?q=1'],
    ['/members', '/members'],
    ['https://host.example/#/bill/119/hr/1', '/bill/119/hr/1'],
    ['https://host.example/votes#section', '/votes'],
    ['https://host.example/#section', '/'],
    ['https://host.example#section', '/'],
    ['https://host.example/watchlist', '/'],
    ['mailto:a@b.c', null],
    ['relative/path', null],
  ])('%s', (url, out) => {
    expect(hrefFromLink(url)).toBe(out);
  });
  test('a custom scheme', () => {
    expect(hrefFromLink('other://members', 'other')).toBe('/members');
    expect(hrefFromLink('congress://members', 'other')).toBeNull();
  });
});
