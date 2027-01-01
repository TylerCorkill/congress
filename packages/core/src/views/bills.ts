'use client';

import { useMemo, useState } from 'react';
import { congressApi, useGetBillsByCongressAndBillTypeQuery, useGetBillsByCongressQuery, useGetLawsByCongressQuery } from '@congress/api/generated';
import type { BillDetail, BillListItem } from '@congress/api/types';
import { useTrack, useTrackText, type FilterName } from '../analytics';
import { billCountLine, billListRow, billRowMeta, countingSupportersText, withStatus, type BillLike, type SponsorLike } from '../bills';
import { useNow, usePooledDetails } from '../fetching';
import { useFrontPage } from './frontPage';
import { type BillChamber, currentCongress, fmtDate, isBillChamber, isBillType, label, ordinal, PAGE_SIZE, TYPE_LABEL, TYPE_NAME, typeInChamber } from '../format';
import type { BillsParams } from '../routeParams';
import { useNavigator } from '../nav';
import { notYet, type NotYet } from '../newCongress';
import { withParams } from '../routes';
import { useAppDispatch, useDemoKey } from '../store';
import type { Chip } from '../ui';

// The Bills list (/?congress=&chamber=&type=&sort=&from=&to=&limit=&offset=, params from
// parseBillsParams in ../routeParams): the list query, per-bill enrichment, the sorts,
// filters and chips. The web view is apps/web/components/views/BillsView.tsx.

export { BILL_LIMITS, type BillsParams } from '../routeParams';

// congress.gov only sorts lists by updateDate, so the latest-action sorts fetch
// the most recently updated page and reorder it on the client.
const actionDate = (b: BillListItem) => b.latestAction?.actionDate || '';
export const billKey = (b: BillListItem) => `${b.congress}-${String(b.type).toLowerCase()}-${b.number}`;
/** What a bill's detail adds to its list row: supporters (sponsor + cosponsors), the sponsor and any law numbers. */
export type BillRowDetail = { supporters: number; sponsor?: SponsorLike; laws?: unknown[] };
type Details = Map<string, BillRowDetail | null>;
const supportersOf = (d: Details, b: BillListItem) => d.get(billKey(b))?.supporters;

export type BillSort = {
  label: string;
  api: 'updateDate desc' | 'updateDate asc';
  needsCounts?: boolean;
  compare?: (a: BillListItem, b: BillListItem, details: Details) => number;
};
export const BILL_SORTS: Record<string, BillSort> = {
  updated: { label: 'Recently updated', api: 'updateDate desc' },
  'updated-asc': { label: 'Least recently updated', api: 'updateDate asc' },
  action: { label: 'Latest action, newest (this page)', api: 'updateDate desc', compare: (a, b) => actionDate(b).localeCompare(actionDate(a)) },
  'action-asc': { label: 'Latest action, oldest (this page)', api: 'updateDate desc', compare: (a, b) => actionDate(a).localeCompare(actionDate(b)) },
  supporters: {
    label: 'Most supporters (this page)',
    api: 'updateDate desc',
    needsCounts: true,
    // Unknown counts sort last; ties fall back to the newest latest action.
    compare: (a, b, d) => (supportersOf(d, b) ?? -1) - (supportersOf(d, a) ?? -1) || actionDate(b).localeCompare(actionDate(a)),
  },
};

// Chamber (?chamber=house|senate, absent = Both) only narrows the Type list; the type
// drives the query. Picking a type never changes the chamber. Picking a chamber keeps
// the kind of measure (typeInChamber): congress.gov lists one bill type or all of them,
// so "House, all types" would take four merged lists that can't be paged, and All types
// or Became law become that chamber's bills. Both keeps the type.
export type BillsChamber = 'both' | BillChamber;
const TYPE_SHORT: Record<string, string> = {
  hr: 'Bills', s: 'Bills', hjres: 'Joint resolutions', sjres: 'Joint resolutions',
  hconres: 'Concurrent resolutions', sconres: 'Concurrent resolutions', hres: 'Simple resolutions', sres: 'Simple resolutions',
};
export function billTypeOptions(chamber: BillsChamber): { id: string; label: string; code?: string }[] {
  if (chamber === 'both')
    return [
      { id: '', label: 'All types' },
      { id: 'law', label: 'Became law' },
      ...Object.keys(TYPE_NAME).map((id) => ({ id, label: TYPE_NAME[id], code: TYPE_LABEL[id] })),
    ];
  const prefix = chamber === 'house' ? 'h' : 's';
  return Object.keys(TYPE_NAME)
    .filter((id) => id.startsWith(prefix))
    .map((id) => ({ id, label: TYPE_SHORT[id], code: TYPE_LABEL[id] }));
}
// The Sort choices; the supporter sort needs per-bill details, which the DEMO_KEY skips.
export const billSortOptions = (demoKey: boolean) =>
  Object.entries(BILL_SORTS).map(([id, o]) => ({ id, label: o.label + (o.needsCounts && demoKey ? ' (needs API key)' : ''), disabled: !!o.needsCounts && demoKey }));

// congress.gov's own list: laws by Congress, else a legislation search for the Congress.
export function congressGovList(congress: number, type: string) {
  if (type === 'law') return `https://www.congress.gov/public-laws/${ordinal(congress)}-congress`;
  return `https://www.congress.gov/search?q=${encodeURIComponent(JSON.stringify({ congress: [String(congress)], source: 'legislation' }))}`;
}

const toDateTime = (d: string) => (d ? `${d}T00:00:00Z` : undefined);

function detailOf(bill?: BillDetail): BillRowDetail {
  return { supporters: (bill?.sponsors?.length ? 1 : 0) + (bill?.cosponsors?.count ?? 0), sponsor: bill?.sponsors?.[0], laws: bill?.laws };
}

export type BillsBody = 'loading' | 'error' | 'counting' | 'empty' | 'list';

export function useBillsView({ congress, chamber, type, sort: sortParam, offset, from, to, limit }: BillsParams) {
  const nav = useNavigator();
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const sort = BILL_SORTS[sortParam] ? sortParam : 'updated';
  const cfg = BILL_SORTS[sort];
  // "Filter this page": matches the loaded page only.
  const [q, setText] = useState('');
  const track = useTrack();
  const trackText = useTrackText('bills');
  // Each control sends `filter` before the address changes; choosing what it shows doesn't.
  const filtered = (name: FilterName, changed: boolean) => {
    if (changed) track('filter', { list: 'bills', name });
  };
  const setQ = (s: string) => {
    trackText(s);
    setText(s);
  };

  // What Congress just did, above the unfiltered first page only (it loads nothing elsewhere).
  const frontPage = useFrontPage({ congress, chamber, type, sort, offset, from, to, limit });

  // The current filters as URL params (defaults left out).
  const params = { congress: congress === currentCongress() ? '' : congress, chamber, type, sort: sort === 'updated' ? '' : sort, from, to, limit: limit === PAGE_SIZE ? '' : limit };
  const hrefWith = (o: Record<string, unknown>) => withParams('/', { ...params, offset: '', ...o });
  const go = (o: Record<string, unknown>) => nav.push(hrefWith(o), { scroll: false });
  const pageHref = (o: number) => withParams('/', { ...params, offset: o || '' });
  // Pick a chamber: Both keeps the type; House or Senate keep the kind of measure.
  const setChamber = (c: BillsChamber) => {
    if (c === (chamber || 'both')) return;
    filtered('chamber', true);
    go(isBillChamber(c) ? { chamber: c, type: typeInChamber(type, c) } : { chamber: '' });
  };

  // The laws list takes no date range.
  const dates = { fromDateTime: toDateTime(from), toDateTime: toDateTime(to) };
  const page = { congress, sort: cfg.api, limit, offset };
  const laws = useGetLawsByCongressQuery(page, { skip: type !== 'law' });
  const byType = useGetBillsByCongressAndBillTypeQuery({ ...page, ...dates, billType: isBillType(type) ? type : 'hr' }, { skip: !isBillType(type) });
  const all = useGetBillsByCongressQuery({ ...page, ...dates }, { skip: type === 'law' || isBillType(type) });
  const query = type === 'law' ? laws : isBillType(type) ? byType : all;
  // Which list this is: paging and sorting stay within one. A query's own `data` can be
  // another list's (each hook keeps its last answer), so keep the answer with its list.
  const list = [congress, type, type === 'law' ? '' : from, type === 'law' ? '' : to].join('|');
  const [held, setHeld] = useState({ list, data: query.currentData });
  if (query.currentData && (held.data !== query.currentData || held.list !== list)) setHeld({ list, data: query.currentData });
  const data = query.currentData ?? (held.list === list ? held.data : undefined);
  const bills = useMemo(() => ((data?.bills || []) as (BillListItem & BillLike)[]).map(withStatus), [data]);
  const total = data?.pagination?.count ?? bills.length;
  // While the next page or sort of this list loads, the previous rows stay (dimmed).
  const stale = query.isFetching && !query.currentData && !!data;

  // List items carry neither sponsor nor counts: look each bill up (6 at a time, cached
  // by the proxy) for its sponsor and supporters (sponsor + cosponsors). Skipped on the DEMO_KEY.
  const enrich = !demoKey;
  const details = usePooledDetails<BillListItem, BillRowDetail>(
    bills,
    billKey,
    async (b) => {
      const t = String(b.type).toLowerCase();
      if (!isBillType(t)) throw new Error('Not a bill');
      const { bill } = await dispatch(
        congressApi.endpoints.getBill.initiate({ congress: Number(b.congress), billType: t, billNumber: Number(b.number) }, { subscribe: false }),
      ).unwrap();
      return detailOf(bill);
    },
    enrich && bills.length > 0,
  );

  const needle = q.trim().toLowerCase();
  // Other lists give no `laws`: a row that became law says so once its detail is in.
  const known = bills.map((b) => {
    const laws = details.get(billKey(b))?.laws;
    return laws?.length ? withStatus({ ...b, laws }) : b;
  });
  const ordered = cfg.compare ? [...known].sort((a, b) => cfg.compare!(a, b, details)) : known;
  const shown = needle
    ? ordered.filter((b) => {
        const d = details.get(billKey(b));
        // the sponsor both as the row shows the name and as the API writes it
        const words = [label(b.type, b.number), b.title, b.latestAction?.text, b.status?.text, d?.sponsor?.fullName, d ? billRowMeta({ ...d, supporters: 0 }) : ''];
        return words.join(' ').toLowerCase().includes(needle);
      })
    : ordered;
  const now = useNow();
  // What each row of the list says, in order.
  const rows = shown.map((b) => {
    const d = details.get(billKey(b));
    return {
      ...billListRow(b, now),
      /** The sponsor and supporters are still coming. */
      loading: enrich && d === undefined,
      meta: (d && billRowMeta(d)) || undefined,
    };
  });
  const counted = bills.filter((b) => details.has(billKey(b))).length;

  // Active filters, each a chip that drops it.
  const chips: Chip[] = [];
  if (congress !== currentCongress()) chips.push({ label: `${ordinal(congress)} Congress`, href: hrefWith({ congress: '' }) });
  // A chamber always comes with one of its own types, whose chip names the chamber too
  // ("House joint resolutions"), so it gets no chip of its own; removing the type chip
  // clears both (House + Bills would just be the House default again).
  if (type) chips.push({ label: type === 'law' ? 'Became law' : `${TYPE_NAME[type] ?? type} (${TYPE_LABEL[type] ?? type})`, href: hrefWith({ type: '', chamber: '' }) });
  if (from && type !== 'law') chips.push({ label: `Updated since ${fmtDate(from)}`, href: hrefWith({ from: '' }) });
  if (to && type !== 'law') chips.push({ label: `Updated until ${fmtDate(to)}`, href: hrefWith({ to: '' }) });
  // How many of the settings under the web's "More filters" aren't their default. A chamber's
  // own first type is its default, and the laws list takes no dates.
  const defaultType = isBillChamber(chamber) ? typeInChamber('', chamber) : '';
  const noDates = type === 'law';
  const moreCount = [type !== defaultType, !noDates && !!from, !noDates && !!to, sort !== 'updated', limit !== PAGE_SIZE, congress !== currentCongress()].filter(Boolean).length;
  // The plain list for this Congress, when there is anything to reset (the page filter too).
  const changed = chamber || type || from || to || sort !== 'updated' || limit !== PAGE_SIZE || needle;
  const resetHref = changed ? withParams('/', { congress: params.congress }) : undefined;

  const body: BillsBody =
    query.isFetching && !data
      ? 'loading'
      : query.error
        ? 'error'
        : cfg.needsCounts && enrich && counted < bills.length
          ? 'counting'
          : !shown.length
            ? 'empty'
            : 'list';
  // Nothing in this Congress, whatever the page filter says: perhaps it has only just begun.
  const before = body === 'empty' && !needle && !total ? notYet(type === 'law' ? 'laws' : 'bills', congress, (c) => hrefWith({ congress: c, from: '', to: '' })) : null;
  const nothingYet: NotYet | null = before && (from || to || (type && type !== 'law')) ? { ...before, words: 'No bills match these filters.' } : before;
  // The count line holds its last words while the previous rows are still showing.
  const line =
    body === 'list' || body === 'empty'
      ? billCountLine({ loaded: bills.length, total, offset, law: type === 'law', matches: needle ? shown.length : undefined })
      : '';
  const [settled, setSettled] = useState(line);
  if (!stale && settled !== line) setSettled(line);

  return {
    congress,
    chamber: (chamber || 'both') as BillsChamber,
    type,
    from,
    to,
    sort,
    offset,
    limit,
    demoKey,
    frontPage,
    /** congress.gov's page for this list. */
    siteHref: congressGovList(congress, type),
    q,
    setQ,
    needle,
    query,
    bills,
    total,
    stale,
    details,
    shown,
    rows,
    countLine: stale ? settled : line,
    countingText: countingSupportersText(counted, bills.length),
    chips,
    moreCount,
    resetHref,
    body,
    /** An empty list of the current Congress: what to say and the way to the one before. */
    notYet: nothingYet,
    pageHref,
    go,
    setChamber,
    setType: (t: string) => {
      filtered('type', t !== type);
      go({ type: t });
    },
    setSort: (s: string) => {
      filtered('sort', s !== sort);
      go({ sort: s === 'updated' ? '' : s });
    },
    setLimit: (n: number) => {
      filtered('page-size', n !== limit);
      go({ limit: n === PAGE_SIZE ? '' : n });
    },
    /** Apply a date range (YYYY-MM-DD or ''); a no-op when it hasn't changed. */
    setRange: (range: { from: string; to: string }) => {
      if (range.from === from && range.to === to) return;
      filtered('dates', true);
      go({ from: range.from, to: range.to });
    },
  };
}

export type BillsView = ReturnType<typeof useBillsView>;
