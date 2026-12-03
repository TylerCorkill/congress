'use client';

import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { congressApi, useGetMemberByBioguideIdQuery, useGetMemberCosponsoredLegislationQuery, useGetMemberSponsoredLegislationQuery } from '@congress/api/generated';
import { useAppDispatch, useDemoKey } from '@/store/hooks';
import { allPages, useAsync, useNow } from '@/lib/fetching';
import { FIRST_CONGRESS } from '@/lib/fingerprint';
import { ordinal, PAGE_SIZE, PARTY_NAME, partyKey, stateCode, STATES, type PartyKey } from '@/lib/format';
import { withParams } from '@/lib/routes';
import type { MemberDetail, SponsoredItem } from '@congress/api/types';
import { areaOf, FingerprintCharts, itemOf } from '../fingerprint/shared';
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
  const tabHref = (t: Tab, o = 0) => withParams(`/member/${id}`, { tab: t === 'sponsored' ? '' : t, offset: o || '' });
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
              state={code}
              party={party ? partyKey(party) : null}
              picked={fpPick}
              onPick={(key, list, note) => {
                setFpPick(key);
                setFiltered(key ? { bills: list, note } : null);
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

// Sponsored bills by policy area (treemap), where they stand, and how many were
// introduced each month, for one Congress at a time (components/fingerprint). Loads up
// to 1,000 bills.
function Fingerprint({
  id,
  total,
  state,
  party,
  picked,
  onPick,
}: {
  id: string;
  total: number;
  /** The member's state code and party, for the "Compare with" links. */
  state: string;
  party: PartyKey | null;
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
      ).then((list) => ({ n: list.length, list: list.filter((b) => b.type && b.number) })),
    [id],
  );
  const [chosen, setChosen] = useState<number | null>(null);
  const now = useNow();
  const all = useMemo(() => q.data?.list || [], [q.data]);
  const congresses = useMemo(() => [...new Set(all.map((b) => b.congress as number))].sort((a, b) => b - a), [all]);
  // If the list was cut off, the oldest Congress we saw is incomplete: leave it out. (total
  // counts amendments too, so compare it with the unfiltered length.)
  const usable = (q.data?.n ?? 0) < total && congresses.length > 1 ? congresses.slice(0, -1) : congresses;
  const congress = chosen != null && usable.includes(chosen) ? chosen : usable[0];

  if (q.loading)
    return (
      <Panel>
        <Loading msg="Loading sponsored bills…" />
      </Panel>
    );
  if (q.error)
    return (
      <Panel>
        <ErrorBox error={q.error} />
      </Panel>
    );
  if (!all.length || congress == null) return null;

  const bills = all.filter((b) => b.congress === congress);
  const fpLink = (o: Record<string, unknown>) => withParams(`/fingerprint/${congress}`, o);
  const stateLabel = STATES[state] || state;
  // The group fingerprints this member belongs to, in the same Congress.
  const compare =
    congress >= FIRST_CONGRESS && state ? (
      <p className="m-0 text-small text-muted">
        Compare with <Link href={fpLink({ state })}>{stateLabel}</Link>
        {party && (
          <>
            {' / '}
            <Link href={fpLink({ state, party })}>
              {stateLabel} {PARTY_NAME[party]}
            </Link>
            {' / '}
            <Link href={fpLink({ party })}>all {PARTY_NAME[party]}</Link>
          </>
        )}
        {' / '}
        <Link href={fpLink({})}>the whole {ordinal(congress)} Congress</Link>
      </p>
    ) : null;

  return (
    <Panel className="flex flex-col gap-3">
      <PanelHead
        title="Legislative fingerprint"
        blurb={`${bills.length.toLocaleString()} bills and resolutions sponsored, by policy area. Click a tile to list its bills below.`}
        aside={
          usable.length > 1 ? (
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
          )
        }
      />
      <FingerprintCharts
        items={bills.map(itemOf)}
        congress={congress}
        now={now}
        picked={picked}
        extra={compare}
        onPick={(k) => {
          if (picked === k) return onPick(null, [], '');
          const list = bills.filter((b) => areaOf(b) === k);
          onPick(k, list, `${list.length} sponsored in the ${ordinal(congress)} Congress · ${k}`);
        }}
      />
    </Panel>
  );
}
