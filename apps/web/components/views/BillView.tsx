'use client';

import Link from 'next/link';
import type { BillAction, BillDetail } from '@congress/api/types';
import { Tab, TabList, TabPanel, Tabs } from '@congress/ui';
import { day } from '@congress/core/format';
import { useBill, useBillPage, type BillArg, type BillParams, type BillTab } from '@congress/core/views/bill';
import { SponsorLine } from '../bills';
import { Breadcrumbs, CopyLink, DetailHeader, DetailLayout, LinkedRecords, OpenOn, Panel, ProgressStrip, RefreshButton, SourceCard } from '../page';
import { ErrorBox, Loading } from '../ui';
import { ProgressCard, SupportCard } from './bill/charts';
import { ActionsTab, AmendmentsTab, CosponsorsTab, RelatedTab, SummariesTab, TextTab } from './bill/tabs';
import { VotesTab } from './bill/votes';

// A bill's page. Loading and everything derived from the bill and its actions come from
// useBill / useBillPage (@congress/core/views/bill); this draws them.

export type { BillArg } from '@congress/core/views/bill';

export function BillView(props: BillParams) {
  const b = useBill(props);
  if (b.status === 'loading') return <Loading msg={`Loading ${b.name}…`} />;
  if (b.status === 'error' || !b.bill || !b.actions) return <ErrorBox error={b.error} />;
  return <BillPage tab={props.tab} bill={b.bill} actions={b.actions} arg={b.arg} refreshKey={b.refreshKey} busy={b.busy} onRefresh={b.onRefresh} />;
}

function BillPage({
  bill,
  actions,
  arg,
  refreshKey,
  busy,
  onRefresh,
  tab,
}: {
  tab?: BillTab;
  bill: BillDetail;
  actions: BillAction[];
  arg: BillArg;
  refreshKey: number;
  busy: boolean;
  onRefresh: () => void;
}) {
  const v = useBillPage({ bill, actions, arg, refreshKey, tab });
  const { congress, name, sponsor, committee, cosponsorCount, amendmentCount, relatedCount, cosponsorsQ, amendmentsQ, relatedQ, uniqActions, votes } = v;

  return (
    <>
      <Breadcrumbs items={v.crumbs} />
      <DetailHeader
        eyebrow={v.eyebrow}
        title={bill.title}
        size={(bill.title?.length ?? 0) > 90 ? 'md' : 'lg'}
        sub={
          <span className="flex flex-col gap-1.5 wrap-anywhere">
            {v.status && <span className={`text-ink${v.status.plain ? '' : ' line-clamp-2 md:line-clamp-3'}`}>{v.status.text}</span>}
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
                  {v.committeeHref ? <Link href={v.committeeHref}>{committee.name}</Link> : committee.name}
                </span>
              )}
              {bill.policyArea?.name && <span>· {bill.policyArea.name}</span>}
            </span>
          </span>
        }
        actions={
          <>
            <OpenOn url={v.siteHref} />
            <CopyLink />
            <RefreshButton onRefresh={onRefresh} busy={busy} />
          </>
        }
      />

      <ProgressStrip steps={v.steps} label={`Progress of ${name}`} />

      <ProgressCard bill={bill} actions={uniqActions} stages={v.stages} progress={v.progress} amendments={amendmentsQ} />

      <DetailLayout
        aside={
          <>
            <LinkedRecords groups={v.linked} />
            <SourceCard apiPath={v.apiPath} />
          </>
        }
      >
        <Panel padded={false} id="bill-tabs">
          <Tabs selectedKey={v.tab} onSelectionChange={(k) => v.setTab(k as BillTab)}>
            <TabList aria-label={`${name} sections`}>
              {v.tabs.map(([k, text, count]) => (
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
