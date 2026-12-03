'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { useAppDispatch } from '@congress/core/store';
import { allPages, useAsync } from '@congress/core/fetching';
import { day, join, ordinal, stripTags } from '@congress/core/format';
import { apiHref } from '@congress/core/routes';
import { senateVoteRefs } from '@congress/core/senateRefs';
import { Button, cx } from '@congress/ui';
import { Pill, SafeHtml } from '../../ui';
import { AsideCard, Breadcrumbs, CopyLink, DetailHeader, DetailLayout, FactList, LinkedRecords, OpenOn, Panel, PanelHead, ProgressStrip, SourceCard } from '../../page';
import { nominationStatus } from '../common';
import { treatyHref } from '../collections';
import { sub0, run, collectionCrumbs, Main, useAll, ActionsPanel, ListPanel, PanelState, RollCallsPanel, voteItems } from './shared';

// Senate section detail pages: nominations and treaties (#4 NominationDetail, Treaty).
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

const NOMINATION_STAGES: [string, (t: string) => boolean][] = [
  ['Received', () => true],
  ['In committee', (t) => /referred/i.test(t)],
  ['Hearing', (t) => /hearings? held/i.test(t)],
  ['Reported', (t) => /reported|placed on .*calendar|discharged/i.test(t)],
  ['Confirmed', (t) => /confirmed/i.test(t)],
];

// The earliest action date whose text passes a test.
const firstDate = (actions: { actionDate?: string; text?: string }[], test: (t: string) => boolean) =>
  actions
    .filter((a) => a.actionDate && test(a.text || ''))
    .map((a) => a.actionDate!)
    .sort()[0];

export function NominationView({ congress, id }: { congress: number; id: string }) {
  const arg = { congress, nominationNumber: id };
  const q = G.useGetNominationByCongressAndNumberQuery(arg);
  const n = q.data?.nomination;
  const actions = useAll(
    (d, offset, limit) => run<G.GetNominationActionsApiResponse>(d, api.endpoints.getNominationActions.initiate({ ...arg, offset, limit }, sub0)),
    (r) => r.actions,
    [congress, id],
    !!n?.actions?.count,
  );
  const committees = G.useGetNominationCommitteesQuery(arg, { skip: !n?.committees?.count });
  const hearings = G.useGetNominationHearingsQuery(arg, { skip: !n });
  const dispatch = useAppDispatch();
  const positions = useAsync(
    () =>
      Promise.all(
        (n?.nominees || []).map((p) =>
          allPages(
            (offset, limit) => run<G.GetNomineesForNominationPositionApiResponse>(dispatch, api.endpoints.getNomineesForNominationPosition.initiate({ ...arg, ordinal: Number(p.ordinal), offset, limit }, sub0)),
            (r) => r.nominees,
            { maxPages: 4 },
          ).then(
            (list) => ({ ...p, list }),
            () => ({ ...p, list: [] }),
          ),
        ),
      ),
    [congress, id, n?.nominees?.length],
    !!n?.nominees?.length,
  );
  const refs = useMemo(() => senateVoteRefs(actions.data || [], congress), [actions.data, congress]);

  return (
    <Main q={{ ...q, data: n }} msg={`Loading PN${id}…`} notFound="Nomination not found.">
      {(n) => {
        const [status, tone] = nominationStatus(n);
        const list = actions.data || [];
        const texts = list.map((a) => a.text || '').concat(n.latestAction?.text || []);
        const reached = NOMINATION_STAGES.map(([, test]) => texts.some(test));
        const last = reached.lastIndexOf(true);
        const halted = /withdraw|returned to the president|rejected|failed/i.test(n.latestAction?.text || '') ? status : null;
        const cmtes = committees.data?.committees || [];
        const hearingList = hearings.data?.hearings || [];
        return (
          <>
            <Breadcrumbs items={collectionCrumbs('nominations', congress, n.citation || `PN${id}`)} />
            <DetailHeader
              size="md"
              eyebrow={join(n.citation, `${ordinal(congress)} Congress`, n.nominationType?.isMilitary ? 'Military' : 'Civilian')}
              status={
                <>
                  <Pill tone={tone}>{status}</Pill>
                  {n.isPrivileged && <Pill>Privileged</Pill>}
                </>
              }
              title={n.description || n.citation}
              actions={
                <>
                  <OpenOn url={`https://www.congress.gov/nomination/${ordinal(congress)}-congress/${n.number}`} />
                  <CopyLink />
                </>
              }
            />
            <FactList
              facts={[
                { k: 'Received', v: day(n.receivedDate) },
                { k: 'Organization', v: n.nominees?.[0]?.organization },
                { k: 'Referred to', v: cmtes.map((c) => c.name).filter(Boolean).join(', ') },
                { k: 'Latest action', v: n.latestAction && join(day(n.latestAction.actionDate), status) },
                { k: 'Authority date', v: day(n.authorityDate) },
              ]}
            />
            {!actions.loading && (
              <ProgressStrip
                label="Nomination progress"
                steps={NOMINATION_STAGES.map(([name, test], i) => {
                  const stop = !!halted && i === last + 1;
                  return {
                    label: stop ? halted! : name,
                    date: i === 0 ? day(n.receivedDate) : i <= last ? day(firstDate(list, test)) : undefined,
                    done: i <= last,
                    final: name === 'Confirmed',
                    halted: stop,
                  };
                })}
              />
            )}
            <DetailLayout
              aside={
                <>
                  <LinkedRecords
                    groups={[
                      { section: 'Votes', items: voteItems(refs, (v) => (/cloture/i.test(v.label || '') ? 'cloture' : /confirm/i.test(v.label || '') ? 'confirmation' : '')) },
                      { section: 'Committees', items: cmtes.map((c) => ({ label: c.name, href: apiHref(c.url) })) },
                      {
                        section: 'Hearings',
                        items: hearingList.map((h) => {
                          const url = (h as { url?: string }).url;
                          return { label: join(h.citation || `Hearing ${h.number || h.jacketNumber || ''}`, day(h.date), h.partNumber && `part ${h.partNumber}`), href: url ? apiHref(url) : h.jacketNumber ? `/hearing/${congress}/senate/${h.jacketNumber}` : null };
                        }),
                      },
                    ]}
                  />
                  <SourceCard apiPath={`nomination/${congress}/${id}`} />
                </>
              }
            >
              {!!n.nominees?.length && (
                <ListPanel title="Nominees">
                  <PanelState state={positions}>
                    {() =>
                      (positions.data || []).map((p, i) => (
                        <div key={i} className="border-t border-line first:border-t-0">
                          <div className="flex flex-wrap items-baseline gap-x-3 bg-surface-2 px-5 py-2 text-small">
                            <b>{p.positionTitle || 'Position'}</b>
                            <span className="text-muted">{join(p.organization, Number(p.nomineeCount) > 1 && `${p.nomineeCount} nominees`)}</span>
                          </div>
                          {p.list.length ? (
                            <ul className="m-0 list-none p-0">
                              {p.list.map((x, j) => (
                                <li key={j} className="grid grid-cols-[minmax(0,1fr)_140px_minmax(0,200px)] gap-x-4 gap-y-0.5 border-t border-surface-2 px-5 py-3 text-control first:border-t-0 max-md:grid-cols-1">
                                  <strong>{[x.prefix, x.firstName, x.middleName, x.lastName, x.suffix].filter(Boolean).join(' ')}</strong>
                                  <span className="text-muted">{join(x.state, x.effectiveDate && `effective ${day(x.effectiveDate)}`)}</span>
                                  <span className="text-muted md:text-right">{x.predecessorName && `Vice ${x.predecessorName}`}</span>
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
              <RollCallsPanel
                title={refs.length > 1 ? 'Confirmation votes' : 'Confirmation vote'}
                refs={refs}
                loading={actions.loading}
                note='Found from "Record Vote Number" in the action text, then loaded from senate.gov.'
              />
              {!!n.actions?.count && <ActionsPanel state={actions} congress={congress} />}
            </DetailLayout>
          </>
        );
      }}
    </Main>
  );
}

// ---------- treaty ----------

type TreatyParts = { count?: number; urls?: string[] };
type RelatedDoc = { citation?: string; name?: string; title?: string; url?: string };

const TREATY_STAGES: [string, (t: string) => boolean][] = [
  ['In committee', (t) => /referred/i.test(t)],
  ['Reported', (t) => /reported/i.test(t)],
  ['Resolution agreed', (t) => /(ratification|resolution of advice and consent).*agreed to|agreed to.*resolution of (advice and consent|ratification)/i.test(t)],
];

export function TreatyView({ congress, number, suffix }: { congress: number; number: number; suffix?: string }) {
  // The whole document always loads: it lists the parts for the switcher.
  const main = G.useGetTreatyByCongressAndNumberQuery({ congress, treatyNumber: number });
  const part = G.useGetTreatyPartitionQuery({ congress, treatyNumber: number, treatySuffix: suffix || '' }, { skip: !suffix });
  const q = suffix ? part : main;
  const t = q.data?.treaty?.[0];
  const actions = useAll(
    (d, offset, limit) =>
      suffix
        ? run<G.GetTreatyPartitionActionsApiResponse>(d, api.endpoints.getTreatyPartitionActions.initiate({ congress, treatyNumber: number, treatySuffix: suffix, offset, limit }, sub0))
        : run<G.GetTreatyActionsApiResponse>(d, api.endpoints.getTreatyActions.initiate({ congress, treatyNumber: number, offset, limit }, sub0)),
    (r) => r.actions,
    [congress, number, suffix],
    !!t?.actions?.count,
  );
  const committees = G.useGetTreatyCommitteesQuery({ congress, treatyNumber: number }, { skip: !t });
  const refs = useMemo(() => senateVoteRefs(actions.data || [], t?.congressConsidered || congress), [actions.data, t?.congressConsidered, congress]);
  const name = `Treaty Doc. ${congress}-${number}${suffix || ''}`;
  const parts = ((main.data?.treaty?.[0]?.parts as TreatyParts | undefined)?.urls || [])
    .map((u) => String(u).match(/treaty\/\d+\/\d+\/([A-Za-z]+)/)?.[1])
    .filter((s): s is string => !!s);

  return (
    <Main q={{ ...q, data: t }} msg={`Loading ${name}…`} notFound="Treaty not found.">
      {(t) => {
        const short = t.titles?.find((x) => /short/i.test(String(x.titleType)))?.title;
        const formal = t.titles?.find((x) => /formal/i.test(String(x.titleType)))?.title;
        const list = actions.data || [];
        const reached = TREATY_STAGES.map(([, test]) => list.some((a) => test(a.text || '')));
        const latest = [...list].sort((a, b) => String(b.actionDate).localeCompare(String(a.actionDate)))[0]?.text || '';
        const halted = /withdrawn|returned to the president/i.test(latest);
        const last = t.inForceDate ? TREATY_STAGES.length : reached.lastIndexOf(true);
        const status: [string, 'law' | 'passed' | 'bad' | 'neutral'] = t.inForceDate
          ? ['In force', 'law']
          : halted
            ? [/returned/i.test(latest) ? 'Returned' : 'Withdrawn', 'bad']
            : last >= 2
              ? ['Ratification agreed', 'passed']
              : last >= 1
                ? ['Reported', 'passed']
                : ['In committee', 'neutral'];
        const parties = (t.countriesParties || []).map((x) => x.name).filter(Boolean).join(', ');
        const docs = (t.relatedDocs || []) as RelatedDoc[];
        const isReport = (d: RelatedDoc) => /committee-report/.test(String(d.url));
        const docItem = (d: RelatedDoc) => ({ label: join(d.citation || d.name || 'Document', d.title), href: apiHref(d.url) });
        return (
          <>
            <Breadcrumbs items={collectionCrumbs('treaties', congress, name)} />
            <DetailHeader
              size="md"
              eyebrow={join(name, t.transmittedDate && `Transmitted ${day(t.transmittedDate)}`)}
              status={<Pill tone={status[1]}>{status[0]}</Pill>}
              title={short || formal || t.topic || name}
              sub={join(parties && `Parties: ${parties}`, t.topic && `Topic: ${t.topic}`)}
              actions={
                <>
                  <OpenOn url={`https://www.congress.gov/treaty-document/${ordinal(congress)}-congress/${number}`} />
                  <CopyLink />
                </>
              }
            />
            {parts.length > 0 && (
              <div role="group" aria-label="Treaty parts" className="flex flex-wrap items-center gap-2.5 text-control">
                <span className="text-muted">This treaty was split into parts:</span>
                {[['', 'Whole document'], ...parts.map((p) => [p, `Part ${p}`])].map(([p, label]) => {
                  const current = (suffix || '') === p;
                  return (
                    <Link
                      key={p}
                      href={treatyHref(congress, number, p)}
                      aria-current={current ? 'page' : undefined}
                      className={cx(
                        'inline-flex min-h-11 items-center rounded-control border px-3 hover:no-underline md:min-h-0 md:py-1.5',
                        current ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-line-strong bg-surface text-ink hover:bg-surface-2',
                      )}
                    >
                      {label}
                    </Link>
                  );
                })}
              </div>
            )}
            <FactList
              facts={[
                { k: 'Transmitted', v: day(t.transmittedDate) },
                { k: 'Considered in', v: t.congressConsidered && `${ordinal(t.congressConsidered)} Congress` },
                { k: 'In force', v: day(t.inForceDate) },
                { k: 'Former number', v: t.oldNumberDisplayName },
              ]}
            />
            {!actions.loading && (
              <ProgressStrip
                label="Treaty progress"
                steps={[
                  { label: 'Transmitted', date: day(t.transmittedDate), done: true },
                  ...TREATY_STAGES.map(([label, test], i) => ({
                    label,
                    date: i <= last ? day(firstDate(list, test)) : undefined,
                    done: i <= last,
                    halted: halted && i === last + 1,
                  })),
                  { label: 'In force', date: day(t.inForceDate), done: !!t.inForceDate, final: true },
                ]}
              />
            )}
            <DetailLayout
              aside={
                <>
                  <LinkedRecords
                    groups={[
                      { section: 'Votes', items: voteItems(refs) },
                      { section: 'Committees', items: (committees.data?.treatyCommittees || []).map((c) => ({ label: c.name, href: apiHref(c.url) })) },
                      { section: 'Reports', items: docs.filter(isReport).map(docItem) },
                      { section: 'Related documents', items: docs.filter((d) => !isReport(d)).map(docItem) },
                    ]}
                  />
                  {!!t.indexTerms?.length && (
                    <AsideCard title="Index terms">
                      <div className="flex flex-wrap gap-1.5">
                        {t.indexTerms.map((x, i) => (
                          <Pill key={i}>{x.name}</Pill>
                        ))}
                      </div>
                    </AsideCard>
                  )}
                  <SourceCard apiPath={`treaty/${congress}/${number}${suffix ? '/' + suffix : ''}`} />
                </>
              }
            >
              {formal && formal !== short && (
                <Panel className="flex flex-col gap-2.5">
                  <PanelHead title="Formal title" />
                  <p className="m-0 font-serif text-body-lg">{formal}</p>
                </Panel>
              )}
              {t.resolutionText && <ResolutionPanel html={t.resolutionText} />}
              <RollCallsPanel title={refs.length > 1 ? 'Votes' : 'Vote'} refs={refs} loading={actions.loading} />
              {!!t.actions?.count && <ActionsPanel state={actions} congress={t.congressConsidered || congress} />}
            </DetailLayout>
          </>
        );
      }}
    </Main>
  );
}

// The resolution of ratification, folded to a few lines when it's long.
function ResolutionPanel({ html }: { html: string }) {
  const long = stripTags(html).length > 600;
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
