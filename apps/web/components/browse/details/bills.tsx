'use client';

import Link from 'next/link';
import { day } from '@congress/core/format';
import { useAmendment } from '@congress/core/browse/amendment';
import { linkCitations } from '@/lib/citations';
import { ExtLinks, Pill } from '../../ui';
import { Breadcrumbs, CopyLink, DetailHeader, DetailLayout, FactList, LinkedRecords, OpenOn, Panel, PanelHead, SourceCard } from '../../page';
import { MemberCards } from '../common';
import { Main, ActionsPanel, ListPanel, PanelState, RollCallsPanel } from './shared';
import { factItems, linkedGroups } from './recordParts';

// Bills section detail pages: amendments.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export function AmendmentView({ congress, type, number }: { congress: number; type: string; number: string }) {
  const { q, name, m, actions, cosponsors, amendments, amendmentItems, text, refs, refresh } = useAmendment({ congress, type, number });
  return (
    <Main q={{ ...q, data: m }} msg={`Loading ${name}…`} notFound="Amendment not found.">
      {({ a, target, outcome, ...m }) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader
            size="md"
            eyebrow={m.eyebrow}
            status={outcome && <Pill tone={outcome[1]}>{outcome[0]}</Pill>}
            title={m.title}
            sub={
              target && (
                <>
                  Amends {target.href ? <Link href={target.href}>{target.label}</Link> : target.label}
                  {target.title ? ': ' + target.title : ''}
                </>
              )
            }
            actions={
              <>
                {m.site && <OpenOn url={m.site} />}
                <CopyLink />
              </>
            }
          />
          <FactList facts={factItems(m.facts)} />
          <DetailLayout
            aside={
              <>
                <LinkedRecords groups={linkedGroups(m.linked)} />
                <SourceCard apiPath={m.apiPath} />
              </>
            }
          >
            {m.description && (
              <Panel className="flex flex-col gap-2.5">
                <PanelHead title="Description" />
                <p className="m-0 font-serif text-body-lg">{m.description}</p>
              </Panel>
            )}
            {a.latestAction && (
              <Panel className="flex flex-col gap-2.5">
                <PanelHead title="Latest action" />
                <p className="m-0 text-body">
                  <span className="num font-semibold">{day(a.latestAction.actionDate)}</span> · {linkCitations(a.latestAction.text, congress, a.latestAction.actionDate)}
                </p>
              </Panel>
            )}
            <RollCallsPanel title="Roll-call votes" refs={refs} loading={actions.loading} />
            {!!a.cosponsors?.count && (
              <Panel className="flex flex-col gap-3.5">
                <PanelHead title="Cosponsors" aside={<span className="num text-small text-muted">{a.cosponsors.count.toLocaleString()}</span>} />
                <PanelState state={cosponsors} onRetry={refresh}>{() => <MemberCards list={cosponsors.data || []} />}</PanelState>
              </Panel>
            )}
            {!!a.amendmentsToAmendment?.count && (
              <ListPanel title="Amendments to this amendment">
                <PanelState state={amendments} onRetry={refresh}>
                  {() => (
                    <ul className="m-0 list-none p-0">
                      {amendmentItems.map((x) => (
                        <li key={x.key} className="flex flex-col gap-0.5 border-t border-surface-2 px-5 py-3 text-control first:border-t-0">
                          <Link href={x.href} className="font-semibold">
                            {x.label}
                          </Link>
                          {x.text && <span>{x.text}</span>}
                          {x.latest && <span className="text-small text-muted">{x.latest}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </PanelState>
              </ListPanel>
            )}
            {!!a.textVersions?.count && (
              <ListPanel title="Text">
                <PanelState state={{ loading: text.isLoading, error: text.error }} onRetry={refresh}>
                  {() => (
                    <ul className="m-0 list-none p-0">
                      {(text.data?.textVersions || []).map((v, i) => (
                        <li key={i} className="flex flex-wrap items-center gap-3 border-t border-surface-2 px-5 py-3 text-control first:border-t-0">
                          <b>{v.type || 'Text'}</b>
                          <span className="num text-muted">{day(v.date)}</span>
                          <ExtLinks list={v.formats || []} />
                        </li>
                      ))}
                    </ul>
                  )}
                </PanelState>
              </ListPanel>
            )}
            {!!a.actions?.count && <ActionsPanel state={actions} congress={congress} onRetry={refresh} />}
          </DetailLayout>
        </>
      )}
    </Main>
  );
}
