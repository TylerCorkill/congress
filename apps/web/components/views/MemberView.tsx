'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  congressApi,
  useGetMemberByBioguideIdQuery,
  useGetMemberCosponsoredLegislationQuery,
  useGetMemberSponsoredLegislationQuery,
} from '@congress/api/generated';
import { useAppDispatch, useDemoKey } from '@/store/hooks';
import { allPages, useAsync, useNow } from '@/lib/fetching';
import { congressFirstYear, ordinal, PAGE_SIZE, stateCode } from '@/lib/format';
import { withParams } from '@/lib/routes';
import { stageFromLatest } from '@/lib/status';
import type { SponsoredItem } from '@congress/api/types';
import { BarRows, MonthBars, Treemap } from '../charts/viz';
import { BillRow } from '../bills';
import { Button, Select, Tab as TabItem, TabList, TabPanel, Tabs } from '@congress/ui';
import { Avatar, Crumbs, Empty, ErrorBox, Facts, Loading, Pagination, Party, Pill, Spacer, Stack } from '../ui';

type Tab = 'sponsored' | 'cosponsored';

export function MemberView({ id, tab, offset }: { id: string; tab: Tab; offset: number }) {
  const demoKey = useDemoKey();
  const router = useRouter();
  const memberQ = useGetMemberByBioguideIdQuery({ bioguideId: id });
  const page = { bioguideId: id, limit: PAGE_SIZE, offset };
  const sponsoredQ = useGetMemberSponsoredLegislationQuery(page, { skip: tab !== 'sponsored' });
  const cosponsoredQ = useGetMemberCosponsoredLegislationQuery(page, { skip: tab !== 'cosponsored' });
  const listQ = tab === 'sponsored' ? sponsoredQ : cosponsoredQ;
  // A fingerprint tile swaps the list for that policy area's bills.
  const [filtered, setFiltered] = useState<{ bills: SponsoredItem[]; note: string } | null>(null);
  const [fpPick, setFpPick] = useState<string | null>(null);
  const tabsRef = useRef<HTMLElement>(null);

  const m = memberQ.data?.member;
  if (memberQ.isLoading) return <Loading msg="Loading member…" />;
  if (memberQ.error || !m) return <ErrorBox error={memberQ.error || 'Member not found.'} />;

  const terms = m.terms || [];
  const last = terms[terms.length - 1] || {};
  const party = m.partyHistory?.[m.partyHistory.length - 1]?.partyName || '';
  const name = m.directOrderName || `${m.firstName} ${m.lastName}`;
  const listData = tab === 'sponsored' ? sponsoredQ.data?.sponsoredLegislation : cosponsoredQ.data?.cosponsoredLegislation;
  // Amendments come back with no bill type; leave them out of the bill list.
  const bills = (listData || []).filter((b) => b.type && b.number);
  const total = listQ.data?.pagination?.count ?? 0;
  const tabHref = (t: Tab, o = 0) => withParams(`/member/${id}`, { tab: t === 'sponsored' ? '' : t, offset: o || '' });
  const sponsoredCount = m.sponsoredLegislation?.count ?? 0;

  return (
    <>
      <Crumbs items={[[m.state || 'Members', withParams('/members', { state: stateCode(m.state) })], [name, null]]} />
      <Stack>
        <section className="card flex flex-wrap items-center gap-5 px-[18px] py-4">
          <Avatar url={m.depiction?.imageUrl} name={name} size="lg" />
          <div className="min-w-[220px] flex-1">
            <h1>{name}</h1>
            <Facts className="!mt-1.5">
              <span>
                <Party party={party} />
              </span>
              <span>
                <b className="text-ink">{last.chamber || ''}</b>
                {last.chamber?.includes('House') && m.district ? ` · ${m.state} District ${m.district}` : ` · ${m.state || ''}`}
              </span>
              <span>
                Serving since <b className="text-ink">{terms[0]?.startYear || ''}</b>
              </span>
              {!m.currentMember && <Pill>Former member</Pill>}
            </Facts>
            <Facts>
              {m.officialWebsiteUrl && (
                <a href={m.officialWebsiteUrl} target="_blank" rel="noopener">
                  Official website ↗
                </a>
              )}
              {m.addressInformation?.phoneNumber && <span>☎ {m.addressInformation.phoneNumber}</span>}
              <a href={`https://www.congress.gov/member/${id}`} target="_blank" rel="noopener">
                congress.gov ↗
              </a>
            </Facts>
          </div>
        </section>
        {sponsoredCount > 0 && !demoKey && (
          <Fingerprint
            id={id}
            total={sponsoredCount}
            picked={fpPick}
            onPick={(key, list, note) => {
              setFpPick(key);
              setFiltered(key ? { bills: list, note } : null);
              if (key) tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        )}
        <section className="card" ref={tabsRef}>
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
                    <div className="flex flex-wrap items-center gap-3 border-b border-line px-[18px] py-4 text-small">
                      <span>{filtered.note}</span>
                      <Spacer />
                      <Button onPress={() => (setFiltered(null), setFpPick(null))}>Show all</Button>
                    </div>
                    <ul>
                      {filtered.bills.map((b) => (
                        <BillRow key={`${b.congress}-${b.type}-${b.number}`} b={{ ...b, type: b.type ?? undefined, latestAction: b.latestAction ?? undefined }} />
                      ))}
                    </ul>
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
                    <Pagination offset={offset} size={PAGE_SIZE} total={total} hrefFor={(o) => tabHref(tab, o)} labels={['← Newer', 'Older →']} />
                  </>
                )}
              </TabPanel>
            ))}
          </Tabs>
        </section>
      </Stack>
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

// Sponsored bills by policy area (treemap), where they stand, and how many were
// introduced each month, for one Congress at a time. Loads up to 1,000 bills.
function Fingerprint({
  id,
  total,
  picked,
  onPick,
}: {
  id: string;
  total: number;
  picked: string | null;
  onPick: (key: string | null, list: SponsoredItem[], note: string) => void;
}) {
  const dispatch = useAppDispatch();
  const q = useAsync(
    () =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getMemberSponsoredLegislation.initiate({ bioguideId: id, offset, limit }, { subscribe: false })).unwrap(),
        (r) => r.sponsoredLegislation,
        { maxPages: 4 },
      ).then((list) => list.filter((b) => b.type && b.number)),
    [id],
  );
  const [chosen, setChosen] = useState<number | null>(null);
  const now = useNow();
  const all = useMemo(() => q.data || [], [q.data]);
  const congresses = useMemo(() => [...new Set(all.map((b) => b.congress as number))].sort((a, b) => b - a), [all]);
  // If the list was cut off, the oldest Congress we saw is incomplete: leave it out.
  const usable = all.length < total && congresses.length > 1 ? congresses.slice(0, -1) : congresses;
  const congress = chosen != null && usable.includes(chosen) ? chosen : usable[0];

  if (q.loading)
    return (
      <section className="card px-[18px] py-4">
        <Loading msg="Loading sponsored bills…" />
      </section>
    );
  if (q.error)
    return (
      <section className="card px-[18px] py-4">
        <ErrorBox error={q.error} />
      </section>
    );
  if (!all.length || congress == null) return null;

  const bills = all.filter((b) => b.congress === congress);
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
            {n} bill{n === 1 ? '' : 's'} · {Math.round((n / bills.length) * 100)}% of this Congress’s
          </div>
          <div className="muted">Click to list them</div>
        </>
      ),
    }));
  const reach = REACH.map(([k, lbl, color]) => ({ key: k, label: lbl, color, n: bills.filter((b) => reachOf(b) === k).length })).filter((r) => r.n || ['Law', 'Passed'].includes(r.key));
  const first = congressFirstYear(congress);
  const months = Array.from({ length: 24 }, (_, i) => ({ t: Date.UTC(first + Math.floor(i / 12), i % 12, 1), n: 0 }));
  for (const b of bills) {
    const d = String(b.introducedDate || '');
    const i = (Number(d.slice(0, 4)) - first) * 12 + Number(d.slice(5, 7)) - 1;
    if (months[i]) months[i].n++;
  }
  const lastMonth = months.findLastIndex((m) => m.t <= now);

  return (
    <section className="card px-[18px] py-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-sans text-heading">Legislative fingerprint</h2>
        <Spacer />
        {usable.length > 1 ? (
          <Select
            aria-label="Congress"
            options={usable.map((c) => ({ id: String(c), label: `${ordinal(c)} Congress` }))}
            value={String(congress)}
            onChange={(c) => {
              setChosen(Number(c));
              onPick(null, [], '');
            }}
          />
        ) : (
          <span className="text-small text-muted">{ordinal(congress)} Congress</span>
        )}
      </div>
      <p className="mt-1 mb-3 text-small text-muted">
        {bills.length.toLocaleString()} bills and resolutions sponsored, by policy area. Click an area to list its bills below.
      </p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Treemap
          tiles={tiles}
          selected={picked}
          onPick={(k) => {
            if (picked === k) return onPick(null, [], '');
            onPick(k, bills.filter((b) => areaOf(b) === k), `${counts.get(k)} sponsored in the ${ordinal(congress)} Congress · ${k}`);
          }}
        />
        <div>
          <h3 className="text-body">Where they stand</h3>
          <BarRows rows={reach} max={bills.length} />
          <h3 className="mt-4 text-body">Introduced per month</h3>
          <MonthBars months={months.slice(0, lastMonth + 1)} />
        </div>
      </div>
    </section>
  );
}
