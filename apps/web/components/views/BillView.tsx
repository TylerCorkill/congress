'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { congressApi, useGetBillCommitteesQuery, useGetBillQuery, useGetBillRelatedBillsQuery } from '@congress/api/generated';
import type { BillAction, BillDetail } from '@congress/api/types';
import { Tab, TabList, TabPanel, Tabs } from '@congress/ui';
import { useAppDispatch, useDemoKey } from '@congress/core/store';
import { allPages, useAsync } from '@congress/core/fetching';
import { day, label, ordinal, type BillType } from '@congress/core/format';
import { apiHref, billHref, voteHref, withParams } from '@congress/core/routes';
import { milestonesFromActions, progressFromActions, stagesFor, type Stage } from '@congress/core/status';
import type { VoteRef } from '../votes';
import { BillStage, SponsorLine, stageText } from '../bills';
import { Breadcrumbs, CopyLink, DetailHeader, DetailLayout, LinkedRecords, OpenOn, Panel, ProgressStrip, RefreshButton, SourceCard, useRefresh, type LinkedGroup } from '../page';
import { ErrorBox, Loading } from '../ui';
import { ProgressCard, SupportCard } from './bill/charts';
import { ActionsTab, AmendmentsTab, CosponsorsTab, RelatedTab, SummariesTab, TextTab } from './bill/tabs';
import { VotesTab } from './bill/votes';

type TabKey = 'actions' | 'cosponsors' | 'votes' | 'amendments' | 'summaries' | 'text' | 'related';
export type BillArg = { congress: number; billType: BillType; billNumber: number };

export function BillView({ congress, type, number }: { congress: number; type: BillType; number: number }) {
  const dispatch = useAppDispatch();
  const arg = useMemo(() => ({ congress, billType: type, billNumber: number }), [congress, type, number]);
  const [refreshKey, refresh] = useRefresh();
  const billQ = useGetBillQuery(arg);
  // Refresh refetches past the proxy's disk cache (forceRefetch sends Cache-Control: no-cache).
  const actionsQ = useAsync(
    () =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getBillActions.initiate({ ...arg, offset, limit }, { subscribe: false, forceRefetch: refreshKey > 0 })).unwrap(),
        (r) => r.actions,
      ),
    [congress, type, number, refreshKey],
  );
  // Keep showing the last actions while a refresh reloads them.
  const [kept, setKept] = useState<BillAction[]>();
  if (actionsQ.data && actionsQ.data !== kept) setKept(actionsQ.data);
  const actions = actionsQ.data ?? kept;

  const bill = billQ.data?.bill;
  const name = label(type, number);
  if (billQ.isLoading || (!actions && actionsQ.loading)) return <Loading msg={`Loading ${name}…`} />;
  if (billQ.error || actionsQ.error || !bill || !actions) return <ErrorBox error={billQ.error || actionsQ.error || 'Bill not found.'} />;
  return (
    <BillPage
      bill={bill}
      actions={actions}
      arg={arg}
      refreshKey={refreshKey}
      busy={billQ.isFetching || actionsQ.loading}
      onRefresh={() => {
        refresh();
        void billQ.refetch();
      }}
    />
  );
}

function BillPage({
  bill,
  actions,
  arg,
  refreshKey,
  busy,
  onRefresh,
}: {
  bill: BillDetail;
  actions: BillAction[];
  arg: BillArg;
  refreshKey: number;
  busy: boolean;
  onRefresh: () => void;
}) {
  const { congress, billType: type, billNumber: number } = arg;
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const [tab, setTab] = useState<TabKey>('actions');
  const name = label(type, number);

  // Actions are reported by several source systems; collapse duplicates.
  const uniqActions = useMemo(() => {
    const seen = new Set<string>();
    return actions.filter((a) => {
      const k = `${a.actionDate}|${a.text}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [actions]);
  const progress = useMemo(() => {
    const p = progressFromActions(actions);
    if (bill.laws?.length) p.reached.add('Law');
    return p;
  }, [actions, bill.laws]);
  const stages = stagesFor(type, bill.originChamber);
  const current = bill.laws?.length ? 'Law' : progress.stage;

  // Roll-call votes, de-duplicated (the same vote is often attached to several actions).
  const votes = useMemo(() => {
    const out: VoteRef[] = [];
    const keys = new Set<string>();
    for (const a of uniqActions) {
      for (const v of a.recordedVotes || []) {
        const k = `${v.chamber}-${v.congress}-${v.sessionNumber}-${v.rollNumber}`;
        if (keys.has(k) || !v.rollNumber || !v.sessionNumber) continue;
        keys.add(k);
        out.push({
          chamber: v.chamber === 'Senate' ? 'Senate' : 'House',
          congress: v.congress ?? congress,
          session: v.sessionNumber,
          roll: v.rollNumber,
          label: a.text,
          date: a.actionDate,
          url: v.url,
        });
      }
    }
    return out;
  }, [uniqActions, congress]);

  const sponsor = bill.sponsors?.[0];
  const cosponsorCount = bill.cosponsors?.count ?? 0;
  const amendmentCount = bill.amendments?.count ?? 0;

  // Cosponsors feed the Cosponsors tab and the support charts. On the DEMO_KEY the charts
  // are off, so they load only when the tab is opened.
  const cosponsorsQ = useAsync(
    () =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getBillCosponsors.initiate({ ...arg, offset, limit }, { subscribe: false, forceRefetch: refreshKey > 0 })).unwrap(),
        (r) => r.cosponsors,
      ),
    [congress, type, number, refreshKey],
    cosponsorCount > 0 && (!demoKey || tab === 'cosponsors'),
  );
  const amendmentsQ = useAsync(
    () =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getBillAmendments.initiate({ ...arg, offset, limit }, { subscribe: false, forceRefetch: refreshKey > 0 })).unwrap(),
        (r) => r.amendments,
      ),
    [congress, type, number, refreshKey],
    // On the DEMO_KEY the chart goes without its amendment marks: they load with the tab.
    amendmentCount > 0 && (!demoKey || tab === 'amendments'),
  );
  // Only the header's committee link and the rail use these, so the DEMO_KEY skips them.
  const committeesQ = useGetBillCommitteesQuery(arg, { skip: demoKey });
  const relatedCount = bill.relatedBills?.count ?? 0;
  const relatedQ = useGetBillRelatedBillsQuery({ ...arg, limit: 250 }, { skip: !relatedCount || (demoKey && tab !== 'related') });
  const committees = committeesQ.data?.committees ?? [];
  const related = relatedQ.data?.relatedBills ?? [];

  // Progress strip: done up to the furthest stage reached, halted after it on a veto or
  // failed vote, dated by the first action that reached each stage.
  const milestones = useMemo(() => milestonesFromActions(actions), [actions]);
  const lastStageIdx = Math.max(...stages.map((s, i) => (progress.reached.has(s) ? i : 0)));
  const steps = stages.map((s, i) => {
    const halted = !!progress.terminal && i === lastStageIdx + 1;
    const stage: Stage = halted ? (progress.terminal as Stage) : s;
    const date = milestones.get(stage)?.actionDate ?? (stage === 'Introduced' ? bill.introducedDate : undefined);
    return { label: stage === 'Committee' ? 'Committee' : stageText(stage), date: date ? day(date) : undefined, done: progress.reached.has(s) || i < lastStageIdx, final: s === 'Law', halted };
  });

  const lawText = bill.laws?.map((l) => `${l.type} ${l.number}`).join(', ');
  const committee = committees[0];
  const tabs: [TabKey, string, number?][] = [
    ['actions', 'Actions', uniqActions.length],
    ['cosponsors', 'Cosponsors', cosponsorCount],
    ['votes', 'Votes', votes.length],
    ['amendments', 'Amendments', amendmentCount],
    ['summaries', 'Summaries', bill.summaries?.count ?? 0],
    ['text', 'Text', bill.textVersions?.count ?? 0],
    ['related', 'Related bills', relatedCount],
  ];

  const linked: LinkedGroup[] = [
    { section: 'Law', items: (bill.laws ?? []).map((l) => ({ label: `${l.type} ${l.number}`, href: withParams('/', { congress, type: 'law' }) })) },
    {
      section: 'Votes',
      items: votes.map((v) => ({ label: `${v.chamber} roll call ${v.roll} (${ordinal(v.congress)}, ${ordinal(v.session)} session)`, href: voteHref(v.chamber, v.congress, v.session, v.roll) })),
    },
    { section: 'Committees', items: committees.map((c) => ({ label: [c.chamber, c.name].filter(Boolean).join(' · '), href: apiHref(c.url) })) },
    { section: 'Committee reports', items: (bill.committeeReports ?? []).map((r) => ({ label: r.citation, href: apiHref(r.url) })) },
    {
      section: 'Related bills',
      items: related.slice(0, 6).map((r) => ({
        label: `${label(r.type, r.number)}${r.congress !== congress ? ` (${ordinal(Number(r.congress))})` : ''}${r.relationshipDetails?.[0]?.type ? ` · ${r.relationshipDetails[0].type}` : ''}`,
        href: billHref(r.congress, r.type, r.number),
      })),
    },
    { section: 'CBO cost estimates', items: (bill.cboCostEstimates ?? []).map((c) => ({ label: `${c.title || 'Cost estimate'}${c.pubDate ? ` · ${day(c.pubDate)}` : ''}`, href: c.url, external: true })) },
  ];

  return (
    <>
      <Breadcrumbs
        items={[
          ['Bills', '/'],
          [`${ordinal(congress)} Congress`, withParams('/', { congress })],
          [name, null],
        ]}
      />
      <DetailHeader
        eyebrow={[name, `${ordinal(congress)} Congress`, lawText].filter(Boolean).join(' · ')}
        status={<BillStage stage={current} />}
        title={bill.title}
        size={(bill.title?.length ?? 0) > 90 ? 'md' : 'lg'}
        sub={
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            {sponsor && (
              <>
                Sponsor <SponsorLine s={sponsor} />
              </>
            )}
            {bill.introducedDate && <span>{sponsor ? '· ' : ''}Introduced {day(bill.introducedDate)}</span>}
            {committee && (
              <span>
                · Committee{' '}
                {apiHref(committee.url) ? <Link href={apiHref(committee.url)!}>{committee.name}</Link> : committee.name}
              </span>
            )}
            {bill.policyArea?.name && <span>· {bill.policyArea.name}</span>}
          </span>
        }
        actions={
          <>
            <OpenOn url={bill.legislationUrl || `https://www.congress.gov/bill/${ordinal(congress)}-congress`} />
            <CopyLink />
            <RefreshButton onRefresh={onRefresh} busy={busy} />
          </>
        }
      />

      <ProgressStrip steps={steps} label={`Progress of ${name}`} />

      <ProgressCard bill={bill} actions={uniqActions} stages={stages} progress={progress} amendments={amendmentsQ} />

      <DetailLayout
        aside={
          <>
            <LinkedRecords groups={linked} />
            <SourceCard apiPath={`bill/${congress}/${type}/${number}`} />
          </>
        }
      >
        <Panel padded={false} id="bill-tabs">
          <Tabs selectedKey={tab} onSelectionChange={(k) => setTab(k as TabKey)}>
            <TabList aria-label={`${name} sections`}>
              {tabs.map(([k, text, count]) => (
                <Tab key={k} id={k} count={count || undefined}>
                  {text}
                </Tab>
              ))}
            </TabList>
            <TabPanel id="actions">
              <ActionsTab actions={uniqActions} congress={congress} />
            </TabPanel>
            <TabPanel id="cosponsors" className="px-5 py-5 md:px-6">
              <CosponsorsTab sponsor={sponsor} count={cosponsorCount} state={cosponsorsQ} />
            </TabPanel>
            <TabPanel id="votes" className="px-5 py-5 md:px-6">
              <VotesTab votes={votes} />
            </TabPanel>
            <TabPanel id="amendments">
              <AmendmentsTab count={amendmentCount} state={amendmentsQ} congress={congress} />
            </TabPanel>
            <TabPanel id="summaries" className="px-5 py-5 md:px-6">
              <SummariesTab arg={arg} />
            </TabPanel>
            <TabPanel id="text">
              <TextTab arg={arg} />
            </TabPanel>
            <TabPanel id="related">
              <RelatedTab count={relatedCount} query={relatedQ} congress={congress} />
            </TabPanel>
          </Tabs>
        </Panel>

        <SupportCard bill={bill} cosponsorCount={cosponsorCount} state={cosponsorsQ} />
      </DetailLayout>
    </>
  );
}
