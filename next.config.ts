import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The old app used hash routes (#/bill/119/hr/1). Those never reach the server,
  // so app/legacy-hash.tsx rewrites them client-side.
};

export default nextConfig;
