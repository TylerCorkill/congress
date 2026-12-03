import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Workspace packages ship TypeScript source; Next compiles them with the app.
  transpilePackages: ['@congress/api', '@congress/core', '@congress/ui'],
  // The API routes (app/api/**/route.go) are Go Route Handlers; they need Go 1.24+.
  experimental: { goRoutes: true },
  // The old app used hash routes (#/bill/119/hr/1). Those never reach the server,
  // so components/LegacyHashRedirect.tsx rewrites them client-side. The native app applies
  // these same redirects to deep links: keep redirectedHref() in @congress/core/legacy in step.
  async redirects() {
    return [
      // The watchlist is gone (#5); old bookmarks land on Bills.
      { source: '/watchlist', destination: '/', permanent: false },
      // House roll calls moved to the Votes section (#4). The query string carries over.
      { source: '/browse/house-votes', destination: '/votes?chamber=house', permanent: false },
    ];
  },
};

export default nextConfig;
