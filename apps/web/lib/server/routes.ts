// The bodies of the Route Handlers: each route.ts is a one-line call into this file, so
// they're tested here without Next.
import { cached, DAY, HOUR } from './cache';
import { checkPath, congressApi, isDemoKey, parseQuery } from './congress';
import { HttpError } from './errors';
import { FIRST_CONGRESS, fingerprintFor, hasFingerprint } from './fingerprint';
import { int, serve } from './http';
import { senateVote, senateVoteList } from './senate';
import { titleSearch } from './titles';

const search = (req: Request) => new URL(req.url).search;

/**
 * /api/cg/<congress.gov path>?<params> -> https://api.congress.gov/v3/<path> (JSON, key added
 * server-side, disk-cached). segs are the path segments Next parsed. ?fresh=1 or
 * Cache-Control: no-cache (sent on a forced RTK Query refetch) skips the cache.
 */
export const proxyGET = (req: Request, segs: string[]) =>
  serve(req, async (v) => {
    const apiPath = checkPath(segs);
    const query = parseQuery(search(req));
    const fresh = query.fresh === '1' || /no-cache/i.test(req.headers.get('cache-control') ?? '');
    // The upstream fetch isn't tied to the request, so it finishes (and fills the cache) even if the client leaves.
    return congressApi(v, apiPath, query, fresh);
  });

/** Whether the server is on the shared DEMO_KEY (the layout also reads this directly). */
export const configGET = (req: Request) => serve(req, async () => ({ demoKey: isDemoKey() }));

/**
 * The legislative fingerprint of a Congress: 200 with the aggregate once it's cached, 202
 * {building, done, total} while it's being built (poll again). Only ?fresh=1 rebuilds it:
 * unlike the proxy, this route ignores Cache-Control: no-cache, which browsers send on a hard
 * reload, and a rebuild takes minutes.
 */
export const fingerprintGET = (req: Request, congress: string, keepAlive: (p: Promise<unknown>) => void) =>
  serve(req, async () => {
    const c = int(congress);
    if (!hasFingerprint(c)) throw new HttpError(404, `No fingerprint for Congress ${c}: they run from the ${FIRST_CONGRESS}rd to the current one`);
    return fingerprintFor(c, parseQuery(search(req)).fresh === '1', keepAlive);
  });

/**
 * The bills of a Congress whose titles match ?q=, a page at a time (?offset=, ?limit= up to 50):
 * {congress, total, closest, bills}, or 202 {building, done, total} while the Congress's list is
 * being read (titles.ts). Only ?fresh=1 reads it again before it expires, and not within half an hour.
 */
export const titleSearchGET = (req: Request, congress: string, keepAlive: (p: Promise<unknown>) => void) =>
  serve(req, async () => titleSearch(int(congress), parseQuery(search(req)), keepAlive));

/** One Senate roll call, parsed from senate.gov XML. Published roll calls never change, so they're cached for 30 days. */
export const senateVoteGET = (req: Request, p: { congress: string; session: string; roll: string }) =>
  serve(req, async (v) => {
    const [c, s, roll] = [int(p.congress), int(p.session), int(p.roll)];
    // v3: earlier entries lack the short question and result, amendment and last names, and count
    // Guilty and Not Guilty as not voting. v4: v3 could hold an empty roll call for one not yet
    // taken.
    return cached(`vote/senate/v4/${c}/${s}/${roll}`, 30 * DAY, false, () => {
      v.upstream();
      return senateVote(c, s, roll);
    });
  });

/** Every Senate roll call in a session with its tally (senate.gov's vote menu). The list grows while the Senate sits, so it refreshes hourly. */
export const senateVoteListGET = (req: Request, p: { congress: string; session: string }) =>
  serve(req, async (v) => {
    const [c, s] = [int(p.congress), int(p.session)];
    // v2: earlier entries could hold another session's votes (senate.gov's file for a new one).
    return cached(`votes/senate/v2/${c}/${s}`, HOUR, parseQuery(search(req)).fresh === '1', () => {
      v.upstream();
      return senateVoteList(c, s);
    });
  });
