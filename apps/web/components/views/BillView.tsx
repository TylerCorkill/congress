'use client';

import { useEffect, useMemo, useRef } from 'react';
import type { BillAction, BillDetail } from '@congress/api/types';
import { Button, LinkButton, LoadingRows, Notice, RecordHero, RecordSection, DetailLayout, Tab, TabList, TabPanel, Tabs } from '@congress/ui';
import { currentCongress, ordinal, safeUrl } from '@congress/core/format';
import { toError, useNow } from '@congress/core/fetching';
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
import { MORE_ABOUT } from '@congress/core/views/billWords';
import { Held } from '../keepFocus';
import { billName, pageTitle } from '@congress/core/pageTitles';
import { CopyLink, RefreshButton, SourceCard } from '../page';
import { useLandFocus } from '../keepFocus';
import { useDocumentTitle } from '../useDocumentTitle';
import { KeptRecord } from '../refreshFailed';
import { CosponsorSupport, ProgressCard } from './bill/charts';
import { BillFrames } from './bill/frames';
import { StorySection, VoteSection, WouldSection } from './bill/story';
import { AmendmentsTab, CosponsorsTab, RelatedTab, SummariesTab, TextTab } from './bill/tabs';
import { VoteBody } from './votes/parts';

// A bill's page. Loading and everything derived from the bill and its actions come from
// @congress/core/views/bill; this draws them: the title band, then "What it would do",
// "The vote" and "How it got here" (./bill/story) beside the "At a glance" and "Related
// records" frames (./bill/frames), then "More about this bill" in tabs (./bill/tabs) and the source.

export type { BillArg } from '@congress/core/views/bill';

const NONE: BillAction[] = [];

export function BillView(props: BillParams) {
  const b = useBill(props);
  // "Try again" goes with the error it sat in.
  const keep = useLandFocus(b.busy);
  if (!b.bill)
    return (
      <>
        <RecordHero title={b.name} />
        <VoteBody>
          {b.status === 'loading' ? (
            <LoadingRows label={`Loading ${b.name}`} />
          ) : (
            <Notice urgent action={<Button onPress={keep(b.onRefresh)}>Try again</Button>}>
              {toError(b.error).message}
            </Notice>
          )}
        </VoteBody>
      </>
    );
  return (
    <KeptRecord error={b.refreshError} onRetry={b.onRefresh}>
      <BillPage
        tab={props.tab}
        bill={b.bill}
        actions={b.actions}
        actionsStatus={b.actionsStatus}
        actionsError={b.actionsError}
        retryActions={b.retryActions}
        arg={b.arg}
        refreshKey={b.refreshKey}
        busy={b.busy}
        onRefresh={b.onRefresh}
      />
    </KeptRecord>
  );
}

function BillPage({
  bill,
  actions: loaded,
  actionsStatus,
  actionsError,
  retryActions,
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
  retryActions: () => void;
  arg: BillArg;
  refreshKey: number;
  busy: boolean;
  onRefresh: () => void;
}) {
  const actions = loaded ?? NONE;
  const v = useBillPage({ bill, actions, arg, refreshKey, tab, story: true });
  const { congress, type, name, cosponsorCount, amendmentCount, relatedCount, cosponsorsQ, amendmentsQ, relatedQ, uniqActions, votes, section } = v;
  const would = useWhatItWouldDo(bill, arg, refreshKey);
  // ?tab=votes opens the other votes; after that the button decides.
  const { votesOpen: open, setVotesOpen: setOpen } = v;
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

  // the tab's name now that the bill's title is known
  useDocumentTitle(pageTitle(billName({ congress, type, number: Number(bill.number) }, bill.title)));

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
          aside={v.facts.length || v.records.length ? <BillFrames facts={v.facts} records={v.records} tab={v.tab} setTab={v.setTab} /> : undefined}
        >
          {/* Each section's "Try again" goes once it loads, and a section can have nothing left to show. */}
          <Held>{(keep) => <WouldSection would={v.tab === 'summaries' ? { ...would, refreshError: undefined } : would} summariesHref={v.tabHref('summaries')} tab={v.tab} setTab={v.setTab} onRetry={onRefresh} keep={keep} />}</Held>
          <Held id="bill-votes" className="scroll-mt-4">
            {(keep) => <VoteSection section={voteSection} unrecorded={unrecorded} status={actionsStatus} error={actionsError} onRetry={keep(retryActions)} open={open} setOpen={setOpen} />}
          </Held>
          <Held id="bill-actions" className="scroll-mt-4">
            {(keep) => (
              <StorySection status={actionsStatus} error={actionsError} onRetry={retryActions} keep={keep} steps={v.steps} stepsLabel={`Progress of ${name}`} rows={rows} congress={congress}>
                <ProgressCard bill={bill} actions={uniqActions} stages={v.stages} progress={v.progress} amendments={amendmentsQ} />
              </StorySection>
            )}
          </Held>
        </DetailLayout>

        <div id="bill-tabs" className="scroll-mt-4">
          <RecordSection title={MORE_ABOUT}>
            <Tabs selectedKey={v.tab} onSelectionChange={(k) => v.setTab(k as BillTab)}>
              <TabList aria-label={`${name} sections`} className="px-0!">
                {v.tabs.map(([k, text, count]) => (
                  <Tab key={k} id={k} count={count || undefined}>
                    {text}
                  </Tab>
                ))}
              </TabList>
              <TabPanel id="cosponsors" className="pt-5">
                <div className="flex flex-col gap-8">
                  <CosponsorSupport bill={bill} cosponsorCount={cosponsorCount} state={cosponsorsQ} />
                  <CosponsorsTab count={cosponsorCount} state={cosponsorsQ} />
                </div>
              </TabPanel>
              <TabPanel id="amendments" className="pt-5">
                <AmendmentsTab count={amendmentCount} state={amendmentsQ} congress={congress} />
              </TabPanel>
              <TabPanel id="summaries" className="pt-5">
                <SummariesTab arg={arg} />
              </TabPanel>
              <TabPanel id="text" className="pt-5">
                <TextTab arg={arg} refreshKey={refreshKey} />
              </TabPanel>
              <TabPanel id="related" className="pt-5">
                <RelatedTab count={relatedCount} query={relatedQ} congress={congress} />
              </TabPanel>
            </Tabs>
          </RecordSection>
        </div>

        <SourceCard apiPath={v.apiPath} />
      </VoteBody>
    </>
  );
}
