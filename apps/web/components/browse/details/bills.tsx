'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { amdtLabel, clip, day, join, lc, legLabel, ordinal, uniqBy } from '@congress/core/format';
import { amendmentHref, apiHref, legHref, memberHref } from '@congress/core/routes';
import { linkCitations } from '@/lib/citations';
import { ExtLinks, Pill } from '../../ui';
import { Breadcrumbs, CopyLink, DetailHeader, DetailLayout, FactList, LinkedRecords, OpenOn, Panel, PanelHead, SourceCard } from '../../page';
import type { VoteRef } from '../../votes';
import { amendmentOutcome, MemberCards } from '../common';
import { sub0, run, collectionCrumbs, Main, useAll, ActionsPanel, ListPanel, PanelState, RollCallsPanel, voteItems } from './shared';

// Bills section detail pages: amendments.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export function AmendmentView({ congress, type, number }: { congress: number; type: string; number: string }) {
  const arg = { congress, amendmentType: lc(type), amendmentNumber: number };
  const q = G.useGetAmendmentQuery(arg);
  const a = q.data?.amendment;
  const actions = useAll(
    (d, offset, limit) => run<G.GetAmendmentActionsApiResponse>(d, api.endpoints.getAmendmentActions.initiate({ ...arg, offset, limit }, sub0)),
    (r) => r.actions,
    [congress, type, number],
    !!a?.actions?.count,
  );
  const cosponsors = useAll(
    (d, offset, limit) => run<G.GetAmendmentCosponsorsApiResponse>(d, api.endpoints.getAmendmentCosponsors.initiate({ ...arg, offset, limit }, sub0)),
    (r) => r.cosponsors,
    [congress, type, number],
    !!a?.cosponsors?.count,
  );
  const amendments = useAll(
    (d, offset, limit) => run<G.GetAmendmentAmendmentsApiResponse>(d, api.endpoints.getAmendmentAmendments.initiate({ ...arg, offset, limit }, sub0)),
    (r) => r.amendments,
    [congress, type, number],
    !!a?.amendmentsToAmendment?.count,
  );
  const text = G.useGeAmendmentTextsQuery(arg, { skip: !a?.textVersions?.count });
  const refs = useMemo(() => {
    const out: VoteRef[] = [];
    for (const x of actions.data || [])
      for (const v of x.recordedVotes || [])
        if (v.rollNumber && v.sessionNumber)
          out.push({ chamber: v.chamber === 'Senate' ? 'Senate' : 'House', congress: v.congress ?? congress, session: v.sessionNumber, roll: v.rollNumber, label: x.text, date: x.actionDate });
    return uniqBy(out, (r) => `${r.chamber}-${r.session}-${r.roll}`);
  }, [actions.data, congress]);

  const name = amdtLabel(type, number);
  return (
    <Main q={{ ...q, data: a }} msg={`Loading ${name}…`} notFound="Amendment not found.">
      {(a) => {
        const target = (a.amendedBill || a.amendedAmendment || a.amendedTreaty) as { url?: string; congress?: number; type?: string; number?: unknown; treatyNumber?: unknown; title?: string } | undefined;
        const targetHref = target && (apiHref(target.url) || legHref(target.congress, target.type, target.number));
        const targetLabel = target && (a.amendedTreaty ? `Treaty Doc. ${target.congress}-${target.treatyNumber || target.number}` : legLabel(target.type, target.number));
        const sponsor = a.sponsors?.[0];
        const outcome = amendmentOutcome(a.latestAction?.text);
        const chamberPath = lc(type) === 'hamdt' ? 'house-amendment' : lc(type) === 'samdt' ? 'senate-amendment' : null;
        return (
          <>
            <Breadcrumbs items={collectionCrumbs('amendments', congress, name)} />
            <DetailHeader
              size="md"
              eyebrow={join(name, `${ordinal(congress)} Congress`, a.chamber)}
              status={outcome && <Pill tone={outcome[1]}>{outcome[0]}</Pill>}
              title={a.purpose || a.description || (target ? `Amendment to ${targetLabel}` : name)}
              sub={
                target && (
                  <>
                    Amends {targetHref ? <Link href={targetHref}>{targetLabel}</Link> : targetLabel}
                    {target.title ? ': ' + clip(target.title, 140) : ''}
                  </>
                )
              }
              actions={
                <>
                  {chamberPath && <OpenOn url={`https://www.congress.gov/amendment/${ordinal(congress)}-congress/${chamberPath}/${number}`} />}
                  <CopyLink />
                </>
              }
            />
            <FactList
              facts={[
                { k: 'Sponsor', v: sponsor && <Link href={memberHref(sponsor.bioguideId)}>{sponsor.fullName}</Link> },
                { k: 'Submitted', v: day(a.submittedDate) },
                { k: 'Proposed', v: day(a.proposedDate) },
                { k: 'Chamber', v: a.chamber },
                { k: 'Cosponsors', v: a.cosponsors?.count ? a.cosponsors.count.toLocaleString() : null },
              ]}
            />
            <DetailLayout
              aside={
                <>
                  <LinkedRecords
                    groups={[
                      { section: 'Amends', items: target ? [{ label: join(targetLabel, target.title && clip(target.title, 90)), href: targetHref }] : [] },
                      { section: 'Votes', items: voteItems(refs) },
                      { section: 'Sponsor', items: sponsor ? [{ label: sponsor.fullName, href: memberHref(sponsor.bioguideId) }] : [] },
                    ]}
                  />
                  <SourceCard apiPath={`amendment/${congress}/${lc(type)}/${number}`} />
                </>
              }
            >
              {a.purpose && a.description && a.purpose !== a.description && (
                <Panel className="flex flex-col gap-2.5">
                  <PanelHead title="Description" />
                  <p className="m-0 font-serif text-body-lg">{a.description}</p>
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
                  <PanelState state={cosponsors}>{() => <MemberCards list={cosponsors.data || []} />}</PanelState>
                </Panel>
              )}
              {!!a.amendmentsToAmendment?.count && (
                <ListPanel title="Amendments to this amendment">
                  <PanelState state={amendments}>
                    {() => (
                      <ul className="m-0 list-none p-0">
                        {(amendments.data || []).map((x) => (
                          <li key={`${x.type}-${x.number}`} className="flex flex-col gap-0.5 border-t border-surface-2 px-5 py-3 text-control first:border-t-0">
                            <Link href={amendmentHref(x.congress, x.type, x.number)} className="font-semibold">
                              {amdtLabel(x.type, x.number)}
                            </Link>
                            {(x.description || x.purpose) && <span>{x.description || x.purpose}</span>}
                            {x.latestAction?.text && <span className="text-small text-muted">{join(day(x.latestAction.actionDate), x.latestAction.text)}</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </PanelState>
                </ListPanel>
              )}
              {!!a.textVersions?.count && (
                <ListPanel title="Text">
                  <PanelState state={{ loading: text.isLoading, error: text.error }}>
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
              {!!a.actions?.count && <ActionsPanel state={actions} congress={congress} />}
            </DetailLayout>
          </>
        );
      }}
    </Main>
  );
}
