// Bill title search (app/api/search/bills/[congress]). congress.gov has no search endpoint, so
// the server reads a Congress's whole bill list once, keeps it, and answers searches from it:
// bill/{congress}, 250 a page, newest-updated first, four pages at a time at the shared pace
// (throttled, fingerprint.ts), some 85 requests for a Congress. Which titles match, and in what
// order, is searchTitles in @congress/core/titleSearch. Bump TITLES_VERSION when the shape or
// the way the list is built changes.
import { FIRST_CONGRESS } from '@congress/core/fingerprint';
import { currentCongress } from '@congress/core/format';
import { prepareTitles, searchesTitles } from '@congress/core/titleSearch';
import { cachedOrBuilding, newBuilds, type Build } from './build';
import { MINUTE, readCached } from './cache';
import { isDemoKey } from './congress';
import { HttpError } from './errors';
import { throttled } from './fingerprint';
import type { Fetched, FingerprintPending } from './http';

export const TITLES_VERSION = 'v1';
export const titlesKey = (c: number) => `titles/${TITLES_VERSION}/${c}`;

export type ListedBill = {
  /** Lower case: hr, s, hres, ... */
  type: string;
  number: string;
  title: string;
  /** YYYY-MM-DD, or '' */
  introducedDate: string;
  latestAction: { text: string; actionDate: string } | null;
};

/** complete: the list held as many bills as congress.gov counted. */
export type TitleList = { complete: boolean; bills: ListedBill[] };

/**
 * How long an empty list, or one that came out short, is kept: a Congress that has just begun
 * has none at first and thousands within days, so it must not be held for a day.
 */
export const SHORT_TTL = 30 * MINUTE;
export const PAGE_SIZE = 250;
export const MAX_RESULTS = 50;
export const MAX_QUERY = 300;

let builds = newBuilds();

/** Forgets every build (tests). */
export function resetTitles() {
  builds = newBuilds();
}

type BillPage = {
  bills?: {
    type?: string;
    number?: string | number;
    title?: string;
    introducedDate?: string;
    latestAction?: { text?: string; actionDate?: string } | null;
  }[];
  pagination?: { count?: number };
};

/** The whole list, fetched fresh. b counts bills read of congress.gov's count. */
export async function buildTitles(c: number, b: Build): Promise<TitleList> {
  const get = async (offset: number) =>
    (await throttled(`bill/${c}`, { sort: 'updateDate desc', limit: String(PAGE_SIZE), offset: String(offset) }, true)).body as BillPage;
  // A bill that is updated while the pages load moves to the top: those it passes are read
  // twice, and it may not be read at all, so page 1 is read again at the end.
  const found = new Map<string, ListedBill>();
  const add = (page: BillPage) => {
    for (const it of page.bills ?? []) {
      if (!it.type || !it.number) continue;
      const type = it.type.toLowerCase();
      const a = it.latestAction;
      found.set(`${type}/${it.number}`, {
        type,
        number: String(it.number),
        title: it.title ?? '',
        introducedDate: it.introducedDate ?? '',
        latestAction: a ? { text: a.text ?? '', actionDate: a.actionDate ?? '' } : null,
      });
    }
    b.done = Math.min(found.size, b.total);
  };

  const first = await get(0);
  const count = first.pagination?.count ?? 0;
  b.total = count;
  add(first);
  let next = PAGE_SIZE;
  let failed = false;
  const worker = async () => {
    while (next < count && !failed) {
      const offset = next;
      next += PAGE_SIZE;
      try {
        add(await get(offset));
      } catch (e) {
        failed = true; // the others stop after the page they are on
        throw e;
      }
    }
  };
  // Settled, not all: a failed build must not leave requests running behind it.
  const failure = (await Promise.allSettled(Array.from({ length: 4 }, worker))).find((r) => r.status === 'rejected');
  if (failure) throw failure.reason;

  let now = count;
  if (count > 0) {
    const again = await get(0);
    now = again.pagination?.count ?? count;
    b.total = now;
    add(again);
  }
  const complete = found.size === now;
  if (!complete) console.warn(`bill titles of the ${c}th Congress: ${found.size} bills read, congress.gov counts ${now}`);
  return { complete, bills: [...found.values()] };
}

/** An empty or short list is only good for SHORT_TTL. */
function usable(hit: Fetched): Fetched | null {
  const list = hit.body as TitleList;
  if (list.complete && list.bills.length) return hit;
  return Date.now() - hit.at < SHORT_TTL ? { ...hit, ttl: SHORT_TTL } : null;
}

/** A query string's whole number: 0 unless it is one, and never below. */
const whole = (s: string | undefined, fallback: number) => {
  const n = Number(s || fallback);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : fallback;
};

/**
 * The route's answer: a page of the bills whose titles match q (a Fetched, with listed: how
 * many bills the Congress's list holds), or a
 * FingerprintPending while the Congress's list is being read. fresh reads it again, unless it
 * was read within SHORT_TTL.
 */
export async function titleSearch(
  c: number,
  { q = '', offset, limit, fresh }: Record<string, string>,
  keepAlive: (p: Promise<unknown>) => void,
): Promise<Fetched | FingerprintPending> {
  if (isDemoKey()) throw new HttpError(403, 'Searching bill titles needs a congress.gov API key (CONGRESS_API_KEY in apps/web/.env).');
  if (!(c >= FIRST_CONGRESS && c <= currentCongress())) {
    throw new HttpError(404, `No titles for Congress ${c}: they run from the ${FIRST_CONGRESS}rd to the current one`);
  }
  const query = q.slice(0, MAX_QUERY);
  if (!searchesTitles(query)) throw new HttpError(400, 'Type at least 3 letters or numbers to search titles');
  // Anyone can ask for ?fresh=1, and a list costs some 85 of the key's requests: not within
  // SHORT_TTL of the last one.
  const again = fresh === '1' && !(await readCached(titlesKey(c), SHORT_TTL));
  const list = await cachedOrBuilding(builds, { id: c, key: titlesKey(c), fresh: again, keepAlive, build: (b) => buildTitles(c, b), usable });
  if (!('kind' in list)) return list;
  const all = (list.body as TitleList).bills;
  const { bills, closest } = prepareTitles(all)(query);
  const from = whole(offset, 0);
  const size = Math.min(whole(limit, MAX_RESULTS), MAX_RESULTS);
  return { ...list, body: { congress: c, total: bills.length, listed: all.length, closest, bills: bills.slice(from, from + size) } };
}
