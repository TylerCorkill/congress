// The legislative fingerprint of a whole Congress (app/api/fingerprint/[congress]): every
// member who served in it and every bill or resolution they sponsored in it, with its policy
// area and how far it got. congress.gov has no endpoint for bills by sponsor party, state or
// policy area, so this walks member/congress/{congress} and each member's whole
// sponsored-legislation list (see memberBills): ~550 members, one to a dozen 250-item pages
// each, some 2,000 requests. Uncached that takes ten minutes or so, so it runs in the
// background; the route answers 202 with progress until the aggregate is in the disk cache.
// The shape is Fingerprint in @congress/core/fingerprint; bump FINGERPRINT_VERSION when it
// or the way it's built changes.
import { FIRST_CONGRESS, type FPBill, type FPMember, type Fingerprint } from '@congress/core/fingerprint';
import { congressFirstYear, currentCongress, partyKey, stateCode } from '@congress/core/format';
import { stageFromLatest } from '@congress/core/status';
import { cachedOrBuilding, newBuilds, type Build } from './build';
import { congressApiWith, isDemoKey } from './congress';
import { HttpError } from './errors';
import type { Fetched, FingerprintPending } from './http';

// v4: stages are read with the bill type, and agree with the sentences (CR-93).
// v1 and v2 stopped paging members' lists early and missed bills.
// v5: more passage wordings are read (CR-96).
export const FINGERPRINT_VERSION = 'v5';
export { FIRST_CONGRESS };

/** The cache key; ttlFor gives it a day while the Congress sits, 30 days after. */
export const fingerprintKey = (c: number) => `fingerprint/${FINGERPRINT_VERSION}/${c}`;

let builds = newBuilds();

/** Uncached congress.gov requests are spaced 250 ms apart: a build shares the key's 5,000 requests an hour with everything else. */
export const PACE_MS = 250;
let nextSlot = 0;
export const timing = {
  /** Resolves at the next upstream slot. */
  pace(): Promise<void> {
    const at = Math.max(Date.now(), nextSlot);
    nextSlot = at + PACE_MS;
    return timing.sleep(at - Date.now());
  },
  sleep: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
};

/** Forgets every build (tests). */
export function resetFingerprints() {
  builds = newBuilds();
  nextSlot = 0;
}

/**
 * The route's answer: the cached aggregate (a Fetched), or a FingerprintPending while a build
 * runs (cachedOrBuilding, build.ts). fresh starts a rebuild that also refetches every upstream
 * page.
 */
export async function fingerprintFor(c: number, fresh: boolean, keepAlive: (p: Promise<unknown>) => void): Promise<Fetched | FingerprintPending> {
  if (isDemoKey()) throw new HttpError(403, 'The fingerprint of a Congress needs a congress.gov API key (CONGRESS_API_KEY in apps/web/.env).');
  return cachedOrBuilding(builds, { id: c, key: fingerprintKey(c), fresh, keepAlive, build: (b) => buildFingerprint(c, fresh, b) });
}

/** congressApiWith at the upstream pace, retrying a 429 or 5xx twice. */
export async function throttled(apiPath: string, params: Record<string, string>, fresh: boolean): Promise<Fetched> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await congressApiWith(apiPath, params, fresh, () => timing.pace());
    } catch (e) {
      if (attempt >= 2 || !(e instanceof HttpError) || (e.status !== 429 && e.status < 500)) throw e;
      const s = Number(e.retryAfter);
      await timing.sleep(Number.isInteger(s) && s > 0 && s <= 600 ? s * 1000 : 30e3);
    }
  }
}

type MemberListPage = {
  members?: {
    bioguideId?: string;
    name?: string;
    partyName?: string;
    state?: string;
    district?: number | null;
    terms?: { item?: { chamber?: string; startYear?: number; endYear?: number | null }[] };
  }[];
  pagination?: { next?: string };
};

type SponsoredPage = {
  sponsoredLegislation?: {
    congress?: number;
    type?: string | null;
    number?: string | null;
    title?: string;
    introducedDate?: string;
    policyArea?: { name?: string } | null;
    latestAction?: { text?: string } | null;
  }[];
  pagination?: { next?: string };
};

const PAGE = 250;

type RawBill = { bill: Omit<FPBill, 'member' | 'area'>; area: string };

export async function buildFingerprint(c: number, fresh: boolean, b: Build): Promise<Fingerprint> {
  const first = congressFirstYear(c);
  const members: FPMember[] = [];

  // Everyone who served in the Congress (without currentMember, congress.gov lists former
  // members too). The same pages the Members list loads.
  const seenMember = new Set<string>();
  for (let offset = 0; offset < 8 * PAGE; offset += PAGE) {
    const page = (await throttled(`member/congress/${c}`, { limit: String(PAGE), offset: String(offset) }, fresh)).body as MemberListPage;
    const list = page.members ?? [];
    for (const m of list) {
      if (!m.bioguideId || seenMember.has(m.bioguideId)) continue;
      seenMember.add(m.bioguideId);
      // The chamber they sat in during this Congress: their last term that overlaps it (chamberOf in MembersView).
      const terms = m.terms?.item ?? [];
      let chamber = '';
      for (const t of terms) if ((t.startYear ?? 0) <= first + 1 && (t.endYear == null || t.endYear >= first)) chamber = t.chamber ?? '';
      if (!chamber && terms.length) chamber = terms[terms.length - 1].chamber ?? '';
      members.push({
        bioguideId: m.bioguideId,
        name: m.name ?? '',
        party: partyKey(m.partyName),
        state: stateCode(m.state),
        chamber: chamber.toLowerCase().includes('senate') ? 'Senate' : 'House',
        district: m.district ?? null,
      });
    }
    if (!page.pagination?.next || !list.length) break;
  }
  b.total = members.length;

  // Each member's bills, 4 members at a time (pace() sets the rate).
  const perMember: RawBill[][] = new Array(members.length);
  let firstError: unknown;
  let next = 0;
  const worker = async () => {
    while (next < members.length) {
      const i = next++;
      try {
        perMember[i] = await memberBills(members[i].bioguideId, c, fresh);
      } catch (e) {
        // An upstream status (a 429 that outlasted the retries) stays the response's.
        const msg = `sponsored legislation of ${members[i].bioguideId}: ${(e as Error).message}`;
        firstError ??= e instanceof HttpError ? new HttpError(e.status, msg, e.retryAfter) : new Error(msg, { cause: e });
        perMember[i] = [];
      }
      b.done++;
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  if (firstError) throw firstError;

  // Policy areas in name order and bills in member order, so the same upstream data always gives the same bytes.
  const areas = [...new Set(perMember.flat().map((r) => r.area).filter(Boolean))].sort();
  const areaIndex = new Map(areas.map((a, i) => [a, i]));
  const bills: FPBill[] = perMember.flatMap((list, member) =>
    list.map(({ bill, area }) => ({ member, type: bill.type, number: bill.number, title: bill.title, area: area ? areaIndex.get(area)! : -1, stage: bill.stage, introduced: bill.introduced })),
  );
  return { congress: c, members, areas, bills };
}

/**
 * A member's whole sponsored-legislation list, keeping Congress c's bills and resolutions
 * (amendments, which have no type, are left out). The whole list, because it has no usable
 * order: it starts newest first, but further down it can jump back decades and then forward
 * again (Eleanor Holmes Norton's runs 117th, 102nd…113th, 117th, 114th…116th, 117th), so no
 * stopping point is safe. The pages are the same for every Congress and are the ones the
 * member page loads, so one crawl serves every Congress (and the member page) from the cache.
 */
export async function memberBills(id: string, c: number, fresh: boolean): Promise<RawBill[]> {
  const out: RawBill[] = [];
  const seen = new Set<string>(); // a list that shifts while it's paged can repeat an item
  for (let offset = 0; offset < 100 * PAGE; offset += PAGE) {
    const page = (await throttled(`member/${id}/sponsored-legislation`, { limit: String(PAGE), offset: String(offset) }, fresh)).body as SponsoredPage;
    const items = page.sponsoredLegislation ?? [];
    for (const it of items) {
      if (it.congress !== c || !it.type || !it.number || seen.has(it.type + it.number)) continue;
      seen.add(it.type + it.number);
      out.push({
        bill: {
          type: it.type.toLowerCase(),
          number: it.number,
          title: it.title ?? '',
          stage: stageFromLatest({ text: it.latestAction?.text ?? '' }, it.type),
          introduced: it.introducedDate ?? '',
        },
        area: it.policyArea?.name ?? '',
      });
    }
    if (!page.pagination?.next || !items.length) break;
  }
  return out;
}

/** Whether a Congress has a fingerprint: the 93rd (1973, when congress.gov's bill records become complete) to the current one. */
export const hasFingerprint = (c: number) => c >= FIRST_CONGRESS && c <= currentCongress();
