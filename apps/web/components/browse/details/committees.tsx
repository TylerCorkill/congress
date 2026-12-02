'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { dateTime, day, join, lc, legLabel, ordinal, safeUrl } from '@/lib/format';
import { apiHref, legHref, withParams } from '@/lib/routes';
import { DetailHead, ExtLink, ExtLinks, Fact, Grid, LinkCard, Pill, Section, Stack } from '../../ui';
import { houseCommRows, nominationRows, reportRows, senateCommRows } from '../collections';
import { Tab, TabList, TabPanel, Tabs } from '@congress/ui';
import { CommitteeCards, LegCards, MeetingStatusPill, type RowConfig } from '../common';
import { sub0, run, type Chamber, BrowseCrumbs, Main, SubList } from './shared';

// Committees section detail pages: committees, reports, prints, meetings, hearings.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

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
