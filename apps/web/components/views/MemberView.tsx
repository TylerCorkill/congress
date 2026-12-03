'use client';

import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { congressApi, useGetMemberByBioguideIdQuery, useGetMemberCosponsoredLegislationQuery, useGetMemberSponsoredLegislationQuery } from '@congress/api/generated';
import { useAppDispatch, useDemoKey } from '@/store/hooks';
import { allPages, useAsync, useNow } from '@/lib/fetching';
import { congressFirstYear, ordinal, PAGE_SIZE, stateCode } from '@/lib/format';
import { withParams } from '@/lib/routes';
import { stageFromLatest } from '@/lib/status';
import type { MemberDetail, SponsoredItem } from '@congress/api/types';
import { BarRows, CongressBars, MonthBars, Treemap } from '../charts/viz';
import { BillRow } from '../bills';
import { Avatar, Button, Select, Tab as TabItem, TabList, TabPanel, Tabs } from '@congress/ui';
import { AsideCard, Breadcrumbs, DetailHeader, DetailLayout, KeyRequired, LinkedRecords, OpenOn, Panel, PanelHead, SourceCard } from '../page';
import { Empty, ErrorBox, Loading, Pagination, Party } from '../ui';

type Tab = 'sponsored' | 'cosponsored';
type Term = NonNullable<MemberDetail['terms']>[number];

// Consecutive terms in the same seat, merged: "Senate · 2009–present".
function termSpans(terms: Term[]) {
  const spans: { chamber: string; district?: number; start?: number; end?: number; first?: number; last?: number }[] = [];
  for (const t of [...terms].sort((a, b) => (a.startYear || 0) - (b.startYear || 0))) {
    const prev = spans[spans.length - 1];
    const chamber = /senate/i.test(t.chamber || '') ? 'Senate' : 'House';
    if (prev && prev.chamber === chamber && prev.district === t.district && prev.end != null && (t.startYear || 0) <= prev.end + 1) {
      prev.end = t.endYear;
      prev.last = t.congress ?? prev.last;
    } else spans.push({ chamber, district: t.district, start: t.startYear, end: t.endYear, first: t.congress, last: t.congress });
  }
  return spans.reverse();
}

// fp: the Congress the fingerprint shows (0 = all of them).
export function MemberView({ id, tab, offset, fp }: { id: string; tab: Tab; offset: number; fp: number }) {
  const demoKey = useDemoKey();
  const router = useRouter();
  const memberQ = useGetMemberByBioguideIdQuery({ bioguideId: id });
  const page = { bioguideId: id, limit: PAGE_SIZE, offset };
  const sponsoredQ = useGetMemberSponsoredLegislationQuery(page, { skip: tab !== 'sponsored' });
  const cosponsoredQ = useGetMemberCosponsoredLegislationQuery(page, { skip: tab !== 'cosponsored' });
  const listQ = tab === 'sponsored' ? sponsoredQ : cosponsoredQ;
  // A fingerprint tile swaps the list for that policy area's bills.
  const [filtered, setFiltered] = useState<{ bills: SponsoredItem[]; note: string; shown: number } | null>(null);
  const [fpPick, setFpPick] = useState<string | null>(null);
  const tabsRef = useRef<HTMLElement>(null);

  const m = memberQ.data?.member;
  const code = stateCode(m?.state);
  const crumbs = <Breadcrumbs items={[['Members', '/members'], ...(m?.state ? ([[m.state, withParams('/members', { state: code })]] as [string, string][]) : []), [id, null]]} />;
  if (memberQ.isLoading)
    return (
      <>
        {crumbs}
        <Loading msg="Loading member…" />
      </>
    );
  if (memberQ.error || !m)
    return (
      <>
        {crumbs}
        <ErrorBox error={memberQ.error || 'Member not found.'} />
      </>
    );

  const terms = m.terms || [];
  const last = [...terms].sort((a, b) => (a.startYear || 0) - (b.startYear || 0)).at(-1) || {};
  const senator = /senate/i.test(last.chamber || '');
  const chamberName = senator ? 'Senate' : 'House';
  const role = last.memberType || (senator ? 'Senator' : 'Representative');
  // Continuous service in the current chamber: walk back while the terms stay in it.
  const spans = termSpans(terms);
  const since = spans[0]?.chamber === chamberName ? spans[0].start : undefined;
  const party = m.partyHistory?.[m.partyHistory.length - 1]?.partyName || '';
  const name = m.directOrderName || `${m.firstName} ${m.lastName}`;
  const listData = tab === 'sponsored' ? sponsoredQ.data?.sponsoredLegislation : cosponsoredQ.data?.cosponsoredLegislation;
  // Amendments come back with no bill type; leave them out of the bill list.
  const bills = (listData || []).filter((b) => b.type && b.number);
  const total = listQ.data?.pagination?.count ?? 0;
  const tabHref = (t: Tab, o = 0, c = fp) => withParams(`/member/${id}`, { tab: t === 'sponsored' ? '' : t, offset: o || '', fp: c || '' });
  const sponsoredCount = m.sponsoredLegislation?.count ?? 0;
  const addr = m.addressInformation;
  const photo = m.depiction?.imageUrl;

  return (
    <>
      {crumbs}
      <Panel>
        <DetailHeader
          lead={
            photo ? (
              // Official portraits are 4:5; the initials fallback is the round Avatar.
              <img src={photo} alt="" className="h-37 w-30 shrink-0 rounded-control bg-surface-2 object-cover" />
            ) : (
              <Avatar name={name} size="lg" />
            )
          }
          eyebrow={[role, m.state, m.currentMember ? 'Current member' : 'Former member'].filter(Boolean).join(' · ')}
          title={name}
          sub={
            <span className="flex flex-wrap items-center gap-x-4 gap-y-2 text-control">
              {party && <Party party={party} />}
              {!senator && last.district != null && <span>{last.district ? `District ${last.district}` : 'At-large'}</span>}
              {since && (
                <span>
                  {m.currentMember ? 'In' : 'Served in'} the {chamberName} since <span className="num">{since}</span>
                </span>
              )}
              {m.officialWebsiteUrl && (
                <a href={m.officialWebsiteUrl} target="_blank" rel="noopener">
                  Official website ↗
                </a>
              )}
              {addr?.officeAddress && <span>{addr.officeAddress}</span>}
              {addr?.phoneNumber && <a href={`tel:${addr.phoneNumber.replace(/[^\d+]/g, '')}`}>{addr.phoneNumber}</a>}
            </span>
          }
          actions={<OpenOn url={`https://www.congress.gov/member/${id}`} />}
        />
      </Panel>
      <DetailLayout
        aside={
          <>
            {spans.length > 0 && (
              <AsideCard title="Terms">
                <ul className="m-0 -mx-5 -my-4 list-none p-0">
                  {spans.map((s, i) => (
                    <li key={i} className="flex flex-wrap gap-x-3 border-t border-surface-2 px-5 py-2.5 first:border-t-0">
                      <span className="font-semibold">
                        {s.chamber}
                        {s.chamber === 'House' && s.district != null && <span className="font-normal text-muted"> · {s.district ? `District ${s.district}` : 'At-large'}</span>}
                      </span>
                      <span className="num ml-auto text-muted">
                        {s.start}–{s.end ?? 'present'}
                      </span>
                      {s.first != null && (
                        <span className="num w-full text-small text-muted">
                          {s.first === s.last ? `${ordinal(s.first)} Congress` : `${ordinal(s.first)}–${ordinal(s.last!)} Congress`}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </AsideCard>
            )}
            <LinkedRecords
              groups={[
                { section: 'Delegation', items: code ? [{ label: `Members from ${m.state}`, href: withParams('/members', { state: code }) }] : [] },
                {
                  section: 'Leadership',
                  items: (m.leadership || []).map((l) => ({ label: `${l.type}${l.congress ? ` · ${ordinal(l.congress)} Congress` : ''}${l.current ? ' (current)' : ''}` })),
                },
                {
                  section: 'Party history',
                  items: (m.partyHistory || []).map((p) => ({ label: `${p.partyName}${p.startYear ? ` since ${p.startYear}` : ''}` })),
                },
              ]}
            />
            <SourceCard apiPath={`member/${id}`} />
          </>
        }
      >
        {sponsoredCount > 0 &&
          (demoKey ? (
            <Panel className="flex flex-col gap-3">
              <PanelHead title="Legislative fingerprint" />
              <KeyRequired what="The legislative fingerprint" />
            </Panel>
          ) : (
            <Fingerprint
              id={id}
              total={sponsoredCount}
              fp={fp}
              onCongress={(c) => {
                setFiltered(null);
                setFpPick(null);
                router.push(tabHref(tab, offset, c), { scroll: false });
              }}
              picked={fpPick}
              onPick={(key, list, note) => {
                setFpPick(key);
                setFiltered(key ? { bills: list, note, shown: FILTER_PAGE } : null);
                if (key) tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            />
          ))}
        <section className="rounded-card border border-line bg-surface shadow-card" ref={tabsRef} aria-label="Legislation">
          <Tabs
            selectedKey={filtered ? 'sponsored' : tab}
            onSelectionChange={(k) => {
              setFiltered(null);
              setFpPick(null);
              router.push(tabHref(k as Tab), { scroll: false });
            }}
          >
            <TabList aria-label="Legislation">
              {(['sponsored', 'cosponsored'] as Tab[]).map((t) => (
                <TabItem key={t} id={t} count={((t === 'sponsored' ? m.sponsoredLegislation?.count : m.cosponsoredLegislation?.count) ?? 0).toLocaleString()}>
                  {t === 'sponsored' ? 'Sponsored' : 'Cosponsored'}
                </TabItem>
              ))}
            </TabList>
            {(['sponsored', 'cosponsored'] as Tab[]).map((t) => (
              <TabPanel key={t} id={t}>
                {filtered ? (
                  <>
                    <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5 text-small">
                      <span>{filtered.note}</span>
                      <Button className="ml-auto" onPress={() => (setFiltered(null), setFpPick(null))}>
                        Show all
                      </Button>
                    </div>
                    <ul>
                      {filtered.bills.slice(0, filtered.shown).map((b) => (
                        <BillRow key={`${b.congress}-${b.type}-${b.number}`} b={{ ...b, type: b.type ?? undefined, latestAction: b.latestAction ?? undefined }} />
                      ))}
                    </ul>
                    {filtered.bills.length > filtered.shown && (
                      <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3 text-small text-muted">
                        <span className="num">
                          Showing {filtered.shown.toLocaleString()} of {filtered.bills.length.toLocaleString()}
                        </span>
                        <Button className="ml-auto" onPress={() => setFiltered({ ...filtered, shown: filtered.shown + FILTER_PAGE })}>
                          Show {Math.min(FILTER_PAGE, filtered.bills.length - filtered.shown).toLocaleString()} more
                        </Button>
                      </div>
                    )}
                  </>
                ) : listQ.isFetching && !listQ.data ? (
                  <Loading />
                ) : listQ.error ? (
                  <ErrorBox error={listQ.error} />
                ) : (
                  <>
                    {bills.length ? (
                      <ul>
                        {bills.map((b) => (
                          <BillRow key={`${b.congress}-${b.type}-${b.number}`} b={{ ...b, type: b.type ?? undefined, latestAction: b.latestAction ?? undefined }} />
                        ))}
                      </ul>
                    ) : (
                      <Empty>No legislation.</Empty>
                    )}
                    <Pagination
                      offset={offset}
                      size={PAGE_SIZE}
                      total={total}
                      hrefFor={(o) => tabHref(tab, o)}
                      labels={['Newer', 'Older']}
                      numbered={false}
                      className="border-t border-line"
                    />
                  </>
                )}
              </TabPanel>
            ))}
          </Tabs>
        </section>
      </DetailLayout>
    </>
  );
}

// Where a bill stands, grouped for the fingerprint's "how far they got" bars.
const REACH: [string, string, string][] = [
  ['Law', 'Became law', 'var(--success)'],
  ['To President', 'Sent to the President', 'var(--c-I)'],
  ['Passed', 'Passed a chamber', 'var(--accent)'],
  ['Committee', 'In committee', 'var(--c-other)'],
  ['Introduced', 'Introduced only', 'var(--c-other)'],
  ['Stopped', 'Vetoed or failed', 'var(--c-fail)'],
];
const reachOf = (b: SponsoredItem) => {
  const s = stageFromLatest(b.latestAction);
  return s === 'Passed House' || s === 'Passed Senate' ? 'Passed' : s === 'Vetoed' || s === 'Failed' ? 'Stopped' : s;
};
const areaOf = (b: SponsoredItem) => b.policyArea?.name || 'No policy area yet';

// A fingerprint tile's bill list shows this many at a time.
const FILTER_PAGE = 100;
// The career view loads the full sponsored list, up to this many 250-item pages.
const MAX_PAGES = 12;

// Sponsored bills by policy area (treemap), where they stand, and when they were introduced:
// across the whole career (fp = 0, the default) or for one Congress.
function Fingerprint({
  id,
  total,
  fp,
  onCongress,
  picked,
  onPick,
}: {
  id: string;
  total: number;
  fp: number;
  onCongress: (congress: number) => void;
  picked: string | null;
  onPick: (key: string | null, list: SponsoredItem[], note: string) => void;
}) {
  const dispatch = useAppDispatch();
  // total counts amendments too; it only sizes the load, since allPages stops at the last page.
  const maxPages = Math.min(MAX_PAGES, Math.ceil(total / 250) + 1);
  const q = useAsync(
    (signal) =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getMemberSponsoredLegislation.initiate({ bioguideId: id, offset, limit }, { subscribe: false })).unwrap(),
        (r) => r.sponsoredLegislation,
        { maxPages, signal },
      ).then((list) => ({ n: list.length, list: list.filter((b) => b.type && b.number) })),
    [id, maxPages],
  );
  const now = useNow();
  const all = useMemo(() => q.data?.list || [], [q.data]);
  const congresses = useMemo(() => [...new Set(all.map((b) => b.congress as number))].sort((a, b) => b - a), [all]);
  // Cut off only when the load hit the page cap short of the total: then the oldest
  // Congress we saw is incomplete, so leave it out.
  const loaded = q.data?.n ?? 0;
  const partial = loaded >= maxPages * 250 && loaded < total;
  const usable = partial && congresses.length > 1 ? congresses.slice(0, -1) : congresses;
  const congress = fp && usable.includes(fp) ? fp : null;

  if (q.loading)
    return (
      <Panel>
        <Loading msg={total > 500 ? `Loading ${total.toLocaleString()} sponsored items…` : 'Loading sponsored bills…'} />
      </Panel>
    );
  if (q.error)
    return (
      <Panel>
        <ErrorBox error={q.error} />
      </Panel>
    );
  if (!usable.length) return null;

  const bills = congress == null ? all.filter((b) => usable.includes(b.congress as number)) : all.filter((b) => b.congress === congress);
  const oldest = usable[usable.length - 1];
  const span = usable.length > 1 ? `${ordinal(oldest)}–${ordinal(usable[0])}` : ordinal(oldest);
  const counts = new Map<string, number>();
  for (const b of bills) counts.set(areaOf(b), (counts.get(areaOf(b)) || 0) + 1);
  const tiles = [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([name, n]) => ({
      key: name,
      name,
      n,
      tip: (
        <>
          <b>{name}</b>
          <div>
            {n} bill{n === 1 ? '' : 's'} · {Math.round((n / bills.length) * 100)}% of {congress == null ? 'all they sponsored' : 'this Congress’s'}
          </div>
          <div className="muted">Click to list them</div>
        </>
      ),
    }));
  const reach = REACH.map(([k, lbl, color]) => ({ key: k, label: lbl, color, n: bills.filter((b) => reachOf(b) === k).length })).filter(
    (r) => r.n || ['Law', 'Passed'].includes(r.key),
  );
  const nBills = `${bills.length.toLocaleString()} bills and resolutions`;

  let blurb: string;
  let timeChart: ReactNode;
  if (congress == null) {
    const laws = reach.find((r) => r.key === 'Law')?.n ?? 0;
    const per = new Map<number, number>();
    for (const b of bills) per.set(b.congress as number, (per.get(b.congress as number) || 0) + 1);
    // Every Congress in the span, so gaps in service show as empty slots.
    const rows = Array.from({ length: usable[0] - oldest + 1 }, (_, i) => ({ congress: oldest + i, n: per.get(oldest + i) || 0 }));
    blurb =
      (partial
        ? `Partial: the most recent ${nBills} (${loaded.toLocaleString()} of ${total.toLocaleString()} sponsored items loaded, amendments included)`
        : `${nBills} sponsored`) +
      ` across ${usable.length} ${usable.length === 1 ? 'Congress' : 'congresses'}, by policy area.` +
      (laws ? ` ${laws.toLocaleString()} became law (${Math.max(1, Math.round((laws / bills.length) * 100))}%).` : '') +
      ' Click a tile to list its bills below.';
    timeChart = (
      <>
        <h3 className="font-sans text-control font-semibold">Introduced per Congress</h3>
        <CongressBars rows={rows} onPick={usable.length > 1 ? onCongress : undefined} />
      </>
    );
  } else {
    const first = congressFirstYear(congress);
    const months = Array.from({ length: 24 }, (_, i) => ({ t: Date.UTC(first + Math.floor(i / 12), i % 12, 1), n: 0 }));
    for (const b of bills) {
      const d = String(b.introducedDate || '');
      const i = (Number(d.slice(0, 4)) - first) * 12 + Number(d.slice(5, 7)) - 1;
      if (months[i]) months[i].n++;
    }
    const lastMonth = months.findLastIndex((m) => m.t <= now);
    blurb = `${nBills} sponsored, by policy area. Click a tile to list its bills below.`;
    timeChart = (
      <>
        <h3 className="font-sans text-control font-semibold">Introduced per month</h3>
        <MonthBars months={months.slice(0, lastMonth + 1)} />
      </>
    );
  }

  return (
    <Panel className="flex flex-col gap-3">
      <PanelHead
        title="Legislative fingerprint"
        blurb={blurb}
        aside={
          usable.length > 1 ? (
            <Select
              aria-label="Congress"
              options={[{ id: 'all', label: `All congresses (${span})` }, ...usable.map((c) => ({ id: String(c), label: `${ordinal(c)} Congress` }))]}
              value={congress == null ? 'all' : String(congress)}
              onChange={(c) => onCongress(c === 'all' ? 0 : Number(c))}
            />
          ) : (
            <span className="text-small text-muted">{ordinal(oldest)} Congress</span>
          )
        }
      />
      <Treemap
        tiles={tiles}
        selected={picked}
        onPick={(k) => {
          if (picked === k) return onPick(null, [], '');
          onPick(
            k,
            bills.filter((b) => areaOf(b) === k),
            `${(counts.get(k) ?? 0).toLocaleString()} sponsored ${congress == null ? `across all congresses (${span})` : `in the ${ordinal(congress)} Congress`} · ${k}`,
          );
        }}
      />
      <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-6">
        <div className="flex min-w-0 flex-col gap-2">
          <h3 className="font-sans text-control font-semibold">Where they stand</h3>
          <BarRows rows={reach} max={bills.length} />
        </div>
        <div className="flex min-w-0 flex-col gap-2">{timeChart}</div>
      </div>
    </Panel>
  );
}
