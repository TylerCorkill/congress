'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { REFRESH_FAILED } from '@congress/core/fetching';
import { useNomination, useTreaty } from '@congress/core/browse/senate';
import { Button, DetailLayout, Frame, LoadingRows, Notice, ProgressSteps, RecordHero, RecordSection, cx, type ProgressStep } from '@congress/ui';
import { SafeHtml } from '../../ui';
import { VoteBody } from '../../views/votes/parts';
import { Main, PanelState, RollCallsPanel } from './shared';
import { GlanceFrame, HeroActions, History, LinksFrame, PageEnd, linkGroups } from './pageParts';

// Senate section detail pages: nominations and treaties, record pages like a bill's, over
// `page` of useNomination and useTreaty. Routes mirror the congress.gov API path
// (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export function NominationView({ congress, id }: { congress: number; id: string }) {
  const { q, m, page, actions, positions, nominees, refs, failures, refresh } = useNomination({ congress, id });
  return (
    <Main q={{ ...q, data: page && m && { page, m } }} title={`Nomination PN${id}`} msg="Loading the nomination…" notFound="Nomination not found.">
      {({ page, m }) => {
        const several = (m.n.nominees || []).reduce((n, p) => n + Number(p.nomineeCount ?? 1), 0) > 1;
        return (
          <>
            <RecordHero number={page.number} title={page.title} status={page.status} actions={<HeroActions site={m.site} />} />
            <VoteBody>
              <DetailLayout
                aside={
                  <>
                    <GlanceFrame facts={page.facts} />
                    <LinksFrame title="Committees and hearings" groups={linkGroups(m.linked)} />
                    <Failures list={failures} />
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
                      {(keep) => <Nominees positions={nominees} onRetry={keep(positions.retry!)} />}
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

// The lists beside the page that did not load: the rest of the page stays.
function Failures({ list }: { list: ReturnType<typeof useNomination>['failures'] }) {
  return list.map((f) => (
    <Frame key={f.title} title={f.title}>
      {/* What was read before is listed elsewhere on the page. */}
      <PanelState state={{ loading: false, error: f.error, data: f.kept || undefined }} onRetry={f.retry}>
        {() => null}
      </PanelState>
    </Frame>
  ));
}

// The names under each position.
// A military list runs to thousands of names, and drawing 10,000 of them holds up the page for
// a fifth of a second on a fast computer and most of one on a slow phone: the first 100 come first.
const FIRST_NAMES = 100;

function Names({ people, cut }: { people: ReturnType<typeof useNomination>['nominees'][number]['people']; cut: boolean }) {
  const [all, setAll] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const shown = all ? people : people.slice(0, FIRST_NAMES);
  const total = `${cut ? 'the first ' : ''}${people.length.toLocaleString('en-US')}`;
  // The button goes away when pressed, so the focus moves on to the first name it adds.
  const showAll = () => {
    flushSync(() => setAll(true));
    (list.current!.children[FIRST_NAMES] as HTMLElement).focus();
  };
  return (
    <>
      {(cut || people.length > FIRST_NAMES) && (
        <p role="status" className="m-0 text-muted">
          Showing {shown.length.toLocaleString('en-US')} of {total} names
        </p>
      )}
      <ul ref={list} className="m-0 list-none columns-1 gap-x-12 p-0 tablet:columns-2">
        {shown.map((x, j) => (
          // focusable from code only, for "Show all"
          <li key={j} tabIndex={-1} className="break-inside-avoid border-b border-line py-2">
            <span className="block font-serif text-item">{x.name}</span>
            {(x.where || x.vice) && <span className="block text-small text-muted">{[x.where, x.vice].filter(Boolean).join(' · ')}</span>}
          </li>
        ))}
      </ul>
      {shown.length < people.length && (
        <p className="m-0">
          <Button variant="primary" onPress={showAll}>
            Show {cut ? '' : 'all '}{total}
          </Button>
        </p>
      )}
    </>
  );
}

function Nominees({ positions, onRetry }: { positions: ReturnType<typeof useNomination>['nominees']; onRetry: () => void }) {
  return (
    <div className="flex min-w-0 flex-col gap-8">
      {positions.map((p, i) => (
        <div key={i} className="flex min-w-0 flex-col gap-2 wrap-anywhere">
          <h3 className="m-0 font-sans text-body-strong">{p.title}</h3>
          {p.sub && <p className="m-0 text-small text-muted">{p.sub}</p>}
          {p.failed && (
            <Notice urgent title={p.people.length ? REFRESH_FAILED : undefined} action={<Button onPress={onRetry}>Try again</Button>}>
              The names could not be loaded.
            </Notice>
          )}
          {p.people.length ? <Names people={p.people} cut={p.cut} /> : !p.failed && <p className="m-0 text-muted">No names are listed.</p>}
        </div>
      ))}
    </div>
  );
}

// ---------- treaty ----------

export function TreatyView({ congress, number, suffix }: { congress: number; number: number; suffix?: string }) {
  const { q, m, page, actions, refs, failures, refresh } = useTreaty({ congress, number, suffix });
  return (
    <Main q={{ ...q, data: page && m && { page, m } }} title={`Treaty Document ${congress}-${number}${suffix ?? ''}`} msg="Loading the treaty…" notFound="Treaty not found.">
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
                    <LinksFrame title="Committees and documents" groups={linkGroups(m.linked)} />
                    <Failures list={failures} />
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
