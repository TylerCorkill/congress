'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useNomination, useTreaty } from '@congress/core/browse/senate';
import { Button, cx } from '@congress/ui';
import { Pill, SafeHtml } from '../../ui';
import { AsideCard, Breadcrumbs, CopyLink, DetailHeader, DetailLayout, FactList, LinkedRecords, OpenOn, Panel, PanelHead, ProgressStrip, SourceCard } from '../../page';
import { Main, ActionsPanel, ListPanel, PanelState, RollCallsPanel } from './shared';
import { factItems, linkedGroups } from './recordParts';

// Senate section detail pages: nominations and treaties (#4 NominationDetail, Treaty).
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export function NominationView({ congress, id }: { congress: number; id: string }) {
  const { q, m, actions, positions, nominees, refs, votesTitle, votesNote, refresh } = useNomination({ congress, id });
  return (
    <Main q={{ ...q, data: m }} msg={`Loading PN${id}…`} notFound="Nomination not found.">
      {({ n, ...m }) => {
        return (
          <>
            <Breadcrumbs items={m.crumbs} />
            <DetailHeader
              size="md"
              eyebrow={m.eyebrow}
              status={
                <>
                  <Pill tone={m.status.tone}>{m.status.label}</Pill>
                  {m.privileged && <Pill>Privileged</Pill>}
                </>
              }
              title={m.title}
              actions={
                <>
                  <OpenOn url={m.site} />
                  <CopyLink />
                </>
              }
            />
            <FactList facts={factItems(m.facts)} />
            {!actions.loading && <ProgressStrip label="Nomination progress" steps={m.steps} />}
            <DetailLayout
              aside={
                <>
                  <LinkedRecords groups={linkedGroups(m.linked)} />
                  <SourceCard apiPath={m.apiPath} />
                </>
              }
            >
              {!!n.nominees?.length && (
                <ListPanel title="Nominees">
                  <PanelState state={positions} onRetry={refresh}>
                    {() =>
                      nominees.map((p, i) => (
                        <div key={i} className="border-t border-line first:border-t-0">
                          <div className="flex flex-wrap items-baseline gap-x-3 bg-surface-2 px-5 py-2 text-small">
                            <b>{p.title}</b>
                            <span className="text-muted">{p.sub}</span>
                          </div>
                          {p.people.length ? (
                            <ul className="m-0 list-none p-0">
                              {p.people.map((x, j) => (
                                <li key={j} className="grid grid-cols-[minmax(0,1fr)_140px_minmax(0,200px)] gap-x-4 gap-y-0.5 border-t border-surface-2 px-5 py-3 text-control first:border-t-0 max-md:grid-cols-1">
                                  <strong>{x.name}</strong>
                                  <span className="text-muted">{x.where}</span>
                                  <span className="text-muted md:text-right">{x.vice}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="m-0 px-5 py-3 text-small text-muted">Named in the description above.</p>
                          )}
                        </div>
                      ))
                    }
                  </PanelState>
                </ListPanel>
              )}
              <RollCallsPanel title={votesTitle} refs={refs} loading={actions.loading} note={votesNote} />
              {!!n.actions?.count && <ActionsPanel state={actions} congress={congress} onRetry={refresh} />}
            </DetailLayout>
          </>
        );
      }}
    </Main>
  );
}

// ---------- treaty ----------

export function TreatyView({ congress, number, suffix }: { congress: number; number: number; suffix?: string }) {
  const { q, name, m, actions, refs, votesTitle, refresh } = useTreaty({ congress, number, suffix });
  return (
    <Main q={{ ...q, data: m }} msg={`Loading ${name}…`} notFound="Treaty not found.">
      {({ t, ...m }) => {
        return (
          <>
            <Breadcrumbs items={m.crumbs} />
            <DetailHeader
              size="md"
              eyebrow={m.eyebrow}
              status={<Pill tone={m.status.tone}>{m.status.label}</Pill>}
              title={m.title}
              sub={m.sub}
              actions={
                <>
                  <OpenOn url={m.site} />
                  <CopyLink />
                </>
              }
            />
            {m.parts.length > 0 && (
              <div role="group" aria-label="Treaty parts" className="flex flex-wrap items-center gap-2.5 text-control">
                <span className="text-muted">This treaty was split into parts:</span>
                {m.parts.map(({ key, label, href, current }) => (
                  <Link
                    key={key}
                    href={href}
                    aria-current={current ? 'page' : undefined}
                    className={cx(
                      'inline-flex min-h-11 items-center rounded-control border px-3 hover:no-underline md:min-h-0 md:py-1.5',
                      current ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line-strong bg-surface text-ink hover:bg-surface-2',
                    )}
                  >
                    {label}
                  </Link>
                ))}
              </div>
            )}
            <FactList facts={factItems(m.facts)} />
            {!actions.loading && <ProgressStrip label="Treaty progress" steps={m.steps} />}
            <DetailLayout
              aside={
                <>
                  <LinkedRecords groups={linkedGroups(m.linked)} />
                  {m.indexTerms.length > 0 && (
                    <AsideCard title="Index terms">
                      <div className="flex flex-wrap gap-1.5">
                        {m.indexTerms.map((x, i) => (
                          <Pill key={i}>{x}</Pill>
                        ))}
                      </div>
                    </AsideCard>
                  )}
                  <SourceCard apiPath={m.apiPath} />
                </>
              }
            >
              {m.formal && (
                <Panel className="flex flex-col gap-2.5">
                  <PanelHead title="Formal title" />
                  <p className="m-0 font-serif text-body-lg">{m.formal}</p>
                </Panel>
              )}
              {m.resolution && <ResolutionPanel html={m.resolution} long={m.resolutionLong} />}
              <RollCallsPanel title={votesTitle} refs={refs} loading={actions.loading} />
              {!!t.actions?.count && <ActionsPanel state={actions} congress={m.actionsCongress} onRetry={refresh} />}
            </DetailLayout>
          </>
        );
      }}
    </Main>
  );
}

// The resolution of ratification, folded to a few lines when it's long.
function ResolutionPanel({ html, long }: { html: string; long: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Panel className="flex flex-col gap-2.5">
      <PanelHead title="Resolution of ratification" />
      <div id="resolution" className={cx('border-l-[3px] border-surface-2 pl-4 font-serif', long && !open && 'max-h-40 overflow-hidden')}>
        <SafeHtml html={html} />
      </div>
      {long && (
        <Button variant="quiet" className="self-start" onPress={() => setOpen((o) => !o)} aria-expanded={open} aria-controls="resolution">
          {open ? 'Show less' : 'Show all'}
        </Button>
      )}
    </Panel>
  );
}
