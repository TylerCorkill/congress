'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { RecordGroup } from '@congress/core/browse/details';
import { useNomination, useTreaty } from '@congress/core/browse/senate';
import { Button, DetailLayout, Frame, LoadingRows, Notice, ProgressSteps, RecordHero, RecordSection, cx, type ProgressStep } from '@congress/ui';
import { SafeHtml } from '../../ui';
import { VoteBody } from '../../views/votes/parts';
import { Main, PanelState, RollCallsPanel } from './shared';
import { GlanceFrame, HeroActions, History, PageEnd } from './pageParts';

// Senate section detail pages: nominations and treaties, record pages like a bill's, over
// `page` of useNomination and useTreaty. Routes mirror the congress.gov API path
// (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export function NominationView({ congress, id }: { congress: number; id: string }) {
  const { q, m, page, actions, positions, nominees, refs, refresh } = useNomination({ congress, id });
  return (
    <Main q={{ ...q, data: page && m && { page, m } }} msg={`Loading PN${id}…`} notFound="Nomination not found.">
      {({ page, m }) => {
        const several = (m.n.nominees || []).reduce((n, p) => n + Number(p.nomineeCount ?? 1), 0) > 1;
        const groups = m.linked.filter((g) => g.section !== 'Votes');
        return (
          <>
            <RecordHero number={page.number} title={page.title} status={page.status} actions={<HeroActions site={m.site} />} />
            <VoteBody>
              <DetailLayout
                aside={
                  <>
                    <GlanceFrame facts={page.facts} />
                    <LinkFrame title="Committees and hearings" groups={groups} />
                  </>
                }
              >
                <Progress loading={actions.loading} steps={page.steps} label="Nomination progress" />
                {page.position && (
                  <RecordSection title="The position">
                    <p className="m-0 max-w-[38em] font-serif text-reading wrap-anywhere">{page.position}</p>
                  </RecordSection>
                )}
                {(page.showNominees || several) && (
                  <RecordSection title="Nominees">
                    <PanelState state={positions} onRetry={refresh}>
                      {() => <Nominees positions={nominees} onRetry={refresh} />}
                    </PanelState>
                  </RecordSection>
                )}
                <RollCallsPanel title="The vote" refs={refs} loading={actions.loading} />
                <History title="What the Senate did" state={actions} history={page.history} congress={congress} onRetry={refresh} />
              </DetailLayout>
              <PageEnd more={page.more} apiPath={m.apiPath} />
            </VoteBody>
          </>
        );
      }}
    </Main>
  );
}

function Progress({ loading, steps, label }: { loading: boolean; steps: ProgressStep[]; label: string }) {
  return <RecordSection title="Progress">{loading ? <LoadingRows label="Loading progress" /> : <ProgressSteps steps={steps} aria-label={label} />}</RecordSection>;
}

// The names under each position.
function Nominees({ positions, onRetry }: { positions: ReturnType<typeof useNomination>['nominees']; onRetry: () => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-8">
      {positions.map((p, i) => (
        <div key={i} className="flex min-w-0 flex-col gap-2 wrap-anywhere">
          <h3 className="m-0 font-sans text-body-strong">{p.title}</h3>
          {p.sub && <p className="m-0 text-small text-muted">{p.sub}</p>}
          {p.failed ? (
            <Notice urgent action={<Button onPress={onRetry}>Try again</Button>}>
              The names could not be loaded.
            </Notice>
          ) : p.people.length ? (
            <ul className="m-0 list-none columns-1 gap-x-12 p-0 tablet:columns-2">
              {p.people.map((x, j) => (
                <li key={j} className="break-inside-avoid border-b border-line py-2">
                  <span className="block font-serif text-item">{x.name}</span>
                  {(x.where || x.vice) && <span className="block text-small text-muted">{[x.where, x.vice].filter(Boolean).join(' · ')}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-muted">No names are listed.</p>
          )}
        </div>
      ))}
    </div>
  );
}

// Linked records in a frame, grouped; nothing while every group is empty.
function LinkFrame({ title, groups }: { title: string; groups: RecordGroup[] }) {
  const shown = groups.filter((g) => g.items.length);
  if (!shown.length) return null;
  return (
    <Frame title={title}>
      {shown.map((g) => (
        <div key={g.section} className="border-t border-line py-3">
          <h3 className="m-0 pb-1 font-sans text-small font-normal text-muted">{g.section}</h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0 wrap-anywhere">
            {g.items.map((it, i) => (
              <li key={i}>
                {it.href ? (
                  <Link href={it.href} className="underline underline-offset-4">
                    {it.label}
                  </Link>
                ) : (
                  it.label
                )}
                {it.sub && <span className="block text-small text-muted">{it.sub}</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Frame>
  );
}

// ---------- treaty ----------

export function TreatyView({ congress, number, suffix }: { congress: number; number: number; suffix?: string }) {
  const { q, name, m, page, actions, refs, refresh } = useTreaty({ congress, number, suffix });
  return (
    <Main q={{ ...q, data: page && m && { page, m } }} msg={`Loading ${name}…`} notFound="Treaty not found.">
      {({ page, m }) => {
        const terms = m.indexTerms.filter(Boolean);
        return (
          <>
            <RecordHero number={page.number} title={page.title} status={page.status} actions={<HeroActions site={m.site} />} />
            <VoteBody>
              <Parts parts={m.parts} />
              <DetailLayout
                aside={
                  <>
                    <GlanceFrame facts={page.facts} />
                    <LinkFrame title="Committees and documents" groups={m.linked.filter((g) => g.section !== 'Votes')} />
                  </>
                }
              >
                <Progress loading={actions.loading} steps={page.steps} label="Treaty progress" />
                {m.formal && (
                  <RecordSection title="Formal title">
                    <p className="m-0 max-w-[38em] font-serif text-reading wrap-anywhere">{m.formal}</p>
                  </RecordSection>
                )}
                {m.resolution && <Resolution html={m.resolution} long={m.resolutionLong} />}
                <RollCallsPanel title="The vote" refs={refs} loading={actions.loading} />
                <History title="What the Senate did" state={actions} history={page.history} congress={m.actionsCongress} onRetry={refresh} />
                {terms.length > 0 && (
                  <RecordSection title="Index terms">
                    <ul className="m-0 list-none p-0">
                      {terms.map((x, i) => (
                        <li key={i}>{x}</li>
                      ))}
                    </ul>
                  </RecordSection>
                )}
              </DetailLayout>
              <PageEnd more={page.more} apiPath={m.apiPath} />
            </VoteBody>
          </>
        );
      }}
    </Main>
  );
}

// The whole document and each part, the one shown marked.
function Parts({ parts }: { parts: { key: string; label: string; href: string; current: boolean }[] }) {
  if (!parts.length) return null;
  return (
    <nav aria-label="Treaty parts" className="flex flex-wrap items-center gap-x-6 gap-y-1">
      <span className="text-muted">This treaty was split into parts:</span>
      {parts.map(({ key, label, href, current }) => (
        <Link
          key={key}
          href={href}
          aria-current={current ? 'page' : undefined}
          className={cx(
            'inline-flex min-h-11 items-center border-b-3 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent',
            current ? 'border-accent font-bold text-ink' : 'border-transparent underline underline-offset-4',
          )}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}

// The resolution of ratification, folded to a few lines when it's long.
function Resolution({ html, long }: { html: string; long: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <RecordSection title="Resolution of ratification">
      <div id="resolution" className={cx('min-w-0 font-serif wrap-anywhere', long && !open && 'max-h-40 overflow-hidden')}>
        <SafeHtml html={html} />
      </div>
      {long && (
        <Button variant="quiet" className="-mx-2 self-start" onPress={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="resolution">
          {open ? 'Show less' : 'Show all'}
        </Button>
      )}
    </RecordSection>
  );
}
