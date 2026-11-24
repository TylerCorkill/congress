'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  congressApi,
  useGetBillsByCongressAndBillTypeQuery,
  useGetBillsByCongressQuery,
  useGetLawsByCongressQuery,
} from '@/store/congressApi.generated';
import { useAppDispatch, useDemoKey } from '@/store/hooks';
import { CURRENT_CONGRESS, isBillType, label, ordinal, PAGE_SIZE, TYPE_NAME } from '@/lib/format';
import { billHref, withParams } from '@/lib/routes';
import { usePooledDetails } from '@/lib/fetching';
import type { BillListItem } from '@/lib/api-types';
import { BillRow } from '../bills';
import { Empty, ErrorBox, Loading, PageHead, Pager } from '../ui';

// congress.gov only sorts lists by updateDate, so the latest-action sorts fetch
// the most recently updated page and reorder it in the browser.
const actionDate = (b: BillListItem) => b.latestAction?.actionDate || '';
const billKey = (b: BillListItem) => `${b.congress}-${String(b.type).toLowerCase()}-${b.number}`;
type Counts = Map<string, number | null>;
const BILL_SORTS: Record<
  string,
  { label: string; blurb: string; api: 'updateDate desc' | 'updateDate asc'; needsCounts?: boolean; compare?: (a: BillListItem, b: BillListItem, counts: Counts) => number }
> = {
  updated: { label: 'Recently updated', blurb: 'Most recently updated', api: 'updateDate desc' },
  'updated-asc': { label: 'Least recently updated', blurb: 'Least recently updated', api: 'updateDate asc' },
  action: { label: 'Latest action, newest (this page)', blurb: 'Most recently updated', api: 'updateDate desc', compare: (a, b) => actionDate(b).localeCompare(actionDate(a)) },
  'action-asc': { label: 'Latest action, oldest (this page)', blurb: 'Most recently updated', api: 'updateDate desc', compare: (a, b) => actionDate(a).localeCompare(actionDate(b)) },
  supporters: {
    label: 'Most supporters (this page)',
    blurb: 'Most recently updated',
    api: 'updateDate desc',
    needsCounts: true,
    // Unknown counts sort last; ties fall back to the newest latest action.
    compare: (a, b, counts) => (counts.get(billKey(b)) ?? -1) - (counts.get(billKey(a)) ?? -1) || actionDate(b).localeCompare(actionDate(a)),
  },
};

export function BillsView({ congress, type, sort: sortParam, offset }: { congress: number; type: string; sort: string; offset: number }) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const sort = BILL_SORTS[sortParam] ? sortParam : 'updated';
  const cfg = BILL_SORTS[sort];
  const [q, setQ] = useState('');
  const [goto, setGoto] = useState('');

  const page = { congress, sort: cfg.api, limit: PAGE_SIZE, offset };
  const laws = useGetLawsByCongressQuery(page, { skip: type !== 'law' });
  const byType = useGetBillsByCongressAndBillTypeQuery(
    { ...page, billType: (isBillType(type) ? type : 'hr') },
    { skip: !isBillType(type) },
  );
  const all = useGetBillsByCongressQuery(page, { skip: type !== '' && (type === 'law' || isBillType(type)) });
  const query = type === 'law' ? laws : isBillType(type) ? byType : all;
  const bills = useMemo(() => (query.data?.bills || []) as BillListItem[], [query.data]);
  const total = query.data?.pagination?.count ?? bills.length;

  // Supporters = sponsor + cosponsors; the list doesn't include counts, so look
  // each bill up (6 at a time, cached by the proxy). Skipped on the DEMO_KEY.
  const showCounts = !demoKey;
  const details = usePooledDetails(
    bills,
    billKey,
    async (b) => {
      const t = String(b.type).toLowerCase();
      if (!isBillType(t)) throw new Error('Not a bill');
      const { bill } = await dispatch(
        congressApi.endpoints.getBill.initiate({ congress: Number(b.congress), billType: t, billNumber: Number(b.number) }, { subscribe: false }),
      ).unwrap();
      return (bill?.sponsors?.length ? 1 : 0) + (bill?.cosponsors?.count ?? 0);
    },
    showCounts && bills.length > 0,
  );

  const go = (o: Record<string, unknown>) =>
    router.push(withParams('/', { congress, type, sort: sort === 'updated' ? '' : sort, ...o }));

  const onGoto = (e: React.FormEvent) => {
    e.preventDefault();
    const m = goto.toLowerCase().replace(/[\s.]/g, '').match(/^(hr|s|hjres|sjres|hconres|sconres|hres|sres)(\d+)$/);
    if (goto && !m) return alert('Enter a bill like "HR 1234", "S 5", or "HJRES 3".');
    if (m) router.push(billHref(congress, m[1], m[2]));
  };

  const needle = q.trim().toLowerCase();
  const ordered = cfg.compare ? [...bills].sort((a, b) => cfg.compare!(a, b, details as Counts)) : bills;
  const shown = needle ? ordered.filter((b) => `${label(b.type, b.number)} ${b.title} ${b.latestAction?.text}`.toLowerCase().includes(needle)) : ordered;
  const counted = bills.filter((b) => details.has(billKey(b))).length;
  const asc = cfg.api.endsWith('asc');

  let body: React.ReactNode;
  if (query.isFetching && !query.data) body = <Loading msg="Loading bills…" />;
  else if (query.error) body = <ErrorBox error={query.error} />;
  else if (cfg.needsCounts && showCounts && counted < bills.length) body = <Loading msg={`Counting supporters… ${counted} of ${bills.length}`} />;
  else
    body = (
      <>
        {shown.length ? (
          <ul>
            {shown.map((b) => (
              <BillRow key={billKey(b)} b={b} showSupporters={showCounts} supporters={details.get(billKey(b))} />
            ))}
          </ul>
        ) : (
          <Empty>No bills match.</Empty>
        )}
        <Pager
          offset={offset}
          size={PAGE_SIZE}
          total={total}
          hrefFor={(o) => withParams('/', { congress, type, sort: sort === 'updated' ? '' : sort, offset: o || '' })}
          labels={[`← ${asc ? 'Older' : 'Newer'}`, `${asc ? 'Newer' : 'Older'} →`]}
        />
      </>
    );

  return (
    <>
      <PageHead title="Bills" sub={`${cfg.blurb} legislation in the ${ordinal(congress)} Congress.`} />
      <form className="card mb-4 flex flex-wrap items-end gap-3 px-4 py-3.5" onSubmit={onGoto}>
        <label className="field">
          Congress
          <select value={congress} onChange={(e) => go({ congress: e.target.value, offset: '' })}>
            {Array.from({ length: CURRENT_CONGRESS - 92 }, (_, i) => CURRENT_CONGRESS - i).map((c) => (
              <option key={c} value={c}>
                {ordinal(c)} Congress
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Type
          <select value={type} onChange={(e) => go({ type: e.target.value, offset: '' })}>
            {[['', 'All bills & resolutions'], ['law', 'Became law'], ...Object.entries(TYPE_NAME)].map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Sort
          <select value={sort} onChange={(e) => go({ sort: e.target.value === 'updated' ? '' : e.target.value, offset: '' })}>
            {Object.entries(BILL_SORTS).map(([v, o]) => (
              <option key={v} value={v} disabled={o.needsCounts && demoKey}>
                {o.label}
                {o.needsCounts && demoKey ? ' (needs API key)' : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="field min-w-[180px] flex-1">
          Filter this page
          <input className="w-full" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search titles, sponsors, actions…" autoComplete="off" />
        </label>
        <label className="field">
          Go to bill
          <input value={goto} onChange={(e) => setGoto(e.target.value)} placeholder="e.g. HR 1, S. 5" size={12} autoComplete="off" />
        </label>
        <button type="submit" className="primary">
          Go
        </button>
      </form>
      <div className="card">{body}</div>
    </>
  );
}
