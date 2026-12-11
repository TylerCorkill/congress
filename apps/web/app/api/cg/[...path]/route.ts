import { proxyGET } from '@/lib/server/routes';

// Proxy: /api/cg/<congress.gov path> -> api.congress.gov/v3 (lib/server/routes.ts).
export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  return proxyGET(req, (await params).path);
}
