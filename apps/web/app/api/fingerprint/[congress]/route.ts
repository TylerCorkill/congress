import { after } from 'next/server';
import { fingerprintGET } from '@/lib/server/routes';

// The legislative fingerprint of a whole Congress: 200 with the aggregate once it's cached, 202
// while it builds (lib/server/fingerprint.ts, routes.ts). The build runs on after() the 202, for
// as long as the server process lives (on Vercel, up to maxDuration).
export const maxDuration = 300;

export async function GET(req: Request, { params }: { params: Promise<{ congress: string }> }) {
  return fingerprintGET(req, (await params).congress, (build) => after(build));
}
