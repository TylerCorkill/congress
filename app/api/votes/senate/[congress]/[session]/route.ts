import { NextRequest } from 'next/server';
import { cached, TTL } from '@/lib/server/cache';
import { handle, int } from '@/lib/server/http';
import { senateVoteList } from '@/lib/server/senate';

type Params = { params: Promise<{ congress: string; session: string }> };

// Every Senate roll call in a session with its tally (senate.gov's vote menu).
// The list grows while the Senate is in session, so it refreshes hourly.
export const GET = handle(async (req: NextRequest, { params }: Params) => {
  const p = await params;
  const [c, s] = [int(p.congress), int(p.session)];
  return cached(`votes/senate/${c}/${s}`, TTL.HOUR, () => senateVoteList(c, s), {
    fresh: req.nextUrl.searchParams.get('fresh') === '1',
  });
});
