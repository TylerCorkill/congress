'use client';

import { useState } from 'react';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { day, join, lc, legLabel, longDay, ordinal, safeUrl, uniqBy } from '@congress/core/format';
import { apiHref, legHref, withParams } from '@congress/core/routes';
import { linkCitations } from '@/lib/citations';
import { useDemoKey } from '@congress/core/store';
import { Empty, ErrorBox, ExtLinks, Loading, Pill, SafeHtml } from '../../ui';
import { Breadcrumbs, CopyLink, DetailHeader, DetailLayout, FactList, LinkedRecords, OpenOn, Panel, PanelHead, SourceCard } from '../../page';
import { RECORD_SECTIONS } from '../../charts/viz';
import { houseCommRows } from '../collections';
import { LinkButton, SearchField, SegmentedControl } from '@congress/ui';
import { sub0, run, Main, useAll, SubList } from './shared';
import { pageNum } from '../viz/record';
import { NothingPublished, sectionCrumbs, withSub } from './recordParts';

// Record section detail pages: House requirements, CRS reports, daily and bound Congressional Record.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export function RequirementView({ number, offset }: { number: number; offset: number }) {
  const q = G.useGetHouseRequirementByNumberQuery({ requirementNumber: number });
  const r = q.data?.houseRequirement;
  return (
    <Main q={{ ...q, data: r }} msg="Loading requirement…" notFound="Requirement not found.">
      {(r) => (
        <>
          <Breadcrumbs items={sectionCrumbs('requirements', [[`Requirement ${number}`, null]])} />
          <DetailHeader
            eyebrow={`House reporting requirement ${number}`}
            status={r.activeRecord ? <Pill tone="law">Active</Pill> : <Pill>Inactive</Pill>}
            title={r.nature || `Requirement ${number}`}
            size="md"
            actions={<CopyLink />}
          />
          <FactList
            facts={[
              { k: 'From', v: join(r.submittingOfficial, r.submittingAgency) },
              { k: 'Parent agency', v: r.parentAgency !== r.submittingAgency && r.parentAgency },
              { k: 'Frequency', v: r.frequency },
              { k: 'Legal authority', v: r.legalAuthority },
            ]}
          />
          <DetailLayout aside={<SourceCard apiPath={`house-requirement/${number}`} />}>
            <Panel padded={false} className="overflow-hidden">
              <div className="border-b border-line px-5 py-3.5 md:px-6">
                <PanelHead title="Matching communications" blurb="Newest first" />
              </div>
              <div className="px-1 pb-3 md:px-2">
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
              </div>
            </Panel>
          </DetailLayout>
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
        const isLaw = (x: { type?: string }) => /^pub|^priv/i.test(String(x.type));
        const formats = (r.formats || []).filter((f) => safeUrl(f.url));
        return (
          <>
            <Breadcrumbs items={sectionCrumbs('crs', [[id, null]])} />
            <DetailHeader
              eyebrow={`CRS ${r.contentType ? lc(r.contentType).replace(/s$/, '') : 'report'} ${id}`}
              status={r.status && r.status !== 'Active' && <Pill>{r.status}</Pill>}
              title={r.title}
              size="md"
              actions={<CopyLink />}
            />
            <FactList
              facts={[
                { k: 'Published', v: day(r.publishDate) },
                { k: 'Updated', v: day(r.updateDate) },
                { k: 'Version', v: (r as { currentVersion?: number }).currentVersion || r.version },
                { k: 'Authors', v: authors.join(', ') },
              ]}
            />
            <DetailLayout
              aside={
                <>
                  <LinkedRecords
                    groups={[
                      {
                        section: 'Related legislation',
                        items: related.filter((x) => !isLaw(x)).map((x) => ({ href: apiHref(x.URL) || legHref(x.congress, x.type, x.number), label: withSub(legLabel(x.type, x.number), x.title) })),
                      },
                      {
                        section: 'Laws',
                        items: related.filter(isLaw).map((x) => ({ label: withSub(`${/priv/i.test(String(x.type)) ? 'Private' : 'Public'} Law ${x.number}`, x.title) })),
                      },
                    ]}
                  />
                  <SourceCard apiPath={`crsreport/${id}`} />
                </>
              }
            >
              {formats.length > 0 && (
                <Panel className="flex flex-col gap-3.5">
                  <PanelHead title="Read" />
                  <ExtLinks list={formats} />
                </Panel>
              )}
              {r.summary && (
                <Panel className="flex flex-col gap-3.5">
                  <PanelHead title="Summary" />
                  {/<\w/.test(r.summary) ? (
                    <SafeHtml html={r.summary} />
                  ) : (
                    <div className="summary">
                      <p>{r.summary}</p>
                    </div>
                  )}
                </Panel>
              )}
              {!!r.topics?.length && (
                <Panel className="flex flex-col gap-3.5">
                  <PanelHead title="Topics" />
                  <div className="flex flex-wrap gap-1.5">
                    {r.topics.map((x, i) => (
                      <Pill key={i}>{x.topic}</Pill>
                    ))}
                  </div>
                </Panel>
              )}
              {!formats.length && !r.summary && !r.topics?.length && <NothingPublished />}
            </DetailLayout>
          </>
        );
      }}
    </Main>
  );
}

// ---------- Congressional Record ----------

type SectionKey = (typeof RECORD_SECTIONS)[number][0];
const sectionKey = (name: unknown): SectionKey | null => {
  const s = String(name || '');
  return /senate/i.test(s) ? 'senate' : /house/i.test(s) ? 'house' : /extension/i.test(s) ? 'ext' : /digest/i.test(s) ? 'digest' : null;
};
const SECTION_META = Object.fromEntries(RECORD_SECTIONS.map(([k, n, c]) => [k, { name: n, color: c }])) as Record<SectionKey, { name: string; color: string }>;
const SHORT: Record<SectionKey, string> = { senate: 'Senate', house: 'House', ext: 'Extensions', digest: 'Digest' };

type TextLink = { type?: string; url?: string; part?: string };
type SectionRow = { name?: string; startPage?: string | number; endPage?: string | number; text?: TextLink[] | null };
const isPdf = (t: TextLink) => /pdf/i.test(String(t.type));
const pageRange = (a?: string | number, b?: string | number) => (a ? `${a}${b && b !== a ? '–' + b : ''}` : '');

// One card per section (parts of a section merge), with its page range and a bar sized
// against the longest section.
function SectionCards({ rows, onArticles }: { rows: SectionRow[]; onArticles?: Partial<Record<SectionKey, () => void>> }) {
  const groups = new Map<string, { key: SectionKey | null; name: string; start?: string | number; end?: string | number; pages: number; links: TextLink[] }>();
  for (const s of rows) {
    const key = sectionKey(s.name);
    const id = key || String(s.name);
    const g = groups.get(id) || { key, name: key ? SECTION_META[key].name : String(s.name || 'Section'), start: s.startPage, end: s.endPage, pages: 0, links: [] };
    g.end = s.endPage ?? g.end;
    if (s.startPage && s.endPage) g.pages += Math.max(1, pageNum(s.endPage) - pageNum(s.startPage) + 1);
    g.links.push(...(s.text || []).filter((t) => safeUrl(t.url)));
    groups.set(id, g);
  }
  const list = [...groups.values()];
  if (!list.length) return null;
  const max = Math.max(1, ...list.map((g) => g.pages));
  return (
    <section aria-label="Sections" className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3">
      {list.map((g) => {
        const pdf = uniqBy(g.links.filter(isPdf), (t) => t.url);
        const text = uniqBy(g.links.filter((t) => !isPdf(t)), (t) => t.url);
        const go = g.key && onArticles?.[g.key];
        const linkCls = 'inline-flex min-h-11 items-center md:min-h-0';
        return (
          <div key={g.name} className="flex flex-col gap-2.5 rounded-card border border-line bg-surface px-4.5 py-4 shadow-card">
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="font-sans text-heading">{g.name}</h2>
              <span className="num ml-auto text-small text-muted">
                {pageRange(g.start, g.end)}
                {g.pages > 0 && ` · ${g.pages.toLocaleString()} page${g.pages === 1 ? '' : 's'}`}
              </span>
            </div>
            <span aria-hidden="true" className="flex h-2 rounded-tag bg-surface-2">
              <span className="rounded-tag" style={{ width: `${(g.pages / max) * 100}%`, background: g.key ? SECTION_META[g.key].color : 'var(--c-other)' }} />
            </span>
            <span className="flex flex-wrap gap-x-3 text-small">
              {go && (
                <a href="#articles" onClick={go} className={linkCls}>
                  Articles
                </a>
              )}
              {pdf.map((t, i) => (
                <a key={t.url} href={t.url} target="_blank" rel="noopener" className={linkCls}>
                  PDF{pdf.length > 1 ? ` ${i + 1}` : ''} ↗
                </a>
              ))}
              {text.map((t, i) => (
                <a key={t.url} href={t.url} target="_blank" rel="noopener" className={linkCls}>
                  Text{text.length > 1 ? ` ${i + 1}` : ''} ↗
                </a>
              ))}
            </span>
          </div>
        );
      })}
    </section>
  );
}

const ARTICLE_COLS = 'grid-cols-[minmax(0,1fr)_110px_90px]';

export function RecordView({ volume, issue }: { volume: number; issue: number }) {
  const demoKey = useDemoKey();
  const q = G.useGetDailyCongressionalRecordIssueQuery({ volumeNumber: volume, issueNumber: issue });
  // Only offer "Next issue" once it exists (the latest issue has none); in demo mode it's a plain link.
  const next = G.useGetDailyCongressionalRecordIssueQuery({ volumeNumber: volume, issueNumber: issue + 1 }, { skip: demoKey });
  const articles = useAll(
    (d, offset, limit) =>
      run<G.GetDailyCongressionalRecordIssueArticlesApiResponse>(d, api.endpoints.getDailyCongressionalRecordIssueArticles.initiate({ volumeNumber: volume, issueNumber: issue, offset, limit }, sub0)),
    (r) => r.articles,
    [volume, issue],
    true,
    4,
  );
  const [filter, setFilter] = useState('');
  const [section, setSection] = useState<'all' | SectionKey>('all');
  const r = q.data?.issue;
  return (
    <Main q={{ ...q, data: r }} msg="Loading Congressional Record…" notFound="Issue not found.">
      {(r) => {
        const full = r.fullIssue || {};
        const entire = (full.entireIssue || []).filter((x) => safeUrl(x.url));
        const fullPdf = entire.find(isPdf);
        const list = articles.data || [];
        const total = list.reduce((n, s) => n + (s.sectionArticles?.length || 0), 0);
        const present = RECORD_SECTIONS.map(([k]) => k).filter((k) => list.some((s) => sectionKey(s.name) === k && s.sectionArticles?.length));
        const needle = lc(filter).trim();
        const groups = list
          .filter((s) => section === 'all' || sectionKey(s.name) === section)
          .map((s) => ({ name: s.name, rows: (s.sectionArticles || []).filter((a) => !needle || lc(a.title).includes(needle)) }))
          .filter((g) => g.rows.length);
        const shown = groups.reduce((n, g) => n + g.rows.length, 0);
        const congress = Number(r.congress);
        const hasNext = demoKey || !!next.data?.issue;
        return (
          <>
            <Breadcrumbs items={sectionCrumbs('daily-record', [[`Volume ${volume}, Issue ${issue}`, null]])} />
            <DetailHeader
              eyebrow={`Congressional Record · Volume ${volume}, Issue ${issue}`}
              title={longDay(r.issueDate)}
              sub={r.congress ? `${ordinal(congress)} Congress, session ${r.sessionNumber}` : undefined}
              actions={
                <nav aria-label="Issues" className="flex flex-wrap gap-2">
                  {issue > 1 && <LinkButton href={`/daily-congressional-record/${volume}/${issue - 1}`}>Previous issue</LinkButton>}
                  {hasNext && <LinkButton href={`/daily-congressional-record/${volume}/${issue + 1}`}>Next issue</LinkButton>}
                  <OpenOn url={fullPdf?.url} label="Full issue PDF" />
                  {entire
                    .filter((x) => x !== fullPdf)
                    .map((x) => (
                      <LinkButton key={x.url} href={x.url} target="_blank" rel="noopener">
                        Entire issue ({join(x.type, x.part && `part ${x.part}`)}) ↗
                      </LinkButton>
                    ))}
                  <CopyLink />
                </nav>
              }
            />
            <SectionCards
              rows={full.sections || []}
              onArticles={Object.fromEntries(present.map((k) => [k, () => setSection(k)]))}
            />
            <Panel padded={false} id="articles" className="scroll-mt-4 overflow-hidden">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-line px-5 py-3.5">
                <PanelHead title="Articles" blurb={articles.loading ? undefined : needle || section !== 'all' ? `${shown.toLocaleString()} of ${total.toLocaleString()}` : total.toLocaleString()} />
                {present.length > 1 && (
                  <SegmentedControl
                    aria-label="Section"
                    value={section}
                    onChange={setSection}
                    options={[['all', 'All'], ...present.map((k) => [k, SHORT[k]] as [SectionKey, string])]}
                  />
                )}
                {list.length > 0 && <SearchField className="ml-auto w-full max-w-xs" label="Filter" value={filter} onChange={setFilter} placeholder="Words in a title" />}
              </div>
              {articles.loading ? (
                <div className="p-5">
                  <Loading />
                </div>
              ) : articles.error ? (
                <div className="p-5">
                  <ErrorBox error={articles.error} />
                </div>
              ) : groups.length ? (
                groups.map((g, gi) => (
                  <div key={gi} className="pt-1.5 pb-2.5">
                    <h3 className="px-5 pt-3 pb-1.5 font-sans text-label tracking-caps text-gold uppercase">{g.name}</h3>
                    <ul className="m-0 list-none p-0">
                      {g.rows.map((a, i) => {
                        const links = uniqBy((a.text || []).filter((x) => safeUrl(x.url)), (x) => x.url);
                        return (
                          <li key={i} className={`grid items-baseline gap-x-4 gap-y-0.5 border-t border-line px-5 py-2.5 text-control max-md:grid-cols-1 ${ARTICLE_COLS}`}>
                            <span>{linkCitations(String(a.title || '').replace(/;\s*Congressional Record Vol\..*$/i, ''), congress, r.issueDate)}</span>
                            <span className="num text-muted">{pageRange(a.startPage, a.endPage)}</span>
                            <span className="flex gap-2.5 text-small md:justify-end">
                              {links.map((x) => (
                                <a key={x.url} href={x.url} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center md:min-h-0">
                                  {isPdf(x) ? 'PDF' : 'Text'} ↗
                                </a>
                              ))}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))
              ) : (
                <div className="p-5">
                  <Empty>{list.length ? 'No articles match.' : 'No articles have been published for this issue.'}</Empty>
                </div>
              )}
            </Panel>
            <div className="max-w-[380px]">
              <SourceCard apiPath={`daily-congressional-record/${volume}/${issue}`} />
            </div>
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
          (r.sections || []).map((s) => ({ ...s, text: (s as { text?: TextLink[] }).text || (/digest/i.test(String(s.name)) ? r.dailyDigest?.text : null) })),
        );
        return (
          <>
            <Breadcrumbs items={sectionCrumbs('bound-record', [[longDay(first.date), null]])} />
            <DetailHeader
              eyebrow={`Bound Congressional Record · Volume ${first.volumeNumber}`}
              title={longDay(first.date)}
              sub={first.congress ? `${ordinal(Number(first.congress))} Congress, session ${first.sessionNumber}` : undefined}
              actions={<CopyLink />}
            />
            {sections.length ? <SectionCards rows={sections} /> : <NothingPublished what="No sections have been published for this day yet." />}
            <div className="max-w-[380px]">
              <SourceCard apiPath={`bound-congressional-record/${year}/${month}/${dd}`} />
            </div>
          </>
        );
      }}
    </Main>
  );
}
