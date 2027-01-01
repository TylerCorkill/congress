import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { useWindowDimensions, View } from 'react-native';
import type { BillAction, BillDetail } from '@congress/api/types';
import { toError, useNow } from '@congress/core/fetching';
import { currentCongress, ordinal } from '@congress/core/format';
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
import { Button, DetailLayout, LoadingRows, Notice, ProgressSteps, RecordHero, RecordSection, Tab, TabList, TabPanel, Tabs } from '@congress/ui';
import { StackRows } from '@congress/ui/native';
import { CosponsorSupport, ProgressCard } from './bill/charts';
import { billFrames } from './bill/frames';
import { StorySection, VoteSection, WouldSection } from './bill/story';
import { AmendmentsTab, CosponsorsTab, RelatedTab, SummariesTab, TextTab } from './bill/tabs';
import { OpenOn, ScreenScroll, SourceCard, STACK_FROM, useKeepPlace, useScrollTo } from './kit';
import { KeptRecord } from './refreshFailed';
import { VoteBody } from './votes/RollCallScreens';

// A bill (/bill/{congress}/{type}/{number}): useBill / useBillPage
// (@congress/core/views/bill) drawn natively, a record page like the web's BillView: the
// title band, "What it would do", "The vote" and "How it got here" (./bill/story) beside
// (under, on a phone) the "At a glance" and "Related records" frames (./bill/frames), then
// "More about this bill" in tabs (./bill/tabs), Refresh, congress.gov and the source. Pull to refresh refetches past the proxy's cache, like the web's Refresh button.

const NONE: BillAction[] = [];

export function BillScreen(props: BillParams) {
  const b = useBill(props);
  if (!b.bill)
    return (
      <ScreenScroll title={b.name} band={<RecordHero title={b.name} />} onRefresh={b.onRefresh} testID="bill-screen">
        <VoteBody>
          {b.status === 'loading' ? (
            <LoadingRows label={`Loading ${b.name}`} />
          ) : (
            <Notice urgent action={<Button onPress={b.onRefresh}>Try again</Button>}>
              {toError(b.error).message}
            </Notice>
          )}
        </VoteBody>
      </ScreenScroll>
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

type PageProps = {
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
};

function BillPage(props: PageProps) {
  const { bill, arg, refreshKey, busy, onRefresh, tab, actionsStatus } = props;
  const actions = props.actions ?? NONE;
  const v = useBillPage({ bill, actions, arg, refreshKey, tab, story: true });
  const now = useNow();
  return (
    <ScreenScroll
      title={v.name}
      band={
        <RecordHero
          number={v.congress === currentCongress(now) ? v.name : `${v.name}, ${ordinal(v.congress)} Congress`}
          title={bill.title || v.name}
          status={actionsStatus === 'ready' ? v.status?.text : undefined}
        />
      }
      onRefresh={onRefresh}
      // The first load has its own loading rows: the spinner is only for a refresh.
      refreshing={busy && actionsStatus !== 'loading'}
      testID="bill-screen"
    >
      <BillBody {...props} actions={actions} v={v} />
    </ScreenScroll>
  );
}

type Ref_ = RefObject<ComponentRef<typeof View> | null>;

// Inside ScreenScroll, which is what can scroll to a section.
function BillBody({ bill, actions, actionsStatus, actionsError, retryActions, arg, refreshKey, busy, onRefresh, v }: PageProps & { actions: BillAction[]; v: ReturnType<typeof useBillPage> }) {
  const { congress, type, name, cosponsorCount, amendmentCount, relatedCount, cosponsorsQ, amendmentsQ, relatedQ, uniqActions, votes, section } = v;
  const would = useWhatItWouldDo(bill, arg, refreshKey);
  // ?tab=votes opens the other votes; after that the button decides.
  const { votesOpen: open, setVotesOpen: setOpen } = v;
  const voteSection = useBillVoteSection(votes, open, refreshKey);
  const now = useNow();
  const rows = useMemo(() => billActionRows(uniqActions, { type, congress }, now), [uniqActions, type, congress, now]);
  const unrecorded = useMemo(() => unrecordedPassage(actions, type), [actions, type]);

  // Scrolls after what was just chosen has drawn.
  const scrollTo = useScrollTo();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const goTo = useCallback(
    (ref: Ref_) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => scrollTo(ref, false), 50);
    },
    [scrollTo],
  );
  useEffect(() => () => clearTimeout(timer.current), []);

  const votesRef = useRef<ComponentRef<typeof View>>(null);
  const actionsRef = useRef<ComponentRef<typeof View>>(null);
  const tabsRef = useRef<ComponentRef<typeof View>>(null);
  // A link to a tab, from above it: go there once the tab is chosen. Counted, so that a second
  // press on the same link scrolls again.
  const [jumps, setJumps] = useState(0);
  const wouldRef = useRef<ComponentRef<typeof View>>(null);
  useKeepPlace([wouldRef, votesRef, actionsRef, tabsRef]);
  const stack = useWindowDimensions().fontScale >= STACK_FROM;
  const openTab = (t: BillTab) => {
    v.setTab(t);
    setJumps((n) => n + 1);
  };
  useEffect(() => {
    if (jumps) goTo(tabsRef);
  }, [jumps, goTo]);

  // ?tab=actions and ?tab=votes: go to the section, once what is above it has arrived.
  const settled = actionsStatus === 'ready' && would.status !== 'loading' && voteSection.chosen?.status !== 'loading';
  const went = useRef<string>(undefined);
  useEffect(() => {
    if (!section) went.current = undefined;
    else if (settled && went.current !== section) {
      went.current = section;
      goTo(section === 'votes' ? votesRef : actionsRef);
    }
  }, [section, settled, goTo]);

  return (
    <StackRows value={stack}>
      <VoteBody>
        <DetailLayout aside={billFrames({ facts: v.facts, records: v.records, openTab })}>
          {would.status !== 'none' && (
            <View ref={wouldRef} collapsable={false}>
              <WouldSection would={v.tab === 'summaries' ? { ...would, refreshError: undefined } : would} onSummaries={() => openTab('summaries')} onRetry={onRefresh} />
            </View>
          )}
          {(actionsStatus !== 'ready' || voteSection.chosen || unrecorded) && (
            <View ref={votesRef} collapsable={false}>
              <VoteSection section={voteSection} unrecorded={unrecorded} status={actionsStatus} error={actionsError} onRetry={retryActions} open={open} setOpen={setOpen} scrollTo={goTo} />
            </View>
          )}
          <View ref={actionsRef} collapsable={false}>
            <StorySection
              status={actionsStatus}
              error={actionsError}
              onRetry={retryActions}
              rows={rows}
              congress={congress}
              before={<ProgressSteps steps={v.steps} aria-label={`Progress of ${name}`} />}
              after={<ProgressCard bill={bill} actions={uniqActions} stages={v.stages} progress={v.progress} amendments={amendmentsQ} />}
            />
          </View>
        </DetailLayout>

        <View ref={tabsRef} collapsable={false}>
          <RecordSection title={MORE_ABOUT}>
            <Tabs selectedKey={v.tab} onSelectionChange={(k) => v.setTab(k as BillTab)}>
              {/* The first tab starts at the page's edge. */}
              <TabList aria-label={`${name} sections`} style={{ marginHorizontal: -8 }}>
                {v.tabs.map(([k, text, count]) => (
                  <Tab key={k} id={k} count={count || undefined}>
                    {text}
                  </Tab>
                ))}
              </TabList>
              <TabPanel id="cosponsors" style={{ paddingTop: 20 }}>
                <View style={{ gap: 32 }}>
                  <CosponsorSupport bill={bill} cosponsorCount={cosponsorCount} state={cosponsorsQ} />
                  <CosponsorsTab count={cosponsorCount} state={cosponsorsQ} />
                </View>
              </TabPanel>
              <TabPanel id="amendments" style={{ paddingTop: 20 }}>
                <AmendmentsTab count={amendmentCount} state={amendmentsQ} congress={congress} />
              </TabPanel>
              <TabPanel id="summaries" style={{ paddingTop: 20 }}>
                <SummariesTab arg={arg} />
              </TabPanel>
              <TabPanel id="text" style={{ paddingTop: 20 }}>
                <TextTab arg={arg} refreshKey={refreshKey} />
              </TabPanel>
              <TabPanel id="related" style={{ paddingTop: 20 }}>
                <RelatedTab count={relatedCount} query={relatedQ} congress={congress} />
              </TabPanel>
            </Tabs>
          </RecordSection>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12 }}>
          <OpenOn url={v.siteHref} />
          <Button onPress={onRefresh} isDisabled={busy} testID="refresh">
            {busy ? 'Refreshing…' : 'Refresh'}
          </Button>
        </View>
        <SourceCard apiPath={v.apiPath} framed={false} />
      </VoteBody>
    </StackRows>
  );
}
