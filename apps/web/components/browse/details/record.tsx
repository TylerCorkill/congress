'use client';

import { useState } from 'react';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { day, join, lc, legLabel, longDay, ordinal, safeUrl, uniqBy } from '@/lib/format';
import { apiHref, legHref, withParams } from '@/lib/routes';
import { DetailHead, Empty, ExtLinks, Fact, Grid, LinkCard, Loading, Pill, SafeHtml, Section, Stack } from '../../ui';
import { houseCommRows } from '../collections';
import { SearchField } from '@congress/ui';
import { sub0, run, BrowseCrumbs, Main, useAll, SectionsTable, SubList } from './shared';

// Record section detail pages: House requirements, CRS reports, daily and bound Congressional Record.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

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
