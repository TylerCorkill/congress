import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Workspace packages ship TypeScript source; Next compiles them with the app.
  transpilePackages: ['@congress/api', '@congress/ui'],
  // The API routes (app/api/**/route.go) are Go Route Handlers; they need Go 1.24+.
  experimental: { goRoutes: true },
  // The old app used hash routes (#/bill/119/hr/1). Those never reach the server,
  // so components/LegacyHashRedirect.tsx rewrites them client-side.
};

export default nextConfig;
