'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { flushSync } from 'react-dom';
import { useSubList } from '@congress/core/browse/details';
import { BOUND_DAY_WORDS, CRS_WORDS, DAILY_WORDS, REQUIREMENT_WORDS, requirementRecords, useBoundRecord, useCrsReport, useDailyRecord, useRequirement, type BoundPart, type CrsOther, type DailyArticle } from '@congress/core/browse/records';
import { toError } from '@congress/core/fetching';
import { useDemoKey } from '@congress/core/store';
import { linkCitations } from '@/lib/citations';
import { SafeHtml } from '../../ui';
import { CopyLink, SourceCard } from '../../page';
import { DetailLayout as Layout, Button, Frame, LinkButton, LoadingRows, Notice, Pager, RecordHero, RecordList, RecordSection, RadioGroup, SearchField, StatTiles, cx } from '@congress/ui';
import { VoteBody } from '../../views/votes/parts';
import { Main } from './shared';
import { GlanceFrame, HeroActions, PageEnd } from './pageParts';

// Record section detail pages: House requirements, CRS reports, daily and bound Congressional
// Record. Their data is @congress/core/browse/records.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

// One page of the matched communications, newest first: the API lists them oldest first, so
// the list is paged back from the end.
function Matched({ comms, offset, onRetry }: { comms: ReturnType<typeof useRequirement>['comms']; offset: number; onRetry: () => void }) {
  const demoKey = useDemoKey();
  const { q, items, details, total, pageSize } = useSubList({ ...comms, offset });
  if (q.loading) return <LoadingRows label="Loading communications" />;
  if (q.error)
    return (
      <Notice urgent action={<Button onPress={onRetry}>Try again</Button>}>
        {toError(q.error).message}
      </Notice>
    );
  return (
    <>
      {items.length ? (
        <RecordList records={requirementRecords(items, comms.cfg, details, demoKey)} />
      ) : (
        <p className="m-0 text-muted">{total ? REQUIREMENT_WORDS.past : comms.empty}</p>
      )}
      <Pager offset={offset} size={pageSize} total={total} hrefFor={comms.hrefFor} labels={REQUIREMENT_WORDS.pager} />
    </>
  );
}

export function RequirementView({ number, offset }: { number: number; offset: number }) {
  const { q, m, comms, allHref, refresh } = useRequirement({ number });
  return (
    <Main q={{ ...q, data: m }} title={`Requirement ${number}`} msg="Loading requirement…" notFound="Requirement not found.">
      {(m) => (
        <>
          <RecordHero number={m.band.number} title={m.title} status={m.band.status} actions={<HeroActions />} />
          <VoteBody>
            <Layout aside={<GlanceFrame facts={m.glance} />}>
              <RecordSection title={REQUIREMENT_WORDS.list}>
                <Matched comms={comms} offset={offset} onRetry={refresh} />
                <p className="m-0">
                  <Link href={allHref} className="inline-flex min-h-11 items-center underline underline-offset-4">
                    {REQUIREMENT_WORDS.all}
                  </Link>
                </p>
              </RecordSection>
            </Layout>
            <SourceCard apiPath={m.apiPath} />
          </VoteBody>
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
    <Main q={{ ...q, data: m }} title={id} msg={`Loading ${id}…`} notFound="Report not found.">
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

const ARTICLE_COLS = 'tablet:grid-cols-[8.125rem_minmax(0,1fr)_9.375rem] desktop:grid-cols-[150px_minmax(0,1fr)_190px_120px]';
const underlined = 'underline underline-offset-4';

// A record's files: "PDF" and "Text", each said with what it opens.
function Files({ links, of, className }: { links: { url: string; label: string }[]; of: string; className?: string }) {
  return (
    <span className={cx('flex flex-wrap gap-x-4', className)}>
      {links.map((x) => (
        <a key={x.url} href={x.url} target="_blank" rel="noopener" aria-label={`${x.label}, ${of}`} className={cx('-my-2.5 inline-flex min-h-11 min-w-11 items-center', underlined)}>
          {x.label}
        </a>
      ))}
    </span>
  );
}

// One article: its page, title (with its bill numbers linked), part and files.
function ArticleRow({ article: a, congress, date }: { article: DailyArticle; congress: number; date?: string }) {
  return (
    // focusable from code only: "Show all" hands the focus to the first row it adds
    <li tabIndex={-1} className={cx('grid grid-cols-1 items-start gap-x-5 gap-y-1 border-t border-line py-4', ARTICLE_COLS)}>
      <span className="num min-w-0 text-muted wrap-anywhere">{a.page}</span>
      <span className="min-w-0 font-serif text-item wrap-anywhere [&_a]:underline [&_a]:underline-offset-4">{linkCitations(a.title, congress, date)}</span>
      <div className="flex min-w-0 flex-col gap-y-3 desktop:contents">
        <span className="min-w-0 wrap-anywhere">{a.part}</span>
        <Files links={a.links} of={a.title} className="desktop:justify-end" />
      </div>
    </li>
  );
}

export function RecordView({ volume, issue }: { volume: number; issue: number }) {
  const v = useDailyRecord({ volume, issue });
  const { q, m, articles } = v;
  const list = useRef<HTMLUListElement>(null);
  // The button goes away when pressed, so the focus moves on to the first article it adds.
  const showAll = () => {
    const shown = v.rows.length;
    flushSync(v.showAll);
    (list.current?.children[shown] as HTMLElement | undefined)?.focus();
  };
  return (
    <Main q={{ ...q, data: m }} title={`Volume ${volume}, No. ${issue}`} msg="Loading Congressional Record…" notFound="Issue not found.">
      {(m) => (
        <>
          <RecordHero
            number={m.volumeLine}
            title={m.title}
            status={m.sentence || undefined}
            actions={
              <>
                {m.prevHref && <LinkButton href={m.prevHref}>{DAILY_WORDS.prev}</LinkButton>}
                {m.nextHref && <LinkButton href={m.nextHref}>{DAILY_WORDS.next}</LinkButton>}
                <CopyLink />
              </>
            }
          />
          <VoteBody>
            <StatTiles items={m.tiles} />
            {m.fullPdf && (
              <p className="m-0">
                <LinkButton variant="primary" href={m.fullPdf} target="_blank" rel="noopener">
                  {DAILY_WORDS.open}
                </LinkButton>
              </p>
            )}
            <RecordSection title={DAILY_WORDS.articles}>
              {articles.loading ? (
                <LoadingRows label="Loading articles…" />
              ) : articles.error ? (
                <Notice urgent action={<Button onPress={v.retry}>Try again</Button>}>
                  {toError(articles.error).message}
                </Notice>
              ) : !v.hasArticles ? (
                <Notice>{DAILY_WORDS.none}</Notice>
              ) : (
                <div className="flex min-w-0 flex-col gap-5">
                  <div className="flex flex-col gap-x-12 gap-y-4 desktop:flex-row desktop:items-end">
                    <SearchField className="w-full max-w-75" label={DAILY_WORDS.search} value={v.filter} onChange={v.setFilter} />
                    {v.present.length > 1 && <RadioGroup label={DAILY_WORDS.section} value={v.section} onChange={v.setSection} options={v.choices} />}
                  </div>
                  <p role="status" className="m-0 text-muted">
                    {v.line}
                  </p>
                  {v.cutNote && <p className="m-0 text-muted">{v.cutNote}</p>}
                  {v.rows.length > 0 && (
                    <ul ref={list} aria-label={DAILY_WORDS.articles} className="m-0 list-none border-b border-line p-0">
                      {v.rows.map((a, i) => (
                        <ArticleRow key={i} article={a} congress={m.congress} date={m.r.issueDate} />
                      ))}
                    </ul>
                  )}
                  {v.moreLabel && (
                    <p className="m-0">
                      <Button variant="primary" onPress={showAll}>
                        {v.moreLabel}
                      </Button>
                    </p>
                  )}
                </div>
              )}
            </RecordSection>
            {m.files.length > 0 && (
              <RecordSection title={DAILY_WORDS.files}>
                <ul className="m-0 list-none border-b border-line p-0">
                  {m.files.map((f) => (
                    <li key={f.name} className="grid grid-cols-1 gap-x-5 gap-y-3 border-t border-line py-4 tablet:grid-cols-[18rem_minmax(0,1fr)]">
                      <span className="min-w-0 font-serif text-item wrap-anywhere">{f.name}</span>
                      <Files links={f.links} of={f.name} className="items-center" />
                    </li>
                  ))}
                </ul>
              </RecordSection>
            )}
            <div className="max-w-[380px]">
              <SourceCard apiPath={m.apiPath} />
            </div>
          </VoteBody>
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
    <Main q={{ ...q, data: m }} title="Bound Record" msg="Loading bound Record…" notFound="No bound Record for that date.">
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
