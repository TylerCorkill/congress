import { useMemo } from 'react';
import { View } from 'react-native';
import type { BillAction, BillAmendment, BillCosponsor, BillDetail } from '@congress/api/types';
import { progressData, supportData } from '@congress/core/charts/bill';
import type { AsyncState } from '@congress/core/fetching';
import { fmtDay } from '@congress/core/format';
import type { Progress, Stage } from '@congress/core/status';
import { useDemoKey } from '@congress/core/store';
import { Empty, Loading, Pill } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { AmendmentLegend, PartyBars, ProgressChart, SupportChart } from '~/charts';
import { ErrorBox } from '~/components/common';
import { ChartCard, NeedsKey, Panel, PanelHead } from '../kit';

// The bill screen's chart cards: "Progress and amendments" and "Cosponsor support"
// (apps/web/components/views/bill/charts.tsx; data from @congress/core/charts/bill).

export function ProgressCard({
  bill,
  actions,
  stages,
  progress,
  amendments: q,
}: {
  bill: BillDetail;
  actions: BillAction[];
  stages: Stage[];
  progress: Progress;
  amendments: AsyncState<BillAmendment[]>;
}) {
  const demoKey = useDemoKey();
  const amendmentCount = bill.amendments?.count ?? 0;
  const amendments = useMemo(() => q.data || [], [q.data]);
  const p = useMemo(() => progressData({ bill, actions, stages, progress, amendments }), [bill, actions, stages, progress, amendments]);
  if (!p) return null;
  const { undated, firstT, lastT, spanDays } = p;
  return (
    <ChartCard
      title="Progress and amendments"
      blurb={`${fmtDay(firstT)} – ${fmtDay(lastT)} · ${spanDays.toLocaleString()} day${spanDays === 1 ? '' : 's'}. Bars show how long the bill sat at each stage; tap any mark for details.`}
      legend={p.amendments.length > 0 ? <AmendmentLegend /> : undefined}
      hideable
    >
      {q.loading ? (
        <Loading msg="Loading amendments…" />
      ) : (
        <>
          {q.error ? <ErrorBox error={q.error} /> : null}
          <ProgressChart rows={p.rows} actions={p.actions} amendments={p.amendments} />
          {!amendments.length && amendmentCount > 0 && demoKey ? (
            <Text token="small" tone="muted">
              Amendment marks need an API key; the Amendments tab lists them.
            </Text>
          ) : null}
          {amendments.length > 0 ? (
            <Text token="small" tone="muted">
              Amendments are placed at the date of their latest action.
              {undated ? ` ${undated.toLocaleString()} with no recorded action ${undated === 1 ? 'is' : 'are'} not shown.` : ''}
              {amendments.length < amendmentCount ? ` Showing the first ${amendments.length.toLocaleString()} of ${amendmentCount.toLocaleString()}.` : ''}
            </Text>
          ) : null}
        </>
      )}
    </ChartCard>
  );
}

export function SupportCard({ bill, cosponsorCount, state: q }: { bill: BillDetail; cosponsorCount: number; state: AsyncState<BillCosponsor[]> }) {
  const sponsor = bill.sponsors?.[0];
  if (!sponsor && !cosponsorCount) return null;
  return (
    <Panel>
      <PanelHead title="Cosponsor support" blurb="Sponsor plus active cosponsors" />
      <NeedsKey what="Cosponsor support">{q.loading ? <Loading msg="Loading cosponsors…" /> : q.error ? <ErrorBox error={q.error} /> : <Support bill={bill} cosponsors={q.data || []} />}</NeedsKey>
    </Panel>
  );
}

function Support({ bill, cosponsors }: { bill: BillDetail; cosponsors: BillCosponsor[] }) {
  const t = useTheme();
  const { sponsor, active, supporters, counts, bipartisan, events, start, end } = useMemo(() => supportData(bill, cosponsors), [bill, cosponsors]);
  return (
    <View style={{ flexDirection: t.wide ? 'row' : 'column', gap: 24 }}>
      <View style={{ flex: t.wide ? 1 : undefined, gap: 10 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
          <Text token="control" weight={600} accessibilityRole="header">
            Support by party
          </Text>
          {supporters.length > 1 && <Pill tone={bipartisan ? 'passed' : 'neutral'}>{bipartisan ? 'Bipartisan' : 'Single-party'}</Pill>}
          <Text token="small" tone="muted" style={{ marginLeft: 'auto' }}>
            {sponsor ? 'Sponsor + ' : ''}
            {active.length} active cosponsor{active.length === 1 ? '' : 's'}
          </Text>
        </View>
        <PartyBars counts={counts} total={supporters.length} />
      </View>
      <View style={{ flex: t.wide ? 1 : undefined, gap: 10, minWidth: 0 }}>
        <Text token="control" weight={600} accessibilityRole="header">
          Support over time
        </Text>
        {cosponsors.length > 0 ? (
          <>
            <Text token="small" tone="muted">
              By the date each signed on, less withdrawals
            </Text>
            <SupportChart events={events} start={start} end={end} />
          </>
        ) : (
          <Empty>No cosponsors yet.</Empty>
        )}
      </View>
    </View>
  );
}
