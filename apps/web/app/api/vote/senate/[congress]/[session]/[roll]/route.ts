import { senateVoteGET } from '@/lib/server/routes';

// One Senate roll call, parsed from senate.gov XML (lib/server/senate.ts, routes.ts).
export async function GET(req: Request, { params }: { params: Promise<{ congress: string; session: string; roll: string }> }) {
  return senateVoteGET(req, await params);
}
