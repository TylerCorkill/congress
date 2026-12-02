'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { useAppDispatch } from '@/store/hooks';
import type { AppDispatch } from '@/store/store';
import { allPages, useAsync } from '@/lib/fetching';
import { amdtLabel, clip, dateTime, day, join, lc, legLabel, longDay, ordinal, PAGE_SIZE, safeUrl, uniqBy } from '@/lib/format';
import { amendmentHref, apiHref, legHref, memberHref, withParams } from '@/lib/routes';
import { senateVoteRefs } from '@/lib/senateRefs';
import {
  ActionsList,
  AsyncSection,
  Crumbs,
  DetailHead,
  Empty,
  ErrorBox,
  ExtLink,
  ExtLinks,
  Fact,
  Grid,
  Latest,
  LinkCard,
  Loading,
  Pagination,
  Pill,
  SafeHtml,
  Section,
  Stack,
  Tracker,
} from '../ui';
import { VoteBreakdown, VoteList, useRollCall, type VoteRef } from '../votes';
import { COLLECTIONS, houseCommRows, nominationRows, reportRows, senateCommRows } from './collections';
import { SearchField, Tab, TabList, TabPanel, Tabs } from '@congress/ui';
import { amendmentOutcome, CommitteeCards, ItemList, LegCards, MeetingStatusPill, MemberCards, nominationStatus, useRowDetails, voteResultCls, type RowConfig } from './common';

// Detail pages for every Browse record type. Routes mirror the congress.gov API
// path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

const sub0 = { subscribe: false } as const;
type Unwrappable<R> = { unwrap: () => Promise<R> };
const run = <R,>(dispatch: AppDispatch, action: unknown) => (dispatch(action as never) as unknown as Unwrappable<R>).unwrap();
type Chamber = 'house' | 'senate' | 'joint';

function BrowseCrumbs({ col, congress, tail }: { col: keyof typeof COLLECTIONS; congress?: number | null; tail?: string }) {
  return (
    <Crumbs
      items={[
        ['Browse', '/browse'],
        [COLLECTIONS[col].title, withParams(`/browse/${col}`, { congress: congress || '' })],
        ...(tail ? ([[tail, null]] as [string, null][]) : []),
      ]}
    />
  );
}

// Loading / error wrapper for the main record of a detail page.
function Main<T>({ q, msg, notFound, children }: { q: { data?: T; error?: unknown; isLoading: boolean }; msg: string; notFound: string; children: (d: T) => ReactNode }) {
  if (q.isLoading) return <Loading msg={msg} />;
  if (q.error) return <ErrorBox error={q.error} />;
  if (!q.data) return <ErrorBox error={notFound} />;
  return <>{children(q.data)}</>;
}

// Fetch every page of a sub-list through a generated endpoint.
function useAll<R extends { pagination?: { count?: number; next?: string } }, T>(
  fetchPage: (dispatch: AppDispatch, offset: number, limit: number) => Promise<R>,
  pick: (r: R) => T[] | undefined,
  deps: unknown[],
  enabled = true,
  maxPages = 8,
) {
  const dispatch = useAppDispatch();
  return useAsync((signal) => allPages((o, l) => fetchPage(dispatch, o, l), pick, { maxPages, signal }), deps, enabled);
}

const SectionsTable = ({ rows }: { rows: { name?: string; startPage?: string | number; endPage?: string | number; text?: { type?: string; url?: string }[] | null }[] }) => (
  <table className="tally plain mt-3">
    <thead>
      <tr>
        <th>Section</th>
        <th>Pages</th>
        <th>Text</th>
      </tr>
    </thead>
    <tbody>
      {rows.map((s, i) => (
        <tr key={i}>
          <td>{s.name}</td>
          <td>
            {s.startPage}–{s.endPage}
          </td>
          <td>
            {(s.text || [])
              .filter((x) => safeUrl(x.url))
              .map((x) => (
                <a key={x.url} className="ml-2" href={x.url} target="_blank" rel="noopener">
                  {x.type} ↗
                </a>
              ))}
          </td>
        </tr>
      ))}
    </tbody>
  </table>
);

// ---------- amendment ----------

export function AmendmentView({ congress, type, number }: { congress: number; type: string; number: string }) {
  const arg = { congress, amendmentType: lc(type), amendmentNumber: number };
  const q = G.useGetAmendmentQuery(arg);
  const a = q.data?.amendment;
  const actions = useAll(
    (d, offset, limit) => run<G.GetAmendmentActionsApiResponse>(d, api.endpoints.getAmendmentActions.initiate({ ...arg, offset, limit }, sub0)),
    (r) => r.actions,
    [congress, type, number],
    !!a?.actions?.count,
  );
  const cosponsors = useAll(
    (d, offset, limit) => run<G.GetAmendmentCosponsorsApiResponse>(d, api.endpoints.getAmendmentCosponsors.initiate({ ...arg, offset, limit }, sub0)),
    (r) => r.cosponsors,
    [congress, type, number],
    !!a?.cosponsors?.count,
  );
  const amendments = useAll(
    (d, offset, limit) => run<G.GetAmendmentAmendmentsApiResponse>(d, api.endpoints.getAmendmentAmendments.initiate({ ...arg, offset, limit }, sub0)),
    (r) => r.amendments,
    [congress, type, number],
    !!a?.amendmentsToAmendment?.count,
  );
  const text = G.useGeAmendmentTextsQuery(arg, { skip: !a?.textVersions?.count });
  const refs = useMemo(() => {
    const out: VoteRef[] = [];
    for (const x of actions.data || [])
      for (const v of x.recordedVotes || [])
        if (v.rollNumber && v.sessionNumber)
          out.push({ chamber: v.chamber === 'Senate' ? 'Senate' : 'House', congress: v.congress ?? congress, session: v.sessionNumber, roll: v.rollNumber, label: x.text, date: x.actionDate });
    return uniqBy(out, (r) => `${r.chamber}-${r.session}-${r.roll}`);
  }, [actions.data, congress]);

  const name = amdtLabel(type, number);
  return (
    <Main q={{ ...q, data: a }} msg={`Loading ${name}…`} notFound="Amendment not found.">
      {(a) => {
        const target = (a.amendedBill || a.amendedAmendment || a.amendedTreaty) as { url?: string; congress?: number; type?: string; number?: unknown; treatyNumber?: unknown; title?: string } | undefined;
        const targetHref = target && (apiHref(target.url) || legHref(target.congress, target.type, target.number));
        const targetLabel = target && (a.amendedTreaty ? `Treaty Doc. ${target.congress}-${target.treatyNumber || target.number}` : legLabel(target.type, target.number));
        const sponsor = a.sponsors?.[0];
        const outcome = amendmentOutcome(a.latestAction?.text);
        const chamberPath = lc(type) === 'hamdt' ? 'house-amendment' : lc(type) === 'samdt' ? 'senate-amendment' : null;
        return (
          <>
            <BrowseCrumbs col="amendments" congress={congress} tail={name} />
            <Stack>
              <DetailHead
                kicker={`${name} · ${ordinal(congress)} Congress`}
                title={a.purpose || a.description || (target ? `Amendment to ${targetLabel}` : name)}
                facts={
                  <>
                    {outcome && (
                      <span>
                        Status <Pill tone={outcome[1]}>{outcome[0]}</Pill>
                      </span>
                    )}
                    {sponsor && (
                      <Fact name="Sponsor">
                        <Link href={memberHref(sponsor.bioguideId)}>{sponsor.fullName}</Link>
                      </Fact>
                    )}
                    {target && (
                      <Fact name="Amends">
                        {targetHref ? <Link href={targetHref}>{targetLabel}</Link> : targetLabel}
                        {target.title ? ' · ' + clip(target.title, 90) : ''}
                      </Fact>
                    )}
                    <Fact name="Submitted">{day(a.submittedDate)}</Fact>
                    <Fact name="Proposed">{day(a.proposedDate)}</Fact>
                    <Fact name="Chamber">{a.chamber}</Fact>
                  </>
                }
                links={chamberPath && <ExtLink url={`https://www.congress.gov/amendment/${ordinal(congress)}-congress/${chamberPath}/${number}`} />}
              />
              {a.purpose && a.description && a.purpose !== a.description && (
                <Section title="Description">
                  <p className="summary">{a.description}</p>
                </Section>
              )}
              {a.latestAction && (
                <Section title="Latest action">
                  <Latest bare date={a.latestAction.actionDate} text={a.latestAction.text} />
                </Section>
              )}
              {actions.loading ? (
                <Section title="Roll-call votes">
                  <Loading />
                </Section>
              ) : (
                refs.length > 0 && (
                  <Section title="Roll-call votes">
                    <VoteList refs={refs} />
                  </Section>
                )
              )}
              {!!a.cosponsors?.count && (
                <AsyncSection title="Cosponsors" state={cosponsors} aside={<span className="text-small text-muted">{a.cosponsors.count}</span>}>
                  {(list) => <MemberCards list={list} />}
                </AsyncSection>
              )}
              {!!a.amendmentsToAmendment?.count && (
                <AsyncSection title="Amendments to this amendment" state={amendments}>
                  {(list) => (
                    <Grid>
                      {list.map((x) => (
                        <LinkCard
                          key={`${x.type}-${x.number}`}
                          href={amendmentHref(x.congress, x.type, x.number)}
                          name={amdtLabel(x.type, x.number)}
                          sub={[x.description || x.purpose, x.latestAction?.text && `${day(x.latestAction.actionDate)} · ${x.latestAction.text}`]}
                        />
                      ))}
                    </Grid>
                  )}
                </AsyncSection>
              )}
              {!!a.textVersions?.count && (
                <AsyncSection title="Text" state={{ data: text.data?.textVersions, error: text.error, loading: text.isLoading }}>
                  {(list) =>
                    list.map((v, i) => (
                      <div key={i} className="mb-2 flex flex-wrap items-center gap-3 text-small">
                        <b>{v.type || 'Text'}</b>
                        <span className="text-muted">{day(v.date)}</span>
                        <ExtLinks list={v.formats || []} />
                      </div>
                    ))
                  }
                </AsyncSection>
              )}
              {!!a.actions?.count && (
                <AsyncSection title="Actions" state={actions}>
                  {(list) => <ActionsList actions={list} />}
                </AsyncSection>
              )}
            </Stack>
          </>
        );
      }}
    </Main>
  );
}

// ---------- nomination ----------

const NOMINATION_STAGES: [string, (t: string) => boolean][] = [
  ['Received', () => true],
  ['In committee', (t) => /referred/i.test(t)],
  ['Hearing', (t) => /hearings? held/i.test(t)],
  ['Reported', (t) => /reported|placed on .*calendar|discharged/i.test(t)],
  ['Confirmed', (t) => /confirmed/i.test(t)],
];

export function NominationView({ congress, id }: { congress: number; id: string }) {
  const arg = { congress, nominationNumber: id };
  const q = G.useGetNominationByCongressAndNumberQuery(arg);
  const n = q.data?.nomination;
  const actions = useAll(
    (d, offset, limit) => run<G.GetNominationActionsApiResponse>(d, api.endpoints.getNominationActions.initiate({ ...arg, offset, limit }, sub0)),
    (r) => r.actions,
    [congress, id],
    !!n?.actions?.count,
  );
  const committees = G.useGetNominationCommitteesQuery(arg, { skip: !n?.committees?.count });
  const hearings = G.useGetNominationHearingsQuery(arg, { skip: !n });
  const dispatch = useAppDispatch();
  const positions = useAsync(
    () =>
      Promise.all(
        (n?.nominees || []).map((p) =>
          allPages(
            (offset, limit) => run<G.GetNomineesForNominationPositionApiResponse>(dispatch, api.endpoints.getNomineesForNominationPosition.initiate({ ...arg, ordinal: Number(p.ordinal), offset, limit }, sub0)),
            (r) => r.nominees,
            { maxPages: 4 },
          ).then(
            (list) => ({ ...p, list }),
            () => ({ ...p, list: [] }),
          ),
        ),
      ),
    [congress, id, n?.nominees?.length],
    !!n?.nominees?.length,
  );
  const refs = useMemo(() => senateVoteRefs(actions.data || [], congress), [actions.data, congress]);

  return (
    <Main q={{ ...q, data: n }} msg={`Loading PN${id}…`} notFound="Nomination not found.">
      {(n) => {
        const [status, cls] = nominationStatus(n);
        const texts = (actions.data || []).map((a) => a.text || '').concat(n.latestAction?.text || []);
        const reached = NOMINATION_STAGES.map(([, test]) => texts.some(test));
        const last = reached.lastIndexOf(true);
        const halted = /withdraw|returned to the president|rejected|failed/i.test(n.latestAction?.text || '') ? status : null;
        return (
          <>
            <BrowseCrumbs col="nominations" congress={congress} tail={n.citation} />
            <Stack>
              <DetailHead
                kicker={`${n.citation} · ${ordinal(congress)} Congress`}
                title={n.description || n.citation}
                facts={
                  <>
                    <span>
                      Status <Pill tone={cls}>{status}</Pill>
                    </span>
                    <Fact name="Organization">{n.nominees?.[0]?.organization}</Fact>
                    <Fact name="Received">{day(n.receivedDate)}</Fact>
                    <Fact name="Type">{n.nominationType?.isMilitary ? 'Military' : 'Civilian'}</Fact>
                    {n.isPrivileged && (
                      <span>
                        <Pill>Privileged</Pill>
                      </span>
                    )}
                  </>
                }
                links={<ExtLink url={`https://www.congress.gov/nomination/${ordinal(congress)}-congress/${n.number}`} />}
              />
              <section className="card px-[18px] py-4">
                {actions.loading ? (
                  <Loading />
                ) : (
                  <Tracker
                    steps={NOMINATION_STAGES.map(([name], i) => {
                      const stop = !!halted && i === last + 1;
                      return { name: stop ? halted! : name, done: i <= last, current: i === last, law: name === 'Confirmed', halted: stop };
                    })}
                  />
                )}
                {n.latestAction && <Latest date={n.latestAction.actionDate} text={n.latestAction.text} />}
              </section>
              {!!n.nominees?.length && (
                <AsyncSection title="Nominees" state={positions}>
                  {(list) =>
                    list.map((p, i) => (
                      <div key={i} className="mb-3.5">
                        <div className="mb-2 flex flex-wrap items-center gap-3 text-small">
                          <b>{p.positionTitle || 'Position'}</b>
                          <span className="text-muted">{join(p.organization, Number(p.nomineeCount) > 1 && `${p.nomineeCount} nominees`)}</span>
                        </div>
                        {p.list.length ? (
                          <Grid>
                            {p.list.map((x, j) => (
                              <LinkCard
                                key={j}
                                name={[x.prefix, x.firstName, x.middleName, x.lastName, x.suffix].filter(Boolean).join(' ')}
                                sub={join(x.state, x.effectiveDate && `effective ${day(x.effectiveDate)}`, x.predecessorName && `succeeding ${x.predecessorName}`)}
                              />
                            ))}
                          </Grid>
                        ) : (
                          <span className="text-small text-muted">Named in the description above.</span>
                        )}
                      </div>
                    ))
                  }
                </AsyncSection>
              )}
              {actions.loading ? (
                <Section title="Confirmation votes">
                  <Loading />
                </Section>
              ) : (
                refs.length > 0 && (
                  <Section title="Confirmation votes">
                    <VoteList refs={refs} />
                  </Section>
                )
              )}
              {!!n.committees?.count && (
                <AsyncSection title="Committees" state={{ data: committees.data?.committees, error: committees.error, loading: committees.isLoading }}>
                  {(list) => <CommitteeCards list={list} />}
                </AsyncSection>
              )}
              {!!hearings.data?.hearings?.length && (
                <Section title="Hearings">
                  <Grid>
                    {hearings.data.hearings.map((h, i) => (
                      <LinkCard
                        key={i}
                        href={(h as { url?: string }).url ? apiHref((h as { url?: string }).url) : h.jacketNumber ? `/hearing/${congress}/senate/${h.jacketNumber}` : null}
                        name={h.citation || `Hearing ${h.number || h.jacketNumber || ''}`}
                        sub={join(day(h.date), h.partNumber && `part ${h.partNumber}`)}
                      />
                    ))}
                  </Grid>
                </Section>
              )}
              {!!n.actions?.count && (
                <AsyncSection title="Actions" state={actions}>
                  {(list) => <ActionsList actions={list} />}
                </AsyncSection>
              )}
            </Stack>
          </>
        );
      }}
    </Main>
  );
}

// ---------- treaty ----------

export function TreatyView({ congress, number, suffix }: { congress: number; number: number; suffix?: string }) {
  const main = G.useGetTreatyByCongressAndNumberQuery({ congress, treatyNumber: number }, { skip: !!suffix });
  const part = G.useGetTreatyPartitionQuery({ congress, treatyNumber: number, treatySuffix: suffix || '' }, { skip: !suffix });
  const q = suffix ? part : main;
  const t = q.data?.treaty?.[0];
  const actions = useAll(
    (d, offset, limit) =>
      suffix
        ? run<G.GetTreatyPartitionActionsApiResponse>(d, api.endpoints.getTreatyPartitionActions.initiate({ congress, treatyNumber: number, treatySuffix: suffix, offset, limit }, sub0))
        : run<G.GetTreatyActionsApiResponse>(d, api.endpoints.getTreatyActions.initiate({ congress, treatyNumber: number, offset, limit }, sub0)),
    (r) => r.actions,
    [congress, number, suffix],
    !!t?.actions?.count,
  );
  const committees = G.useGetTreatyCommitteesQuery({ congress, treatyNumber: number }, { skip: !t });
  const refs = useMemo(() => senateVoteRefs(actions.data || [], t?.congressConsidered || congress), [actions.data, t?.congressConsidered, congress]);
  const name = `Treaty Doc. ${congress}-${number}${suffix || ''}`;

  return (
    <Main q={{ ...q, data: t }} msg={`Loading ${name}…`} notFound="Treaty not found.">
      {(t) => {
        const short = t.titles?.find((x) => /short/i.test(String(x.titleType)))?.title;
        const formal = t.titles?.find((x) => /formal/i.test(String(x.titleType)))?.title;
        return (
          <>
            <BrowseCrumbs col="treaties" congress={congress} tail={name} />
            <Stack>
              <DetailHead
                kicker={`${name} · ${ordinal(congress)} Congress`}
                title={short || formal || t.topic || name}
                facts={
                  <>
                    {t.inForceDate && (
                      <span>
                        Status <Pill tone="law">In force</Pill>
                      </span>
                    )}
                    <Fact name="Topic">{t.topic}</Fact>
                    <Fact name="Transmitted">{day(t.transmittedDate)}</Fact>
                    <Fact name="Countries">{(t.countriesParties || []).map((x) => x.name).join(', ')}</Fact>
                    <Fact name="In force">{day(t.inForceDate)}</Fact>
                    {t.congressConsidered && <Fact name="Considered in">{`${ordinal(t.congressConsidered)} Congress`}</Fact>}
                    <Fact name="Former number">{t.oldNumberDisplayName}</Fact>
                  </>
                }
                links={<ExtLink url={`https://www.congress.gov/treaty-document/${ordinal(congress)}-congress/${number}`} />}
              />
              {formal && formal !== short && (
                <Section title="Formal title">
                  <p className="summary">{formal}</p>
                </Section>
              )}
              {t.resolutionText && (
                <Section title="Resolution of ratification">
                  <SafeHtml html={t.resolutionText} />
                </Section>
              )}
              {!!t.indexTerms?.length && (
                <Section title="Index terms">
                  <div className="flex flex-wrap gap-1.5">
                    {t.indexTerms.map((x, i) => (
                      <Pill key={i}>{x.name}</Pill>
                    ))}
                  </div>
                </Section>
              )}
              {!!t.relatedDocs?.length && (
                <Section title="Related documents">
                  <Grid>
                    {t.relatedDocs.map((d, i) => (
                      <LinkCard key={i} href={apiHref(d.url)} name={d.citation || d.name || 'Document'} sub={(d as { title?: string }).title} />
                    ))}
                  </Grid>
                </Section>
              )}
              {actions.loading ? (
                <Section title="Votes">
                  <Loading />
                </Section>
              ) : (
                refs.length > 0 && (
                  <Section title="Votes">
                    <VoteList refs={refs} />
                  </Section>
                )
              )}
              {!!committees.data?.treatyCommittees?.length && (
                <Section title="Committees">
                  <CommitteeCards list={committees.data.treatyCommittees} />
                </Section>
              )}
              {!!t.actions?.count && (
                <AsyncSection title="Actions" state={actions}>
                  {(list) => <ActionsList actions={list} />}
                </AsyncSection>
              )}
            </Stack>
          </>
        );
      }}
    </Main>
  );
}

// ---------- committee ----------

// One page of a congress.gov sub-list with a pager. Some of these come oldest
// first with no sort option, so for those ask for the size, then page back from
// the end: newest first.
function SubList<T, D>({
  fetchPage,
  cfg,
  oldestFirst,
  offset,
  hrefFor,
  deps,
  empty,
}: {
  fetchPage: (dispatch: AppDispatch, offset: number, limit: number) => Promise<{ items: T[]; total: number }>;
  cfg: RowConfig<T, D>;
  oldestFirst?: boolean;
  offset: number;
  hrefFor: (o: number) => string;
  deps: unknown[];
  empty: string;
}) {
  const dispatch = useAppDispatch();
  const q = useAsync(async () => {
    if (!oldestFirst) return fetchPage(dispatch, offset, PAGE_SIZE);
    const { total } = await fetchPage(dispatch, 0, 1);
    const limit = Math.max(0, Math.min(PAGE_SIZE, total - offset));
    const items = limit ? [...(await fetchPage(dispatch, Math.max(0, total - offset - limit), limit)).items].reverse() : [];
    return { items, total };
  }, [...deps, offset]);
  const items = useMemo(() => q.data?.items || [], [q.data]);
  const details = useRowDetails(items, cfg);
  if (q.loading) return <Loading />;
  if (q.error) return <ErrorBox error={q.error} />;
  return (
    <>
      <ItemList items={items} cfg={cfg} details={details} empty={empty} />
      {(q.data?.total ?? 0) > PAGE_SIZE && <Pagination offset={offset} size={PAGE_SIZE} total={q.data!.total} hrefFor={hrefFor} />}
    </>
  );
}

type CommitteeBillItem = NonNullable<NonNullable<G.GetCommitteeBillsApiResponse['committee-bills']>['bills']>[number];
const committeeBillRows: RowConfig<CommitteeBillItem, G.GetBillApiResponse> = {
  keyOf: (b) => `${b.congress}-${lc(b.type)}-${b.number}`,
  enrich: (b) => (d) => run(d, api.endpoints.getBill.initiate({ congress: Number(b.congress), billType: lc(b.type) as 'hr', billNumber: Number(b.number) }, sub0)),
  row: (b, d) => ({
    href: legHref(b.congress, b.type, b.number),
    num: legLabel(b.type, b.number),
    title: d?.bill?.title,
    meta: join(b.relationshipType, b.actionDate && day(b.actionDate), `${ordinal(Number(b.congress))} Congress`),
  }),
};

export function CommitteeView({ chamber, code, tab: tabParam, offset }: { chamber: Chamber; code: string; tab: string; offset: number }) {
  const router = useRouter();
  const q = G.useGetCommitteeByChamberAndCodeQuery({ chamber, committeeCode: code });
  const m = q.data?.committee;
  return (
    <Main q={{ ...q, data: m }} msg="Loading committee…" notFound="Committee not found.">
      {(m) => {
        const hist = [...(m.history || [])].sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)));
        const name = hist[0]?.officialName || hist[0]?.libraryOfCongressName || (m as { name?: string }).name || code.toUpperCase();
        const established = hist[hist.length - 1]?.startDate;
        const isSenate = chamber === 'senate';
        const tabs: [string, string, number | undefined][] = (
          [
            ['bills', 'Bills', m.bills?.count],
            ['reports', 'Reports', m.reports?.count],
            ['nominations', 'Nominations', m.nominations?.count],
            ['communications', 'Communications', m.communications?.count],
          ] as [string, string, number | undefined][]
        ).filter(([, , n]) => n);
        const tab = tabs.find(([k]) => k === tabParam)?.[0] || tabs[0]?.[0];
        const base = { chamber, committeeCode: code };
        const hrefFor = (t: string, o = 0) => withParams(`/committee/${chamber}/${code}`, { tab: t, offset: o || '' });
        return (
          <>
            <BrowseCrumbs col="committees" tail={name} />
            <Stack>
              <DetailHead
                kicker={`${chamber.charAt(0).toUpperCase() + chamber.slice(1)} committee · ${code}`}
                title={name}
                facts={
                  <>
                    {m.isCurrent === false && (
                      <span>
                        <Pill tone="bad">Former committee</Pill>
                      </span>
                    )}
                    <Fact name="Type">{m.type || hist[0]?.committeeTypeCode}</Fact>
                    {m.parent && (
                      <Fact name="Subcommittee of">
                        <Link href={apiHref(m.parent.url) || '#'}>{m.parent.name}</Link>
                      </Fact>
                    )}
                    <Fact name="Established">{day(established)}</Fact>
                    <Fact name="Authority">{hist[0]?.establishingAuthority}</Fact>
                  </>
                }
                links={<ExtLink url={(m as { committeeWebsiteUrl?: string }).committeeWebsiteUrl} text="Committee website" />}
              />
              {!!m.subcommittees?.length && (
                <Section title="Subcommittees">
                  <Grid>
                    {m.subcommittees.map((s) => (
                      <LinkCard key={s.systemCode} href={apiHref(s.url)} name={s.name} sub={s.systemCode} />
                    ))}
                  </Grid>
                </Section>
              )}
              {hist.length > 1 && (
                <Section title="Name history">
                  <ul className="doc-list">
                    {hist.map((h, i) => (
                      <li key={i}>
                        <b>{h.officialName || h.libraryOfCongressName}</b>
                        <span className="text-small text-muted">
                          {day(h.startDate)}
                          {h.endDate ? ' – ' + day(h.endDate) : ' – present'}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
              {tab && (
                <Tabs className="card" selectedKey={tab} onSelectionChange={(k) => router.push(hrefFor(String(k)), { scroll: false })}>
                  <TabList aria-label="Committee activity">
                    {tabs.map(([k, n, count]) => (
                      <Tab key={k} id={k} count={count!.toLocaleString()}>
                        {n}
                      </Tab>
                    ))}
                  </TabList>
                  {tabs.map(([k]) => (
                    <TabPanel key={k} id={k}>
                      {tab === 'bills' && (
                        <SubList
                          key="bills"
                          oldestFirst
                          cfg={committeeBillRows}
                          offset={offset}
                          hrefFor={(o) => hrefFor('bills', o)}
                          deps={[chamber, code]}
                          empty="Nothing here."
                          fetchPage={async (d, offset, limit) => {
                            const r = await run<G.GetCommitteeBillsApiResponse>(d, api.endpoints.getCommitteeBills.initiate({ ...base, offset, limit }, sub0));
                            return { items: r['committee-bills']?.bills || [], total: r.pagination?.count ?? 0 };
                          }}
                        />
                      )}
                      {tab === 'reports' && (
                        <SubList
                          key="reports"
                          oldestFirst
                          cfg={reportRows}
                          offset={offset}
                          hrefFor={(o) => hrefFor('reports', o)}
                          deps={[chamber, code]}
                          empty="Nothing here."
                          fetchPage={async (d, offset, limit) => {
                            const r = await run<G.GetCommitteeReportsByCommitteeApiResponse>(d, api.endpoints.getCommitteeReportsByCommittee.initiate({ ...base, offset, limit }, sub0));
                            return { items: (r.reports || []) as never[], total: r.pagination?.count ?? 0 };
                          }}
                        />
                      )}
                      {tab === 'nominations' && (
                        <SubList
                          key="nominations"
                          cfg={nominationRows}
                          offset={offset}
                          hrefFor={(o) => hrefFor('nominations', o)}
                          deps={[chamber, code]}
                          empty="Nothing here."
                          fetchPage={async (d, offset, limit) => {
                            const r = await run<G.GetCommitteeNominationsApiResponse>(d, api.endpoints.getCommitteeNominations.initiate({ ...base, offset, limit }, sub0));
                            return { items: (r.nominations || []) as never[], total: r.pagination?.count ?? 0 };
                          }}
                        />
                      )}
                      {tab === 'communications' && (
                        <SubList
                          key="communications"
                          oldestFirst
                          cfg={isSenate ? senateCommRows : houseCommRows}
                          offset={offset}
                          hrefFor={(o) => hrefFor('communications', o)}
                          deps={[chamber, code]}
                          empty="Nothing here."
                          fetchPage={async (d, offset, limit) => {
                            if (isSenate) {
                              const r = await run<G.GetCommitteeSenateCommunicationsApiResponse>(d, api.endpoints.getCommitteeSenateCommunications.initiate({ ...base, offset, limit }, sub0));
                              return { items: (r.senateCommunications || []) as never[], total: r.pagination?.count ?? 0 };
                            }
                            const r = await run<G.GetCommitteeHouseCommunicationsApiResponse>(d, api.endpoints.getCommitteeHouseCommunications.initiate({ ...base, offset, limit }, sub0));
                            return { items: (r.houseCommunications || []) as never[], total: r.pagination?.count ?? 0 };
                          }}
                        />
                      )}
                    </TabPanel>
                  ))}
                </Tabs>
              )}
            </Stack>
          </>
        );
      }}
    </Main>
  );
}

// ---------- committee report & print ----------

const REPORT_PATH: Record<string, string> = { hrpt: 'house-report', srpt: 'senate-report', erpt: 'executive-report' };

export function ReportView({ congress, type, number }: { congress: number; type: 'hrpt' | 'srpt' | 'erpt'; number: number }) {
  const arg = { congress, reportType: type, reportNumber: number };
  const q = G.useGetCommitteeReportByCongressTypeAndNumberQuery(arg);
  const text = G.useGetCommitteeReportTextQuery(arg);
  const parts = q.data?.committeeReports || [];
  const r = parts[0];
  return (
    <Main q={{ ...q, data: r }} msg="Loading report…" notFound="Report not found.">
      {(r) => (
        <>
          <BrowseCrumbs col="reports" congress={congress} tail={r.citation} />
          <Stack>
            <DetailHead
              kicker={`${r.citation} · ${ordinal(congress)} Congress`}
              title={r.title || r.citation}
              facts={
                <>
                  {r.isConferenceReport && (
                    <span>
                      <Pill tone="passed">Conference report</Pill>
                    </span>
                  )}
                  <Fact name="Chamber">{r.chamber}</Fact>
                  <Fact name="Issued">{day(r.issueDate)}</Fact>
                  <Fact name="Session">{r.sessionNumber}</Fact>
                  {parts.length > 1 && <Fact name="Parts">{parts.length}</Fact>}
                </>
              }
              links={<ExtLink url={`https://www.congress.gov/congressional-report/${ordinal(congress)}-congress/${REPORT_PATH[type] || 'house-report'}/${number}`} />}
            />
            {!!text.data?.text?.length && (
              <Section title="Text">
                <ExtLinks
                  list={text.data.text
                    .flatMap((x) => ((x as { formats?: unknown[] }).formats as { url?: string; type?: string; isErrata?: string }[]) || [x as { url?: string; type?: string; isErrata?: string }])
                    .map((f) => ({ ...f, label: f.isErrata === 'Y' ? `${f.type} (errata)` : f.type }))}
                />
              </Section>
            )}
            {!!r.committees?.length && (
              <Section title="Committees">
                <CommitteeCards list={r.committees} />
              </Section>
            )}
            {!!(r.associatedBill || []).length && (
              <Section title="Associated legislation">
                <LegCards list={r.associatedBill} />
              </Section>
            )}
            {!!r.associatedTreaties?.length && (
              <Section title="Associated treaties">
                <Grid>
                  {r.associatedTreaties.map((x, i) => (
                    <LinkCard key={i} href={apiHref(x.url)} name={`Treaty Doc. ${x.congress}-${x.number}${(x as { part?: string }).part || ''}`} />
                  ))}
                </Grid>
              </Section>
            )}
          </Stack>
        </>
      )}
    </Main>
  );
}

export function PrintView({ congress, chamber, jacket }: { congress: number; chamber: Chamber; jacket: number }) {
  const arg = { congress, chamber, jacketNumber: jacket };
  const q = G.useGetCommitteePrintByCongressChamberAndJacketNumberQuery(arg);
  const text = G.useGetCommitteePrintTextQuery(arg);
  const p = q.data?.committeePrint?.[0];
  return (
    <Main q={{ ...q, data: p }} msg="Loading committee print…" notFound="Committee print not found.">
      {(p) => (
        <>
          <BrowseCrumbs col="prints" congress={congress} tail={p.citation ? `CP ${p.citation}` : `Jacket ${jacket}`} />
          <Stack>
            <DetailHead
              kicker={`${p.citation ? `Committee print ${p.citation}` : 'Committee print'} · ${p.chamber} · ${ordinal(congress)} Congress`}
              title={p.title || `Jacket ${jacket}`}
              facts={
                <>
                  <Fact name="Chamber">{p.chamber}</Fact>
                  <Fact name="Print number">{p.number}</Fact>
                  <Fact name="Jacket">{jacket}</Fact>
                </>
              }
            />
            {!!text.data?.text?.length && (
              <Section title="Text">
                <ExtLinks list={text.data.text.flatMap((x) => ((x as { formats?: { url?: string; type?: string }[] }).formats || [x]) as { url?: string; type?: string }[])} />
              </Section>
            )}
            {!!p.committees?.length && (
              <Section title="Committees">
                <CommitteeCards list={p.committees} />
              </Section>
            )}
            {!!p.associatedBills?.length && (
              <Section title="Associated legislation">
                <LegCards list={p.associatedBills} />
              </Section>
            )}
          </Stack>
        </>
      )}
    </Main>
  );
}

// ---------- committee meeting & hearing ----------

export function MeetingView({ congress, chamber, id }: { congress: number; chamber: Chamber; id: string }) {
  const q = G.useGetCommitteeMeetingByCongressChamberAndEventIdQuery({ congress, chamber, eventId: id });
  const m = q.data?.committeeMeeting;
  return (
    <Main q={{ ...q, data: m }} msg="Loading meeting…" notFound="Meeting not found.">
      {(m) => {
        const loc = m.location ? join([m.location.room, m.location.building].filter(Boolean).join(' '), m.location.address) : '';
        const related = m.relatedItems || {};
        const docs = [
          ...(m.meetingDocuments || []).map((d) => ({ url: d.url, label: d.name || d.documentType, sub: join(d.documentType, d.format, d.description !== d.name && d.description) })),
          ...(m.witnessDocuments || []).map((d) => ({ url: d.url, label: d.documentType, sub: join('Witness document', d.format, decodeURIComponent(String(d.url).split('/').pop() || '')) })),
        ].filter((d) => safeUrl(d.url));
        return (
          <>
            <BrowseCrumbs col="meetings" congress={congress} tail={`Event ${id}`} />
            <Stack>
              <DetailHead
                kicker={`${m.chamber} ${lc(m.type || 'meeting')} · ${ordinal(congress)} Congress`}
                title={m.title || `Event ${id}`}
                facts={
                  <>
                    {m.meetingStatus && (
                      <span>
                        Status <MeetingStatusPill s={m.meetingStatus} />
                      </span>
                    )}
                    <Fact name="When">{dateTime(m.date)}</Fact>
                    <Fact name="Where">{loc}</Fact>
                    <Fact name="Type">{m.type}</Fact>
                  </>
                }
                links={<ExtLink url={`https://www.congress.gov/event/${ordinal(congress)}-congress/${chamber}-event/${id}`} />}
              />
              {!!m.committees?.length && (
                <Section title="Committees">
                  <CommitteeCards list={m.committees} />
                </Section>
              )}
              {!!m.videos?.length && (
                <Section title="Video">
                  <ExtLinks
                    list={m.videos.map((v) => ({
                      url: v.url,
                      label: /youtube/i.test(String(v.url)) ? 'YouTube' : /senate\.gov/i.test(String(v.url)) ? 'Senate.gov' : /house\.gov/i.test(String(v.url)) ? 'House.gov' : 'congress.gov',
                    }))}
                  />
                </Section>
              )}
              {!!m.witnesses?.length && (
                <Section title="Witnesses">
                  <Grid>
                    {m.witnesses.map((w, i) => (
                      <LinkCard key={i} name={w.name} sub={[w.position, w.organization]} />
                    ))}
                  </Grid>
                </Section>
              )}
              {docs.length > 0 && (
                <Section title="Documents">
                  <ul className="doc-list">
                    {docs.map((d, i) => (
                      <li key={i}>
                        <a href={d.url} target="_blank" rel="noopener">
                          {d.label || 'Document'} ↗
                        </a>
                        <span className="text-small text-muted">{d.sub}</span>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
              {!!related.bills?.length && (
                <Section title="Related bills">
                  <LegCards list={related.bills} />
                </Section>
              )}
              {!!related.nominations?.length && (
                <Section title="Related nominations">
                  <Grid>
                    {related.nominations.map((x, i) => (
                      <LinkCard key={i} href={apiHref(x.url)} name={`PN${x.number}${x.part && Number(x.part) ? '-' + Number(x.part) : ''}`} sub={x.congress && `${ordinal(x.congress)} Congress`} />
                    ))}
                  </Grid>
                </Section>
              )}
              {!!related.treaties?.length && (
                <Section title="Related treaties">
                  <Grid>
                    {related.treaties.map((x, i) => (
                      <LinkCard key={i} href={apiHref(x.url)} name={`Treaty Doc. ${x.congress}-${x.number}${(x as { part?: string }).part || ''}`} />
                    ))}
                  </Grid>
                </Section>
              )}
              {!!m.hearingTranscript?.length && (
                <Section title="Hearing transcript">
                  <Grid>
                    {m.hearingTranscript.map((h, i) => (
                      <LinkCard key={i} href={apiHref(h.url) || `/hearing/${congress}/${chamber}/${h.jacketNumber}`} name={`Jacket ${h.jacketNumber}`} />
                    ))}
                  </Grid>
                </Section>
              )}
            </Stack>
          </>
        );
      }}
    </Main>
  );
}

export function HearingView({ congress, chamber, jacket }: { congress: number; chamber: Chamber; jacket: number }) {
  const q = G.useGetHearingByCongressChamberAndJacketNumberQuery({ congress, chamber, jacketNumber: jacket });
  const h = q.data?.hearing;
  return (
    <Main q={{ ...q, data: h }} msg="Loading hearing…" notFound="Hearing not found.">
      {(h) => (
        <>
          <BrowseCrumbs col="hearings" congress={congress} tail={h.citation || `Jacket ${jacket}`} />
          <Stack>
            <DetailHead
              kicker={`${h.citation || 'Hearing'} · ${h.chamber} · ${ordinal(congress)} Congress`}
              title={h.title || `Hearing ${jacket}`}
              facts={
                <>
                  <Fact name="Held">{(h.dates || []).map((d) => day(d.date)).join(', ')}</Fact>
                  <Fact name="Chamber">{h.chamber}</Fact>
                  <Fact name="Part">{(h as { part?: string }).part}</Fact>
                  <Fact name="Jacket">{jacket}</Fact>
                </>
              }
            />
            {!!h.formats?.length && (
              <Section title="Transcript">
                <ExtLinks list={h.formats} />
              </Section>
            )}
            {!!h.committees?.length && (
              <Section title="Committees">
                <CommitteeCards list={h.committees} />
              </Section>
            )}
            {h.associatedMeeting && (
              <Section title="Meeting">
                <Grid>{[<LinkCard key="m" href={apiHref(h.associatedMeeting.url)} name={`Event ${h.associatedMeeting.eventId}`} sub="Committee meeting page" />]}</Grid>
              </Section>
            )}
          </Stack>
        </>
      )}
    </Main>
  );
}

// ---------- communications & requirements ----------

type CommDetailShape = {
  communicationType?: { code?: string; name?: string };
  chamber?: string;
  reportNature?: string;
  abstract?: string;
  submittingOfficial?: string;
  submittingAgency?: string;
  congressionalRecordDate?: string;
  legalAuthority?: string;
  isRulemaking?: string | boolean;
  committees?: { name?: string; url?: string; systemCode?: string; referralDate?: string; chamber?: string }[];
  matchingRequirements?: { number?: number | string }[];
  houseDocument?: { citation?: string; title?: string }[];
};

export function CommunicationView({ prefix, congress, type, number }: { prefix: 'house-communication' | 'senate-communication'; congress: number; type: string; number: number }) {
  const isHouse = prefix === 'house-communication';
  const hq = G.useGetHouseCommunicationsByCongressTypeAndNumberQuery({ congress, communicationType: type as 'ec', communicationNumber: number }, { skip: !isHouse });
  const sq = G.useGetSenateCommunicationByCongressTypeAndNumberQuery({ congress, communicationType: type as 'ec', communicationNumber: number }, { skip: isHouse });
  const q = isHouse ? hq : sq;
  const m = (isHouse ? hq.data?.houseCommunication : sq.data?.senateCommunication) as CommDetailShape | undefined;
  return (
    <Main q={{ ...q, data: m }} msg="Loading communication…" notFound="Communication not found.">
      {(m) => {
        const code = m.communicationType?.code || type.toUpperCase();
        return (
          <>
            <BrowseCrumbs col={isHouse ? 'house-communications' : 'senate-communications'} congress={congress} tail={`${code} ${number}`} />
            <Stack>
              <DetailHead
                kicker={`${code} ${number} · ${m.communicationType?.name || ''} · ${m.chamber} · ${ordinal(congress)} Congress`}
                title={m.reportNature || clip(m.abstract, 180) || `${code} ${number}`}
                facts={
                  <>
                    <Fact name="From">{join(m.submittingOfficial, m.submittingAgency)}</Fact>
                    <Fact name="Received">{day(m.congressionalRecordDate)}</Fact>
                    <Fact name="Legal authority">{m.legalAuthority}</Fact>
                    {String(m.isRulemaking) === 'True' && (
                      <span>
                        <Pill>Rulemaking</Pill>
                      </span>
                    )}
                  </>
                }
              />
              {m.abstract && (
                <Section title="Abstract">
                  <p className="summary">{m.abstract}</p>
                </Section>
              )}
              {!!m.committees?.length && (
                <Section title="Referred to">
                  <CommitteeCards list={m.committees} />
                </Section>
              )}
              {!!m.matchingRequirements?.length && (
                <Section title="Reporting requirement">
                  <Grid>
                    {m.matchingRequirements.map((r) => (
                      <LinkCard key={String(r.number)} href={`/house-requirement/${r.number}`} name={`Requirement ${r.number}`} />
                    ))}
                  </Grid>
                </Section>
              )}
              {!!m.houseDocument?.length && (
                <Section title="House documents">
                  <Grid>
                    {m.houseDocument.map((d, i) => (
                      <LinkCard key={i} name={d.citation} sub={d.title} />
                    ))}
                  </Grid>
                </Section>
              )}
            </Stack>
          </>
        );
      }}
    </Main>
  );
}

export function RequirementView({ number, offset }: { number: number; offset: number }) {
  const q = G.useGetHouseRequirementByNumberQuery({ requirementNumber: number });
  const r = q.data?.houseRequirement;
  return (
    <Main q={{ ...q, data: r }} msg="Loading requirement…" notFound="Requirement not found.">
      {(r) => (
        <>
          <BrowseCrumbs col="requirements" tail={`Requirement ${number}`} />
          <Stack>
            <DetailHead
              kicker={`House reporting requirement ${number}`}
              title={r.nature || `Requirement ${number}`}
              facts={
                <>
                  <span>{r.activeRecord ? <Pill tone="law">Active</Pill> : <Pill>Inactive</Pill>}</span>
                  <Fact name="From">{join(r.submittingOfficial, r.submittingAgency)}</Fact>
                  {r.parentAgency !== r.submittingAgency && <Fact name="Parent agency">{r.parentAgency}</Fact>}
                  <Fact name="Frequency">{r.frequency}</Fact>
                  <Fact name="Legal authority">{r.legalAuthority}</Fact>
                </>
              }
            />
            <section className="card">
              <div className="px-[18px] pt-4">
                <h2>Matching communications</h2>
              </div>
              <SubList
                oldestFirst
                cfg={houseCommRows}
                offset={offset}
                hrefFor={(o) => withParams(`/house-requirement/${number}`, { offset: o || '' })}
                deps={[number]}
                empty="No communications have been matched to this requirement."
                fetchPage={async (d, offset, limit) => {
                  const res = await run<G.GetHouseRequirementMatchingCommunicationsApiResponse>(
                    d,
                    api.endpoints.getHouseRequirementMatchingCommunications.initiate({ requirementNumber: number, offset, limit }, sub0),
                  );
                  return { items: (res.matchingCommunications || []) as never[], total: res.pagination?.count ?? 0 };
                }}
              />
            </section>
          </Stack>
        </>
      )}
    </Main>
  );
}

// ---------- CRS report ----------

export function CrsView({ id }: { id: string }) {
  const q = G.useGetCrsReportByNumberQuery({ reportNumber: id });
  const r = q.data?.CRSReport;
  return (
    <Main q={{ ...q, data: r }} msg={`Loading ${id}…`} notFound="Report not found.">
      {(r) => {
        const authors = uniqBy(r.authors || [], (a) => a.author).map((a) => a.author);
        const related = uniqBy(r.relatedMaterials || [], (x) => x.URL || `${x.type}${x.number}`);
        return (
          <>
            <BrowseCrumbs col="crs" tail={id} />
            <Stack>
              <DetailHead
                kicker={`CRS ${r.contentType ? lc(r.contentType).replace(/s$/, '') : 'report'} ${id}`}
                title={r.title}
                facts={
                  <>
                    {r.status && r.status !== 'Active' && (
                      <span>
                        <Pill>{r.status}</Pill>
                      </span>
                    )}
                    <Fact name="Published">{day(r.publishDate)}</Fact>
                    <Fact name="Updated">{day(r.updateDate)}</Fact>
                    <Fact name="Version">{(r as { currentVersion?: number }).currentVersion || r.version}</Fact>
                    <Fact name="Authors">{authors.join(', ')}</Fact>
                  </>
                }
              />
              {!!r.formats?.length && (
                <Section title="Read">
                  <ExtLinks list={r.formats} />
                </Section>
              )}
              {r.summary && <Section title="Summary">{/<\w/.test(r.summary) ? <SafeHtml html={r.summary} /> : <div className="summary"><p>{r.summary}</p></div>}</Section>}
              {!!r.topics?.length && (
                <Section title="Topics">
                  <div className="flex flex-wrap gap-1.5">
                    {r.topics.map((x, i) => (
                      <Pill key={i}>{x.topic}</Pill>
                    ))}
                  </div>
                </Section>
              )}
              {related.length > 0 && (
                <Section title="Related legislation & laws">
                  <Grid>
                    {related.map((x, i) => {
                      const isLaw = /^pub|^priv/i.test(String(x.type));
                      return (
                        <LinkCard
                          key={i}
                          href={isLaw ? null : apiHref(x.URL) || legHref(x.congress, x.type, x.number)}
                          name={isLaw ? `${/priv/i.test(String(x.type)) ? 'Private' : 'Public'} Law ${x.number}` : legLabel(x.type, x.number)}
                          sub={x.title}
                        />
                      );
                    })}
                  </Grid>
                </Section>
              )}
            </Stack>
          </>
        );
      }}
    </Main>
  );
}

// ---------- Congressional Record ----------

export function RecordView({ volume, issue }: { volume: number; issue: number }) {
  const q = G.useGetDailyCongressionalRecordIssueQuery({ volumeNumber: volume, issueNumber: issue });
  const articles = useAll(
    (d, offset, limit) =>
      run<G.GetDailyCongressionalRecordIssueArticlesApiResponse>(d, api.endpoints.getDailyCongressionalRecordIssueArticles.initiate({ volumeNumber: volume, issueNumber: issue, offset, limit }, sub0)),
    (r) => r.articles,
    [volume, issue],
    true,
    4,
  );
  const [filter, setFilter] = useState('');
  const r = q.data?.issue;
  return (
    <Main q={{ ...q, data: r }} msg="Loading Congressional Record…" notFound="Issue not found.">
      {(r) => {
        const full = r.fullIssue || {};
        const list = articles.data || [];
        const needle = lc(filter).trim();
        const groups = list
          .map((s) => ({ name: s.name, rows: (s.sectionArticles || []).filter((a) => !needle || lc(a.title).includes(needle)) }))
          .filter((g) => g.rows.length);
        return (
          <>
            <BrowseCrumbs col="daily-record" tail={`Vol. ${volume}, No. ${issue}`} />
            <Stack>
              <DetailHead kicker={`Congressional Record · Vol. ${volume}, No. ${issue} · ${ordinal(Number(r.congress))} Congress, session ${r.sessionNumber}`} title={longDay(r.issueDate)} />
              <Section title="Sections">
                <ExtLinks list={(full.entireIssue || []).map((x) => ({ ...x, label: `Entire issue (${x.type})` }))} />
                <SectionsTable rows={full.sections || []} />
              </Section>
              {articles.loading ? (
                <Section title="Articles">
                  <Loading />
                </Section>
              ) : (
                list.length > 0 && (
                  <Section
                    title="Articles"
                    aside={
                      <>
                        <span className="text-small text-muted">{list.reduce((n, s) => n + (s.sectionArticles?.length || 0), 0)}</span>
                        <SearchField aria-label="Find an article" value={filter} onChange={setFilter} placeholder="Find an article…" />
                      </>
                    }
                  >
                    {groups.length ? (
                      groups.map((g, gi) => (
                        <div key={gi}>
                          <h3 className="mt-3.5 mb-1">{g.name}</h3>
                          <ul className="doc-list">
                            {g.rows.map((a, i) => (
                              <li key={i}>
                                <span className="min-w-[240px] flex-1">{String(a.title || '').replace(/;\s*Congressional Record Vol\..*$/i, '')}</span>
                                <span className="text-small text-muted">
                                  {a.startPage}
                                  {a.endPage && a.endPage !== a.startPage ? '–' + a.endPage : ''}
                                </span>
                                {(a.text || [])
                                  .filter((x) => safeUrl(x.url))
                                  .map((x) => (
                                    <a key={x.url} className="text-small" href={x.url} target="_blank" rel="noopener">
                                      {/pdf/i.test(String(x.type)) ? 'PDF' : 'Text'} ↗
                                    </a>
                                  ))}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))
                    ) : (
                      <Empty>No articles match.</Empty>
                    )}
                  </Section>
                )
              )}
            </Stack>
          </>
        );
      }}
    </Main>
  );
}

export function BoundRecordView({ year, month, day: dd }: { year: number; month: number; day: number }) {
  const q = G.useGetBoundCongressionalRecordsByYearMonthAndDayQuery({ year, month, day: dd });
  const rows = q.data?.boundCongressionalRecord || [];
  const first = rows[0];
  return (
    <Main q={{ ...q, data: first }} msg="Loading bound Record…" notFound="No bound Record for that date.">
      {(first) => {
        const sections = rows.flatMap((r) =>
          (r.sections || []).map((s) => ({ ...s, text: (s as { text?: { type?: string; url?: string }[] }).text || (/digest/i.test(String(s.name)) ? r.dailyDigest?.text : null) })),
        );
        return (
          <>
            <BrowseCrumbs col="bound-record" tail={first.date} />
            <Stack>
              <DetailHead
                kicker={`Bound Congressional Record · Vol. ${first.volumeNumber} · ${ordinal(Number(first.congress))} Congress, session ${first.sessionNumber}`}
                title={longDay(first.date)}
              />
              <Section title="Sections">
                <SectionsTable rows={sections} />
              </Section>
            </Stack>
          </>
        );
      }}
    </Main>
  );
}

// ---------- House roll call ----------

export function HouseVoteView({ congress, session, roll }: { congress: number; session: 1 | 2; roll: number }) {
  const q = G.useGetHouseVoteByCongressSessionAndVoteNumberQuery({ congress, session, voteNumber: roll });
  const members = useRollCall({ chamber: 'House', congress, session, roll });
  const v = q.data?.houseRollCallVote;
  return (
    <Main q={{ ...q, data: v }} msg={`Loading roll call ${roll}…`} notFound="Roll call not found.">
      {(v) => {
        const leg = v.legislationType && legHref(congress, v.legislationType, v.legislationNumber);
        const amdt = (v as { amendmentType?: string; amendmentNumber?: string }).amendmentType;
        const amdtNumber = (v as { amendmentNumber?: string }).amendmentNumber;
        const amdtLink = amdt && legHref(congress, amdt, amdtNumber);
        return (
          <>
            <BrowseCrumbs col="house-votes" congress={congress} tail={`Roll ${roll}`} />
            <Stack>
              <DetailHead
                kicker={`House roll call ${roll} · ${ordinal(congress)} Congress, session ${session}`}
                title={[v.voteQuestion || 'Roll-call vote', v.legislationType && legLabel(v.legislationType, v.legislationNumber)].filter(Boolean).join(': ')}
                facts={
                  <>
                    <span>
                      Result <Pill tone={voteResultCls(v.result)}>{v.result}</Pill>
                    </span>
                    <Fact name="When">{dateTime(v.startDate)}</Fact>
                    <Fact name="Type">{v.voteType}</Fact>
                    {leg && (
                      <Fact name="Measure">
                        <Link href={leg}>{legLabel(v.legislationType, v.legislationNumber)}</Link>
                      </Fact>
                    )}
                    {amdtLink && (
                      <Fact name="Amendment">
                        <Link href={amdtLink}>{legLabel(amdt, amdtNumber)}</Link>
                      </Fact>
                    )}
                  </>
                }
                links={
                  <>
                    <ExtLink url={v.sourceDataURL} text="Clerk XML" />
                    <ExtLink url={v.legislationUrl} />
                  </>
                }
              />
              <Section title="How members voted">
                {members.isLoading ? (
                  <Loading msg="Loading how members voted…" />
                ) : members.data ? (
                  <VoteBreakdown data={members.data} />
                ) : (
                  // Fall back to the party totals congress.gov reports.
                  <>
                    <ErrorBox error={members.error || 'Member votes unavailable.'} />
                    <table className="tally plain">
                      <thead>
                        <tr>
                          <th>Party</th>
                          <th>Yes</th>
                          <th>No</th>
                          <th>Present</th>
                          <th>Not voting</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(v.votePartyTotal || []).map((p, i) => (
                          <tr key={i}>
                            <td>{p.party?.name || p.voteParty}</td>
                            <td className="text-yes">{p.yeaTotal}</td>
                            <td className="text-no">{p.nayTotal}</td>
                            <td>{p.presentTotal}</td>
                            <td>{p.notVotingTotal}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
              </Section>
            </Stack>
          </>
        );
      }}
    </Main>
  );
}


