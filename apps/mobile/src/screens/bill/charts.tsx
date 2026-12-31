import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import type { BillAction, BillAmendment, BillCosponsor, BillDetail } from '@congress/api/types';
import { progressData, supportData } from '@congress/core/charts/bill';
import { toError, type AsyncState } from '@congress/core/fetching';
import { fmtDay } from '@congress/core/format';
import type { Progress, Stage } from '@congress/core/status';
import { useDemoKey } from '@congress/core/store';
import { LoadingRows, Notice } from '@congress/ui';
import { Text, useLargeText, useTheme } from '@congress/ui/native';
import { AmendmentLegend, ChartToggle, PartyBars, ProgressChart, SupportChart } from '~/charts';
import { NeedsKey } from '../kit';

// The bill screen's two charts, on the page background (apps/web/components/views/bill/
// charts.tsx; data from @congress/core/charts/bill): "Progress and amendments" (under "How it
// got here") and "Cosponsor support" (at the top of the Cosponsors tab).

const Note = ({ children }: { children: ReactNode }) => (
  <Text token="small" tone="muted">
    {children}
  </Text>
);

const Heading = ({ children }: { children: string }) => (
  <Text weight={700} accessibilityRole="header">
    {children}
  </Text>
);

// ---------- progress and amendments ----------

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
  const [hidden, setHidden] = useState(false);
  const amendmentCount = bill.amendments?.count ?? 0;
  const amendments = useMemo(() => q.data || [], [q.data]);
  const p = useMemo(() => progressData({ bill, actions, stages, progress, amendments }), [bill, actions, stages, progress, amendments]);
  if (!p) return null;
  const { undated, firstT, lastT, spanDays } = p;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 16 }}>
        <Heading>Progress and amendments</Heading>
        <ChartToggle text={hidden ? 'Show chart' : 'Hide chart'} open={!hidden} onPress={() => setHidden((h) => !h)} />
      </View>
      <Note>{`${fmtDay(firstT)} – ${fmtDay(lastT)} · ${spanDays.toLocaleString()} day${spanDays === 1 ? '' : 's'}. Bars show how long the bill sat at each stage; tap any mark for details.`}</Note>
      {hidden ? null : q.loading ? (
        <LoadingRows label="Loading amendments…" />
      ) : (
        <>
          {q.error ? <Notice urgent>{toError(q.error).message}</Notice> : null}
          {p.amendments.length > 0 ? <AmendmentLegend /> : null}
          <ProgressChart rows={p.rows} actions={p.actions} amendments={p.amendments} />
          {!amendments.length && amendmentCount > 0 && demoKey ? <Note>Amendment marks need an API key; the Amendments tab lists them.</Note> : null}
          {amendments.length > 0 ? (
            <Note>
              Amendments are placed at the date of their latest action.
              {undated ? ` ${undated.toLocaleString()} with no recorded action ${undated === 1 ? 'is' : 'are'} not shown.` : ''}
              {amendments.length < amendmentCount ? ` Showing the first ${amendments.length.toLocaleString()} of ${amendmentCount.toLocaleString()}.` : ''}
            </Note>
          ) : null}
        </>
      )}
    </View>
  );
}

// ---------- cosponsor support ----------

// Nothing while the cosponsors load or if they fail: the tab's list below says so.
export function CosponsorSupport({ bill, cosponsorCount, state: q }: { bill: BillDetail; cosponsorCount: number; state: AsyncState<BillCosponsor[]> }) {
  const demoKey = useDemoKey();
  const sponsor = bill.sponsors?.[0];
  if (!sponsor && !cosponsorCount) return null;
  if (!demoKey && (q.loading || q.error)) return null;
  return (
    <View style={{ gap: 16 }}>
      <View>
        <Heading>Cosponsor support</Heading>
        <Note>Sponsor plus active cosponsors</Note>
      </View>
      <NeedsKey what="Cosponsor support">
        <Support bill={bill} cosponsors={q.data || []} />
      </NeedsKey>
    </View>
  );
}

function Support({ bill, cosponsors }: { bill: BillDetail; cosponsors: BillCosponsor[] }) {
  const t = useTheme();
  const large = useLargeText();
  const { sponsor, active, supporters, counts, bipartisan, events, start, end } = useMemo(() => supportData(bill, cosponsors), [bill, cosponsors]);
  const beside = t.step !== 'phone' && !large;
  const column = { flex: beside ? 1 : undefined, gap: 10, minWidth: 0 };
  return (
    <View style={{ flexDirection: beside ? 'row' : 'column', gap: 24 }}>
      <View style={column}>
        <Heading>Support by party</Heading>
        <Note>
          {supporters.length > 1 ? (
            <Text token="small" weight={700}>
              {bipartisan ? 'Bipartisan' : 'Single-party'}.{' '}
            </Text>
          ) : null}
          {sponsor ? 'Sponsor + ' : ''}
          {active.length.toLocaleString()} active cosponsor{active.length === 1 ? '' : 's'}
        </Note>
        {supporters.length > 0 ? <PartyBars counts={counts} total={supporters.length} /> : null}
      </View>
      {/* With no cosponsors at all, the list below says so. */}
      {cosponsors.length > 0 ? (
        <View style={column}>
          <Heading>Support over time</Heading>
          <Note>By the date each signed on, less withdrawals</Note>
          <SupportChart events={events} start={start} end={end} />
        </View>
      ) : null}
    </View>
  );
}
