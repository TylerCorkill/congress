'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { CURRENT_CONGRESS, dateTime, day, join, lc, legLabel, ordinal, safeUrl } from '@congress/core/format';
import { apiHref, collectionHref, legHref, withParams } from '@congress/core/routes';
import { ExtLinks, Pill } from '../../ui';
import { AsideCard, Breadcrumbs, CopyLink, DetailHeader, DetailLayout, FactList, LinkedRecords, OpenOn, Panel, PanelHead, SourceCard, StatTiles } from '../../page';
import { houseCommRows, nominationRows, reportRows, senateCommRows } from '../collections';
import { Tab, TabList, TabPanel, Tabs } from '@congress/ui';
import { MeetingStatusPill, type RowConfig } from '../common';
import { sub0, run, type Chamber, Main, SubList } from './shared';
import { committeeItems, congressCrumb, legItems, NothingPublished, sectionCrumbs, treatyItems, withSub } from './recordParts';

// Committees section detail pages: committees, reports, prints, meetings, hearings.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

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
        const former = hist.slice(1).filter((h) => (h.officialName || h.libraryOfCongressName) !== name);
        const isSenate = chamber === 'senate';
        const type = m.type || hist[0]?.committeeTypeCode;
        const Chamber = cap(chamber);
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
        // The meetings, hearings and prints lists filter by chamber, not by committee.
        const chamberFilter = chamber === 'joint' ? {} : { chamber };
        return (
          <>
            <Breadcrumbs items={sectionCrumbs('committees', [[Chamber, collectionHref('committees', { chamber })], [code, null]])} />
            <DetailHeader
              eyebrow={join(Chamber, type && (/committee/i.test(type) ? type : `${type} committee`))}
              status={m.isCurrent === false && <Pill tone="bad">Former committee</Pill>}
              title={name}
              sub={
                m.parent && (
                  <>
                    Subcommittee of <Link href={apiHref(m.parent.url) || '#'}>{m.parent.name}</Link>
                  </>
                )
              }
              actions={
                <>
                  <OpenOn url={(m as { committeeWebsiteUrl?: string }).committeeWebsiteUrl} label="Committee website" />
                  <CopyLink />
                </>
              }
            />
            <DetailLayout
              aside={
                <>
                  {!!m.subcommittees?.length && (
                    <AsideCard title="Subcommittees">
                      {m.subcommittees.map((s) => {
                        const href = apiHref(s.url);
                        return href ? (
                          <Link key={s.systemCode} href={href} className="flex min-h-11 items-center md:min-h-0 md:py-1">
                            {s.name}
                          </Link>
                        ) : (
                          <span key={s.systemCode}>{s.name}</span>
                        );
                      })}
                    </AsideCard>
                  )}
                  {(established || hist[0]?.establishingAuthority || former.length > 0) && (
                    <AsideCard title="About">
                      {established && (
                        <span>
                          <span className="text-muted">Established</span> {day(established)}
                        </span>
                      )}
                      {hist[0]?.establishingAuthority && (
                        <span>
                          <span className="text-muted">Authority</span> {hist[0].establishingAuthority}
                        </span>
                      )}
                      {former.length > 0 && (
                        <>
                          <span className="text-muted">Former names</span>
                          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                            {former.map((h, i) => (
                              <li key={i}>
                                {h.officialName || h.libraryOfCongressName}
                                <span className="block text-small text-muted">
                                  {day(h.startDate)}
                                  {h.endDate ? ' – ' + day(h.endDate) : ' – present'}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </>
                      )}
                    </AsideCard>
                  )}
                  <LinkedRecords
                    groups={[
                      ...(m.parent ? [{ section: 'Parent committee', items: [{ label: m.parent.name, href: apiHref(m.parent.url) }] }] : []),
                      {
                        section: 'Meetings and hearings',
                        items: [
                          { label: `${chamber === 'joint' ? 'All' : Chamber} committee meetings, ${ordinal(CURRENT_CONGRESS)} Congress`, href: collectionHref('meetings', chamberFilter) },
                          { label: `${chamber === 'joint' ? 'All' : Chamber} published hearings`, href: collectionHref('hearings', chamberFilter) },
                        ],
                      },
                      { section: 'Prints', items: [{ label: `${chamber === 'joint' ? 'All' : Chamber} committee prints`, href: collectionHref('prints', chamberFilter) }] },
                    ]}
                  />
                  <SourceCard apiPath={`committee/${chamber}/${code}`} />
                </>
              }
            >
              {tabs.length > 0 && <StatTiles tiles={tabs.map(([k, n, count]) => ({ n: count!.toLocaleString(), label: n, href: `${hrefFor(k)}#activity` }))} />}
              {tab ? (
                <Panel padded={false} id="activity" className="overflow-hidden">
                  <Tabs selectedKey={tab} onSelectionChange={(k) => router.push(hrefFor(String(k)), { scroll: false })}>
                    <TabList aria-label="Committee records">
                      {tabs.map(([k, n, count]) => (
                        <Tab key={k} id={k} count={count!.toLocaleString()}>
                          {n}
                        </Tab>
                      ))}
                    </TabList>
                    {tabs.map(([k]) => (
                      <TabPanel key={k} id={k} className="px-1 pb-3 md:px-2">
                        {tab !== 'nominations' && <p className="m-0 px-4 pt-3 text-small text-muted">Newest first · paged back from the end, the API lists oldest first</p>}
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
                </Panel>
              ) : (
                <NothingPublished what="congress.gov lists no bills, reports, nominations or communications for this committee." />
              )}
            </DetailLayout>
          </>
        );
      }}
    </Main>
  );
}

// ---------- committee report & print ----------

const REPORT_PATH: Record<string, string> = { hrpt: 'house-report', srpt: 'senate-report', erpt: 'executive-report' };

// Text versions come as [{formats: [...]}] or flat [{type, url}].
type TextFormat = { url?: string; type?: string; isErrata?: string };
const textFormats = (list: unknown[] = []) => list.flatMap((x) => ((x as { formats?: TextFormat[] }).formats || [x as TextFormat]) as TextFormat[]);

function TextPanel({ title = 'Text', list, loading }: { title?: string; list: { url?: string; type?: string; label?: string }[]; loading?: boolean }) {
  const shown = list.filter((f) => safeUrl(f.url));
  if (loading) return null;
  if (!shown.length) return <NothingPublished what="No text has been published for this record yet." />;
  return (
    <Panel className="flex flex-col gap-3.5">
      <PanelHead title={title} blurb="Opens on govinfo or congress.gov" />
      <ExtLinks list={shown} />
    </Panel>
  );
}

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
          <Breadcrumbs items={sectionCrumbs('reports', [congressCrumb('reports', congress), [r.citation || `Report ${number}`, null]])} />
          <DetailHeader
            eyebrow={`${r.citation} · ${ordinal(congress)} Congress`}
            status={r.isConferenceReport && <Pill tone="passed">Conference report</Pill>}
            title={r.title || r.citation}
            size="md"
            actions={
              <>
                <OpenOn url={`https://www.congress.gov/congressional-report/${ordinal(congress)}-congress/${REPORT_PATH[type] || 'house-report'}/${number}`} />
                <CopyLink />
              </>
            }
          />
          <FactList
            facts={[
              { k: 'Chamber', v: r.chamber },
              { k: 'Issued', v: day(r.issueDate) },
              { k: 'Session', v: r.sessionNumber },
              { k: 'Parts', v: parts.length > 1 ? parts.length : null },
            ]}
          />
          <DetailLayout
            aside={
              <>
                <LinkedRecords
                  groups={[
                    { section: 'Associated legislation', items: legItems(r.associatedBill) },
                    { section: 'Associated treaties', items: treatyItems(r.associatedTreaties as never) },
                    { section: 'Committees', items: committeeItems(r.committees) },
                  ]}
                />
                <SourceCard apiPath={`committee-report/${congress}/${type}/${number}`} />
              </>
            }
          >
            <TextPanel
              loading={text.isLoading}
              list={textFormats(text.data?.text).map((f) => ({ ...f, label: f.isErrata === 'Y' ? `${f.type} (errata)` : f.type }))}
            />
          </DetailLayout>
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
          <Breadcrumbs items={sectionCrumbs('prints', [congressCrumb('prints', congress), [p.citation ? `CP ${p.citation}` : `Jacket ${jacket}`, null]])} />
          <DetailHeader
            eyebrow={join(p.citation ? `Committee print ${p.citation}` : 'Committee print', p.chamber, `${ordinal(congress)} Congress`)}
            title={p.title || `Jacket ${jacket}`}
            size="md"
            actions={<CopyLink />}
          />
          <FactList
            facts={[
              { k: 'Chamber', v: p.chamber },
              { k: 'Print number', v: p.number },
              { k: 'Jacket', v: jacket },
            ]}
          />
          <DetailLayout
            aside={
              <>
                <LinkedRecords
                  groups={[
                    { section: 'Associated legislation', items: legItems(p.associatedBills) },
                    { section: 'Committees', items: committeeItems(p.committees) },
                  ]}
                />
                <SourceCard apiPath={`committee-print/${congress}/${chamber}/${jacket}`} />
              </>
            }
          >
            <TextPanel loading={text.isLoading} list={textFormats(text.data?.text)} />
          </DetailLayout>
        </>
      )}
    </Main>
  );
}

// ---------- committee meeting & hearing ----------

const videoSite = (url: unknown) => (/youtube/i.test(String(url)) ? 'YouTube' : /senate\.gov/i.test(String(url)) ? 'Senate.gov' : /house\.gov/i.test(String(url)) ? 'House.gov' : 'congress.gov');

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
        const videos = (m.videos || []).map((v) => ({ url: v.url, label: videoSite(v.url) }));
        const hasMain = videos.length > 0 || !!m.witnesses?.length || docs.length > 0;
        return (
          <>
            <Breadcrumbs items={sectionCrumbs('meetings', [congressCrumb('meetings', congress), [`Event ${id}`, null]])} />
            <DetailHeader
              eyebrow={join(`${m.chamber} ${lc(m.type || 'meeting')}`, `${ordinal(congress)} Congress`)}
              status={m.meetingStatus && <MeetingStatusPill s={m.meetingStatus} />}
              title={m.title || `Event ${id}`}
              size="md"
              actions={
                <>
                  <OpenOn url={`https://www.congress.gov/event/${ordinal(congress)}-congress/${chamber}-event/${id}`} />
                  <CopyLink />
                </>
              }
            />
            <FactList
              facts={[
                { k: 'When', v: dateTime(m.date) },
                { k: 'Where', v: loc },
                { k: 'Type', v: m.type },
                { k: 'Status', v: m.meetingStatus },
              ]}
            />
            <DetailLayout
              aside={
                <>
                  <LinkedRecords
                    groups={[
                      { section: 'Committees', items: committeeItems(m.committees) },
                      { section: 'Related bills', items: legItems(related.bills) },
                      {
                        section: 'Related nominations',
                        items: (related.nominations || []).map((x) => ({
                          href: apiHref(x.url),
                          label: withSub(`PN${x.number}${x.part && Number(x.part) ? '-' + Number(x.part) : ''}`, x.congress && `${ordinal(x.congress)} Congress`),
                        })),
                      },
                      { section: 'Related treaties', items: treatyItems(related.treaties as never) },
                      {
                        section: 'Hearing transcript',
                        items: (m.hearingTranscript || []).map((h) => ({ href: apiHref(h.url) || `/hearing/${congress}/${chamber}/${h.jacketNumber}`, label: `Jacket ${h.jacketNumber}` })),
                      },
                    ]}
                  />
                  <SourceCard apiPath={`committee-meeting/${congress}/${chamber}/${id}`} />
                </>
              }
            >
              {videos.length > 0 && (
                <Panel className="flex flex-col gap-3.5">
                  <PanelHead title="Video" />
                  <ExtLinks list={videos} />
                </Panel>
              )}
              {!!m.witnesses?.length && (
                <Panel padded={false} className="overflow-hidden">
                  <div className="border-b border-line px-5 py-3.5">
                    <PanelHead title="Witnesses" blurb={m.witnesses.length.toLocaleString()} />
                  </div>
                  <ul className="m-0 list-none p-0">
                    {m.witnesses.map((w, i) => (
                      <li key={i} className="grid gap-x-4 gap-y-0.5 border-t border-line px-5 py-3 text-control first:border-t-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                        <span className="font-semibold">{w.name}</span>
                        <span className="text-muted">{join(w.position, w.organization)}</span>
                      </li>
                    ))}
                  </ul>
                </Panel>
              )}
              {docs.length > 0 && (
                <Panel padded={false} className="overflow-hidden">
                  <div className="border-b border-line px-5 py-3.5">
                    <PanelHead title="Documents" blurb={docs.length.toLocaleString()} />
                  </div>
                  <ul className="m-0 list-none p-0">
                    {docs.map((d, i) => (
                      <li key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-t border-line px-5 py-3 text-control first:border-t-0">
                        <a href={d.url} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center md:min-h-0">
                          {d.label || 'Document'} ↗
                        </a>
                        <span className="text-small text-muted">{d.sub}</span>
                      </li>
                    ))}
                  </ul>
                </Panel>
              )}
              {!hasMain && <NothingPublished />}
            </DetailLayout>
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
          <Breadcrumbs items={sectionCrumbs('hearings', [congressCrumb('hearings', congress), [h.citation || `Jacket ${jacket}`, null]])} />
          <DetailHeader eyebrow={join(h.citation || 'Hearing', h.chamber, `${ordinal(congress)} Congress`)} title={h.title || `Hearing ${jacket}`} size="md" actions={<CopyLink />} />
          <FactList
            facts={[
              { k: 'Held', v: (h.dates || []).map((d) => day(d.date)).join(', ') },
              { k: 'Chamber', v: h.chamber },
              { k: 'Part', v: (h as { part?: string }).part },
              { k: 'Jacket', v: jacket },
            ]}
          />
          <DetailLayout
            aside={
              <>
                <LinkedRecords
                  groups={[
                    { section: 'Committees', items: committeeItems(h.committees) },
                    {
                      section: 'Meeting',
                      items: h.associatedMeeting ? [{ href: apiHref(h.associatedMeeting.url), label: withSub(`Event ${h.associatedMeeting.eventId}`, 'Committee meeting page') }] : [],
                    },
                  ]}
                />
                <SourceCard apiPath={`hearing/${congress}/${chamber}/${jacket}`} />
              </>
            }
          >
            <TextPanel title="Transcript" list={h.formats || []} />
          </DetailLayout>
        </>
      )}
    </Main>
  );
}
