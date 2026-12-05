import { describe, expect, test } from '@jest/globals';
import nextConfig from './next.config';

describe('next.config', () => {
  test('redirects the retired watchlist and House votes routes', async () => {
    const rules = await nextConfig.redirects!();
    expect(rules).toEqual([
      { source: '/watchlist', destination: '/', permanent: false },
      { source: '/browse/house-votes', destination: '/votes?chamber=house', permanent: false },
    ]);
  });

  test('transpiles the workspace packages and enables Go routes', () => {
    expect(nextConfig.transpilePackages).toEqual(['@congress/api', '@congress/core', '@congress/ui']);
    expect(nextConfig.experimental).toEqual({ goRoutes: true });
  });
});
