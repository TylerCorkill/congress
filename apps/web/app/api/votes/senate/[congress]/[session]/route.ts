import { senateVoteListGET } from '@/lib/server/routes';

// Every Senate roll call in a session, from senate.gov's vote menu (lib/server/senate.ts, routes.ts).
export async function GET(req: Request, { params }: { params: Promise<{ congress: string; session: string }> }) {
  return senateVoteListGET(req, await params);
}
