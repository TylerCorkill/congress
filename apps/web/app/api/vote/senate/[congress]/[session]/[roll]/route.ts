import { cached, TTL } from '@/lib/server/cache';
import { handle, int } from '@/lib/server/http';
import { senateVote } from '@/lib/server/senate';

type Params = { params: Promise<{ congress: string; session: string; roll: string }> };

// One Senate roll call, parsed from senate.gov XML. Published roll calls never
// change, so they're cached for 30 days.
export const GET = handle(async (_req: Request, { params }: Params) => {
  const p = await params;
  const [c, s, r] = [int(p.congress), int(p.session), int(p.roll)];
  return cached(`vote/senate/${c}/${s}/${r}`, 30 * TTL.DAY, () => senateVote(c, s, r));
});
