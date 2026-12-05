'use client';

import Link from 'next/link';
import { Fragment, useRef } from 'react';
import type { SponsoredItem } from '@congress/api/types';
import { ordinal, type PartyKey } from '@congress/core/format';
import { FILTER_PAGE, useMember, useMemberFingerprint, type MemberParams, type MemberTab } from '@congress/core/views/member';
import { FingerprintCharts } from '../fingerprint/shared';
import { BillRow } from '../bills';
import { Avatar, Button, Select, Tab as TabItem, TabList, TabPanel, Tabs } from '@congress/ui';
import { AsideCard, Breadcrumbs, DetailHeader, DetailLayout, KeyRequired, LinkedRecords, OpenOn, Panel, PanelHead, SourceCard } from '../page';
import { Empty, ErrorBox, Loading, Pagination, Party } from '../ui';

// A member's page. The member, their lists and the fingerprint's data come from useMember /
// useMemberFingerprint (@congress/core/views/member); this draws them.

export function MemberView(props: MemberParams) {
  const v = useMember(props);
  const { id, tab, offset, fp, demoKey, listQ, filtered } = v;
  const tabsRef = useRef<HTMLElement>(null);

  const crumbs = <Breadcrumbs items={v.crumbs} />;
  if (v.status === 'loading')
    return (
      <>
        {crumbs}
        <Loading msg="Loading member…" />
      </>
    );
  if (!v.member)
    return (
      <>
        {crumbs}
        <ErrorBox error={v.error} />
      </>
    );

  const { m, name, last, senator, chamberName, since, party, spans, addr, photo, bills, total, sponsoredCount } = v.member;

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
          eyebrow={v.member.eyebrow}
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
            <LinkedRecords groups={v.member.linked} />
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
              state={v.member.stateCode}
              party={v.member.partyKey}
              fp={fp}
              onCongress={v.setFingerprintCongress}
              picked={v.fpPick}
              onPick={(key, list, note) => {
                v.pick(key, list, note);
                if (key) tabsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            />
          ))}
        <section className="rounded-card border border-line bg-surface shadow-card" ref={tabsRef} aria-label="Legislation">
          <Tabs selectedKey={filtered ? 'sponsored' : tab} onSelectionChange={(k) => v.setTab(k as MemberTab)}>
            <TabList aria-label="Legislation">
              {(['sponsored', 'cosponsored'] as MemberTab[]).map((t) => (
                <TabItem key={t} id={t} count={v.member!.tabCounts[t].toLocaleString()}>
                  {t === 'sponsored' ? 'Sponsored' : 'Cosponsored'}
                </TabItem>
              ))}
            </TabList>
            {(['sponsored', 'cosponsored'] as MemberTab[]).map((t) => (
              <TabPanel key={t} id={t}>
                {filtered ? (
                  <>
                    <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5 text-small">
                      <span>{filtered.note}</span>
                      <Button className="ml-auto" onPress={v.clearPick}>
                        Show all
                      </Button>
                    </div>
                    <ul>
                      {filtered.bills.slice(0, filtered.shown).map((b) => (
                        <BillRow
                          key={`${b.congress}-${b.type}-${b.number}`}
                          b={{
                            ...b,
                            /* v8 ignore next -- lists keep only items with a type, so the nullish type never occurs */
                            type: b.type ?? undefined,
                            latestAction: b.latestAction ?? undefined,
                          }}
                        />
                      ))}
                    </ul>
                    {filtered.bills.length > filtered.shown && (
                      <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3 text-small text-muted">
                        <span className="num">
                          Showing {filtered.shown.toLocaleString()} of {filtered.bills.length.toLocaleString()}
                        </span>
                        <Button className="ml-auto" onPress={v.showMore}>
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
                          <BillRow
                            key={`${b.congress}-${b.type}-${b.number}`}
                            b={{
                              ...b,
                              /* v8 ignore next -- lists keep only items with a type, so the nullish type never occurs */
                              type: b.type ?? undefined,
                              latestAction: b.latestAction ?? undefined,
                            }}
                          />
                        ))}
                      </ul>
                    ) : (
                      <Empty>No legislation.</Empty>
                    )}
                    <Pagination
                      offset={offset}
                      size={v.pageSize}
                      total={total}
                      hrefFor={(o) => v.tabHref(tab, o)}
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

// Sponsored bills by policy area (treemap), where they stand, and when they were introduced
// (components/fingerprint): across the whole career (fp = 0, the default) or for one Congress.
function Fingerprint({
  id,
  total,
  state,
  party,
  fp,
  onCongress,
  picked,
  onPick,
}: {
  id: string;
  total: number;
  /** The member's state code and party, for the "Compare with" links. */
  state: string;
  party: PartyKey | null;
  fp: number;
  onCongress: (congress: number) => void;
  picked: string | null;
  onPick: (key: string | null, list: SponsoredItem[], note: string) => void;
}) {
  const f = useMemberFingerprint({ id, total, state, party, fp });
  const { q, usable, congress } = f;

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

  // The group fingerprints this member belongs to, in the same Congress.
  const compare = f.compare && (
    <p className="m-0 text-small text-muted">
      {f.compare.lead}{' '}
      {f.compare.links.map((l, i) => (
        <Fragment key={l.href}>
          {i > 0 && ' / '}
          <Link href={l.href}>{l.label}</Link>
        </Fragment>
      ))}
    </p>
  );

  return (
    <Panel className="flex flex-col gap-3">
      <PanelHead
        title="Legislative fingerprint"
        blurb={f.blurb}
        aside={
          usable.length > 1 ? (
            <Select aria-label="Congress" options={f.congressOptions} value={congress == null ? 'all' : String(congress)} onChange={(c) => onCongress(c === 'all' ? 0 : Number(c))} />
          ) : (
            <span className="text-small text-muted">{ordinal(f.oldest)} Congress</span>
          )
        }
      />
      <FingerprintCharts
        items={f.items}
        congress={congress}
        now={f.now}
        picked={picked}
        extra={compare}
        scopeNote={congress == null ? 'all they sponsored' : undefined}
        onCongress={usable.length > 1 ? onCongress : undefined}
        onPick={(k) => {
          if (picked === k) return onPick(null, [], '');
          const { list, note } = f.areaList(k);
          onPick(k, list, note);
        }}
      />
    </Panel>
  );
}
