'use client';

import Link from 'next/link';
import { BOUND_DAY_WORDS, CRS_WORDS, useBoundRecord, useCrsReport, useDailyRecord, useRequirement, type BoundPart, type CrsOther, type RecordSectionCard, type RecordSectionKey } from '@congress/core/browse/records';
import { linkCitations } from '@/lib/citations';
import { Empty, ErrorBox, Loading, Pill, SafeHtml } from '../../ui';
import { Breadcrumbs, CopyLink, DetailHeader, DetailLayout, FactList, OpenOn, Panel, PanelHead, SourceCard } from '../../page';
import { DetailLayout as Layout, Frame, LinkButton, RecordHero, RecordSection, SearchField, SegmentedControl, cx } from '@congress/ui';
import { VoteBody } from '../../views/votes/parts';
import { Main, SubList } from './shared';
import { GlanceFrame, HeroActions, PageEnd } from './pageParts';
import { factItems } from './recordParts';

// Record section detail pages: House requirements, CRS reports, daily and bound Congressional
// Record. Their data is @congress/core/browse/records.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export function RequirementView({ number, offset }: { number: number; offset: number }) {
  const { q, m, comms } = useRequirement({ number });
  return (
    <Main q={{ ...q, data: m }} msg="Loading requirement…" notFound="Requirement not found.">
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader eyebrow={m.eyebrow} status={m.active ? <Pill tone="law">Active</Pill> : <Pill>Inactive</Pill>} title={m.title} size="md" actions={<CopyLink />} />
          <FactList facts={factItems(m.facts)} />
          <DetailLayout aside={<SourceCard apiPath={m.apiPath} />}>
            <Panel padded={false} className="overflow-hidden">
              <div className="border-b border-line px-5 py-3.5 md:px-6">
                <PanelHead title="Matching communications" blurb="Newest first" />
              </div>
              <div className="px-1 pb-3 md:px-2">
                <SubList oldestFirst={comms.oldestFirst} cfg={comms.cfg} offset={offset} hrefFor={comms.hrefFor} deps={comms.deps} refresh={comms.refresh} empty={comms.empty} fetchPage={comms.fetchPage} />
              </div>
            </Panel>
          </DetailLayout>
        </>
      )}
    </Main>
  );
}

// ---------- CRS report ----------

// One of the other reports: its number, title and type, then its status and date.
function ReportRow({ report }: { report: CrsOther }) {
  const facts = [report.status, report.date].filter(Boolean);
  return (
    <li className="grid grid-cols-1 items-start gap-x-5 gap-y-1 border-t border-line py-4 tablet:grid-cols-[8.125rem_minmax(0,1fr)_9.375rem]">
      <span className="num text-muted">{report.number}</span>
      <span className="min-w-0 wrap-anywhere">
        <span className="block font-serif text-item">
          <Link href={report.href} className="-my-2.5 inline-block py-2.5 text-ink underline underline-offset-4">
            {report.title}
          </Link>
        </span>
        <span className="block text-muted">{report.type}</span>
      </span>
      {/* One line on a phone ("Active, Dec 30"), two beside the title from 700px. */}
      <span className="num flex flex-wrap tablet:flex-col">
        {facts.map((f, i) => (
          <span key={f} className={i ? 'text-muted' : undefined}>
            {f}
            {i < facts.length - 1 && <span className="tablet:hidden">,&nbsp;</span>}
          </span>
        ))}
      </span>
    </li>
  );
}

export function CrsView({ id }: { id: string }) {
  const { q, m, others, allHref } = useCrsReport({ id });
  return (
    <Main q={{ ...q, data: m }} msg={`Loading ${id}…`} notFound="Report not found.">
      {(m) => (
        <>
          <RecordHero number={m.band.number} title={m.title} status={m.band.status} actions={<HeroActions />} />
          <VoteBody>
            <Layout aside={<GlanceFrame facts={m.glance} />}>
              <RecordSection title={CRS_WORDS.read}>
                {m.read.length > 0 && (
                  <div className="flex flex-wrap gap-3">
                    {m.read.map((f, i) => (
                      <LinkButton key={f.url} variant={i ? 'secondary' : 'primary'} href={f.url} target="_blank" rel="noopener">
                        {f.label}
                      </LinkButton>
                    ))}
                  </div>
                )}
              </RecordSection>
              {m.nothing && <p className="m-0 text-muted">{CRS_WORDS.none}</p>}
              {m.summary && (
                <RecordSection title={CRS_WORDS.summary}>
                  <div className="min-w-0 wrap-anywhere">
                    {m.summaryHtml ? (
                      <SafeHtml html={m.summary} />
                    ) : (
                      <div className="summary">
                        <p>{m.summary}</p>
                      </div>
                    )}
                  </div>
                </RecordSection>
              )}
              {m.topics.length > 0 && (
                <RecordSection title={CRS_WORDS.topics}>
                  <ul className="m-0 flex list-none flex-col gap-2 p-0 wrap-anywhere">
                    {m.topics.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </RecordSection>
              )}
              {m.linked.map(
                (g) =>
                  g.items.length > 0 && (
                    <RecordSection key={g.section} title={g.section}>
                      <ul className="m-0 flex list-none flex-col border-b border-line p-0 wrap-anywhere">
                        {g.items.map((x, i) => (
                          <li key={i} className="border-t border-line py-3">
                            {x.href ? (
                              <Link href={x.href} className="-my-2.5 inline-flex min-h-11 items-center underline underline-offset-4">
                                {x.label}
                              </Link>
                            ) : (
                              x.label
                            )}
                            {x.sub && <span className="block text-muted">{x.sub}</span>}
                          </li>
                        ))}
                      </ul>
                    </RecordSection>
                  ),
              )}
              {others.length > 0 && (
                <RecordSection title={CRS_WORDS.others}>
                  <ul className="m-0 list-none border-b border-line p-0">
                    {others.map((r) => (
                      <ReportRow key={r.href} report={r} />
                    ))}
                  </ul>
                </RecordSection>
              )}
            </Layout>
            <PageEnd more={{ label: CRS_WORDS.all, href: allHref }} apiPath={m.apiPath} />
          </VoteBody>
        </>
      )}
    </Main>
  );
}

// ---------- Congressional Record ----------

// One card per section, with its page range and a bar sized against the longest section.
function SectionCards({ cards, onArticles }: { cards: RecordSectionCard[]; onArticles?: Partial<Record<RecordSectionKey, () => void>> }) {
  if (!cards.length) return null;
  return (
    <section aria-label="Sections" className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3">
      {cards.map((g) => {
        const go = g.key && onArticles?.[g.key];
        const linkCls = 'inline-flex min-h-11 items-center md:min-h-0';
        return (
          <div key={g.name} className="flex flex-col gap-2.5 rounded-card border border-line bg-surface px-4.5 py-4 shadow-card">
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="font-sans text-heading">{g.name}</h2>
              <span className="num ml-auto text-small text-muted">
                {g.range}
                {g.pages > 0 && ` · ${g.pages.toLocaleString()} page${g.pages === 1 ? '' : 's'}`}
              </span>
            </div>
            <span aria-hidden="true" className="flex h-2 rounded-tag bg-surface-2">
              <span className="rounded-tag" style={{ width: `${g.share * 100}%`, background: g.color }} />
            </span>
            <span className="flex flex-wrap gap-x-3 text-small">
              {go && (
                <a href="#articles" onClick={go} className={linkCls}>
                  Articles
                </a>
              )}
              {g.pdf.map((t) => (
                <a key={t.url} href={t.url} target="_blank" rel="noopener" className={linkCls}>
                  {t.label} ↗
                </a>
              ))}
              {g.text.map((t) => (
                <a key={t.url} href={t.url} target="_blank" rel="noopener" className={linkCls}>
                  {t.label} ↗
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
  const v = useDailyRecord({ volume, issue });
  const { q, m, articles } = v;
  return (
    <Main q={{ ...q, data: m }} msg="Loading Congressional Record…" notFound="Issue not found.">
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader
            eyebrow={m.eyebrow}
            title={m.title}
            sub={m.sub}
            actions={
              <nav aria-label="Issues" className="flex flex-wrap gap-2">
                {m.prevHref && <LinkButton href={m.prevHref}>Previous issue</LinkButton>}
                {m.nextHref && <LinkButton href={m.nextHref}>Next issue</LinkButton>}
                <OpenOn url={m.fullPdf} label="Full issue PDF" />
                {m.entire.map((x) => (
                  <LinkButton key={x.url} href={x.url} target="_blank" rel="noopener">
                    {x.label} ↗
                  </LinkButton>
                ))}
                <CopyLink />
              </nav>
            }
          />
          <SectionCards cards={m.sections} onArticles={Object.fromEntries(v.present.map((k) => [k, () => v.setSection(k)]))} />
          <Panel padded={false} id="articles" className="scroll-mt-4 overflow-hidden">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-line px-5 py-3.5">
              <PanelHead title="Articles" blurb={v.count} />
              {v.present.length > 1 && <SegmentedControl aria-label="Section" value={v.section} onChange={v.setSection} options={v.sectionOptions} />}
              {v.hasArticles && <SearchField className="ml-auto w-full max-w-xs" label="Filter" value={v.filter} onChange={v.setFilter} placeholder="Words in a title" />}
            </div>
            {articles.loading ? (
              <div className="p-5">
                <Loading />
              </div>
            ) : articles.error ? (
              <div className="p-5">
                <ErrorBox error={articles.error} />
              </div>
            ) : v.groups.length ? (
              v.groups.map((g, gi) => (
                <div key={gi} className="pt-1.5 pb-2.5">
                  <h3 className="px-5 pt-3 pb-1.5 font-sans text-label tracking-caps text-gold uppercase">{g.name}</h3>
                  <ul className="m-0 list-none p-0">
                    {g.rows.map((a, i) => (
                      <li key={i} className={`grid items-baseline gap-x-4 gap-y-0.5 border-t border-line px-5 py-2.5 text-control max-md:grid-cols-1 ${ARTICLE_COLS}`}>
                        <span>{linkCitations(a.title, m.congress, m.r.issueDate)}</span>
                        <span className="num text-muted">{a.pages}</span>
                        <span className="flex gap-2.5 text-small md:justify-end">
                          {a.links.map((x) => (
                            <a key={x.url} href={x.url} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center md:min-h-0">
                              {x.label} ↗
                            </a>
                          ))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            ) : (
              <div className="p-5">
                <Empty>{v.empty}</Empty>
              </div>
            )}
          </Panel>
          <div className="max-w-[380px]">
            <SourceCard apiPath={m.apiPath} />
          </div>
        </>
      )}
    </Main>
  );
}

// A part of the day: its pages, name and page count, then its files. The name opens the PDF
// when there is one, and is plain text otherwise.
function BoundRow({ part }: { part: BoundPart }) {
  // At least 44px to tap, without spreading the row.
  const link = 'inline-flex min-h-11 items-center';
  return (
    <li className="grid grid-cols-1 items-start gap-x-5 gap-y-1 border-t border-line py-4 tablet:grid-cols-[8.125rem_minmax(0,1fr)_9.375rem]">
      <span className="num text-muted">{part.range}</span>
      <span className="min-w-0 wrap-anywhere">
        <span className="block font-serif text-item">
          {part.href ? (
            <a href={part.href} target="_blank" rel="noopener" className={cx(link, '-my-2.5 underline underline-offset-4')}>
              {part.name}
            </a>
          ) : (
            part.name
          )}
        </span>
        <span className="num block text-muted">{part.count}</span>
      </span>
      <span className="flex flex-wrap items-baseline gap-x-4">
        {part.files.map((f) =>
          f.url ? (
            <a key={f.url} href={f.url} target="_blank" rel="noopener" className={cx(link, 'min-w-11 underline underline-offset-4 tablet:-my-2.5')}>
              {f.label}
            </a>
          ) : (
            <span key={f.label}>{f.label}</span>
          ),
        )}
      </span>
    </li>
  );
}

export function BoundRecordView({ year, month, day: dd }: { year: number; month: number; day: number }) {
  const { q, m, nearby, allHref } = useBoundRecord({ year, month, day: dd });
  return (
    <Main q={{ ...q, data: m }} msg="Loading bound Record…" notFound="No bound Record for that date.">
      {(m) => (
        <>
          <RecordHero number={m.band.number} title={m.title} status={m.band.status} actions={<HeroActions />} />
          <VoteBody>
            <Layout
              aside={
                <>
                  <GlanceFrame facts={m.glance} />
                  <Frame title={BOUND_DAY_WORDS.nearby}>
                    <ul className="m-0 list-none p-0">
                      {[...nearby, { label: BOUND_DAY_WORDS.all, href: allHref }].map((x) => (
                        <li key={x.href} className="border-t border-line py-0.5">
                          <Link href={x.href} className="inline-flex min-h-11 items-center text-accent underline underline-offset-4">
                            {x.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </Frame>
                </>
              }
            >
              <RecordSection title={BOUND_DAY_WORDS.holds}>
                {m.parts.length ? (
                  <ul className="m-0 list-none border-b border-line p-0">
                    {m.parts.map((p) => (
                      <BoundRow key={p.name} part={p} />
                    ))}
                  </ul>
                ) : (
                  <p className="m-0 text-muted">{m.empty}</p>
                )}
              </RecordSection>
            </Layout>
            <SourceCard apiPath={m.apiPath} />
          </VoteBody>
        </>
      )}
    </Main>
  );
}
