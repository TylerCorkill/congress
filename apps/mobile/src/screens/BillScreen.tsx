import { View } from 'react-native';
import type { BillAction, BillDetail } from '@congress/api/types';
import { day } from '@congress/core/format';
import { useBill, useBillPage, type BillArg, type BillParams, type BillTab } from '@congress/core/views/bill';
import { Button, Loading, Tab, TabList, TabPanel, Tabs } from '@congress/ui';
import { Text } from '@congress/ui/native';
import { ErrorBox } from '~/components/common';
import { ProgressCard, SupportCard } from './bill/charts';
import { ActionsTab, AmendmentsTab, CosponsorsTab, RelatedTab, SummariesTab, TextTab } from './bill/tabs';
import { VotesTab } from './bill/votes';
import { SponsorLine } from './bills';
import { Breadcrumbs, DetailHeader, DetailLayout, LinkedRecords, OpenOn, Panel, ProgressStrip, ScreenScroll, SourceCard, TextLink } from './kit';

// A bill (/bill/{congress}/{type}/{number}): useBill / useBillPage
// (@congress/core/views/bill) drawn natively, at parity with
// apps/web/components/views/BillView.tsx: breadcrumbs, header with the status sentence, progress strip, the
// progress chart, the seven tabs with counts, linked records, source, cosponsor support.
// Pull to refresh refetches past the proxy's cache, like the web's Refresh button.

export function BillScreen(props: BillParams) {
  const b = useBill(props);
  return (
    <ScreenScroll title={b.name} onRefresh={b.onRefresh} refreshing={b.busy && b.status === 'ready'} testID="bill-screen">
      {b.status === 'loading' ? (
        <Loading msg={`Loading ${b.name}…`} />
      ) : b.status === 'error' || !b.bill || !b.actions ? (
        <ErrorBox error={b.error} />
      ) : (
        <BillPage tab={props.tab} bill={b.bill} actions={b.actions} arg={b.arg} refreshKey={b.refreshKey} busy={b.busy} onRefresh={b.onRefresh} />
      )}
    </ScreenScroll>
  );
}

function BillPage({ tab, bill, actions, arg, refreshKey, busy, onRefresh }: { tab?: BillTab; bill: BillDetail; actions: BillAction[]; arg: BillArg; refreshKey: number; busy: boolean; onRefresh: () => void }) {
  const v = useBillPage({ bill, actions, arg, refreshKey, tab });
  const { congress, name, sponsor, committee, cosponsorCount, amendmentCount, relatedCount, cosponsorsQ, amendmentsQ, relatedQ, uniqActions, votes } = v;

  return (
    <>
      <Breadcrumbs items={v.crumbs} />
      <DetailHeader
        eyebrow={v.eyebrow}
        title={bill.title || name}
        size={(bill.title?.length ?? 0) > 90 ? 'md' : 'lg'}
        sub={
          <>
            {v.status ? <Text style={{ width: '100%' }}>{v.status.text}</Text> : null}
            {sponsor && (
              <View testID="sponsor" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                <Text tone="muted">Sponsor</Text>
                <SponsorLine s={sponsor} />
              </View>
            )}
            {bill.introducedDate ? <Text tone="muted">Introduced {day(bill.introducedDate)}</Text> : null}
            {committee && (
              <Text tone="muted">
                Committee{' '}
                {v.committeeHref ? <TextLink href={v.committeeHref}>{committee.name}</TextLink> : committee.name}
              </Text>
            )}
            {bill.policyArea?.name ? <Text tone="muted">{bill.policyArea.name}</Text> : null}
          </>
        }
        actions={
          <>
            <OpenOn url={v.siteHref} />
            <Button onPress={onRefresh} isDisabled={busy} testID="refresh">
              {busy ? 'Refreshing…' : 'Refresh'}
            </Button>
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
        <Panel padded={false}>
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
            <TabPanel id="cosponsors">
              <CosponsorsTab sponsor={sponsor} count={cosponsorCount} state={cosponsorsQ} />
            </TabPanel>
            <TabPanel id="votes">
              <VotesTab votes={votes} />
            </TabPanel>
            <TabPanel id="amendments">
              <AmendmentsTab count={amendmentCount} state={amendmentsQ} congress={congress} />
            </TabPanel>
            <TabPanel id="summaries">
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
