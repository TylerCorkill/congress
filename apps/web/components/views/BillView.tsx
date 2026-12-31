'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { BillAction, BillDetail } from '@congress/api/types';
import { LinkButton, LoadingRows, RecordHero, DetailLayout, Tab, TabList, TabPanel, Tabs } from '@congress/ui';
import { currentCongress, day, ordinal, safeUrl } from '@congress/core/format';
import { useNow } from '@congress/core/fetching';
import {
  billActionRows,
  unrecordedPassage,
  useBill,
  useBillPage,
  useBillVoteSection,
  useWhatItWouldDo,
  type BillArg,
  type BillParams,
  type BillTab,
} from '@congress/core/views/bill';
import { SponsorLine } from '../bills';
import { CopyLink, LinkedRecords, Panel, RefreshButton, SourceCard } from '../page';
import { ErrorBox } from '../ui';
import { ProgressCard, SupportCard } from './bill/charts';
import { StorySection, VoteSection, WouldSection } from './bill/story';
import { AmendmentsTab, CosponsorsTab, RelatedTab, SummariesTab, TextTab } from './bill/tabs';
import { VoteBody } from './votes/parts';

// A bill's page. Loading and everything derived from the bill and its actions come from
// @congress/core/views/bill; this draws them: the title band, then "What it would do",
// "The vote" and "How it got here" (./bill/story), the other tabs and the source.

export type { BillArg } from '@congress/core/views/bill';

const NONE: BillAction[] = [];

export function BillView(props: BillParams) {
  const b = useBill(props);
  if (!b.bill)
    return (
      <>
        <RecordHero title={b.name} />
        <VoteBody>{b.status === 'loading' ? <LoadingRows label={`Loading ${b.name}`} /> : <ErrorBox error={b.error} />}</VoteBody>
      </>
    );
  return (
    <BillPage
      tab={props.tab}
      bill={b.bill}
      actions={b.actions}
      actionsStatus={b.actionsStatus}
      actionsError={b.actionsError}
      arg={b.arg}
      refreshKey={b.refreshKey}
      busy={b.busy}
      onRefresh={b.onRefresh}
    />
  );
}

function BillPage({
  bill,
  actions: loaded,
  actionsStatus,
  actionsError,
  arg,
  refreshKey,
  busy,
  onRefresh,
  tab,
}: {
  tab?: BillTab;
  bill: BillDetail;
  actions: BillAction[] | undefined;
  actionsStatus: 'loading' | 'error' | 'ready';
  actionsError: unknown;
  arg: BillArg;
  refreshKey: number;
  busy: boolean;
  onRefresh: () => void;
}) {
  const actions = loaded ?? NONE;
  const v = useBillPage({ bill, actions, arg, refreshKey, tab, story: true });
  const { congress, type, name, sponsor, committee, cosponsorCount, amendmentCount, relatedCount, cosponsorsQ, amendmentsQ, relatedQ, uniqActions, votes, section } = v;
  const would = useWhatItWouldDo(bill, arg, refreshKey);
  // ?tab=votes opens the other votes; after that the button decides.
  const [opened, setOpen] = useState<boolean>();
  const open = opened ?? section === 'votes';
  const voteSection = useBillVoteSection(votes, open, refreshKey);
  const now = useNow();
  const rows = useMemo(() => billActionRows(uniqActions, { type, congress }, now), [uniqActions, type, congress, now]);
  const unrecorded = useMemo(() => unrecordedPassage(actions, type), [actions, type]);

  // ?tab=actions and ?tab=votes: go to the section and focus its heading, once what is
  // above it has arrived.
  const settled = actionsStatus === 'ready' && would.status !== 'loading' && voteSection.chosen?.status !== 'loading';
  const went = useRef<string>(undefined);
  useEffect(() => {
    if (!section) went.current = undefined;
    else if (settled && went.current !== section) {
      const heading = document.querySelector<HTMLElement>(`#bill-${section} h2`);
      if (!heading) return;
      went.current = section;
      heading.tabIndex = -1;
      heading.scrollIntoView();
      heading.focus({ preventScroll: true });
    }
  }, [section, settled]);

  const site = safeUrl(v.siteHref);
  return (
    <>
      <RecordHero
        number={congress === currentCongress(now) ? name : `${name}, ${ordinal(congress)} Congress`}
        title={bill.title || name}
        status={actionsStatus === 'ready' ? v.status?.text : undefined}
        actions={
          <>
            <CopyLink />
            <RefreshButton onRefresh={onRefresh} busy={busy} />
            {site && (
              <LinkButton href={site} target="_blank" rel="noopener">
                Open on congress.gov
              </LinkButton>
            )}
          </>
        }
      />

      <VoteBody>
        <DetailLayout
          aside={
            <>
              {/* Until the "At a glance" frame (CR-112) takes these over. */}
              <div className="flex flex-col gap-1 text-small text-muted">
                {sponsor && (
                  <span className="flex flex-wrap items-center gap-x-1.5">
                    Sponsor <SponsorLine s={sponsor} />
                  </span>
                )}
                {bill.introducedDate && <span>Introduced {day(bill.introducedDate)}</span>}
                {committee && <span>Committee {v.committeeHref ? <Link href={v.committeeHref}>{committee.name}</Link> : committee.name}</span>}
                {bill.policyArea?.name && <span>{bill.policyArea.name}</span>}
              </div>
              <LinkedRecords groups={v.linked} />
            </>
          }
        >
          <WouldSection would={would} summariesHref={v.tabHref('summaries')} onRetry={onRefresh} />
          <div id="bill-votes" className="scroll-mt-4 empty:hidden">
            <VoteSection section={voteSection} unrecorded={unrecorded} status={actionsStatus} error={actionsError} onRetry={onRefresh} open={open} setOpen={setOpen} />
          </div>
          <div id="bill-actions" className="scroll-mt-4">
            <StorySection status={actionsStatus} error={actionsError} onRetry={onRefresh} steps={v.steps} stepsLabel={`Progress of ${name}`} rows={rows} congress={congress}>
              <ProgressCard bill={bill} actions={uniqActions} stages={v.stages} progress={v.progress} amendments={amendmentsQ} />
            </StorySection>
          </div>
        </DetailLayout>

        <Panel padded={false} id="bill-tabs">
          <Tabs selectedKey={v.tab} onSelectionChange={(k) => v.setTab(k as BillTab)}>
            <TabList aria-label={`${name} sections`}>
              {v.tabs.map(([k, text, count]) => (
                <Tab key={k} id={k} count={count || undefined}>
                  {text}
                </Tab>
              ))}
            </TabList>
            <TabPanel id="cosponsors" className="px-5 py-5 md:px-6">
              <CosponsorsTab sponsor={sponsor} count={cosponsorCount} state={cosponsorsQ} />
            </TabPanel>
            <TabPanel id="amendments">
              <AmendmentsTab count={amendmentCount} state={amendmentsQ} congress={congress} />
            </TabPanel>
            <TabPanel id="summaries" className="px-5 py-5 md:px-6">
              <SummariesTab arg={arg} />
            </TabPanel>
            <TabPanel id="text">
              <TextTab arg={arg} refreshKey={refreshKey} />
            </TabPanel>
            <TabPanel id="related">
              <RelatedTab count={relatedCount} query={relatedQ} congress={congress} />
            </TabPanel>
          </Tabs>
        </Panel>

        <SupportCard bill={bill} cosponsorCount={cosponsorCount} state={cosponsorsQ} />
        <SourceCard apiPath={v.apiPath} />
      </VoteBody>
    </>
  );
}
