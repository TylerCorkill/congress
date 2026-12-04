'use client';

import type { BillAction, BillAmendment, BillCosponsor, BillDetail } from '@congress/api/types';
import { Pill } from '@congress/ui';
import { useDemoKey } from '@congress/core/store';
import type { AsyncState } from '@congress/core/fetching';
import { billAmendmentOutcome as amendmentOutcome } from '@congress/core/views/bill';
import { fmtDay, type PartyKey } from '@congress/core/format';
import type { Progress, Stage } from '@congress/core/status';
import { partyBars, progressData, supportData } from '@congress/core/charts/bill';
import { AmendmentLegend, ProgressChart, SupportChart } from '../../charts/billCharts';
import { ChartCard, NeedsKey, Panel, PanelHead } from '../../page';
import { Empty, ErrorBox, Loading } from '../../ui';

// The bill page's chart cards: "Progress and amendments" and "Cosponsor support" (the
// data is @congress/core/charts/bill's progressData and supportData).

export { amendmentOutcome };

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
  const amendmentCount = bill.amendments?.count ?? 0;
  const amendments = q.data || [];
  const p = progressData({ bill, actions, stages, progress, amendments });
  if (!p) return null;
  const { undated, firstT, lastT: lastActionT, spanDays } = p;
  const datedAmdts = p.amendments;

  return (
    <ChartCard
      title="Progress and amendments"
      blurb={`${fmtDay(firstT)} – ${fmtDay(lastActionT)} · ${spanDays.toLocaleString()} day${spanDays === 1 ? '' : 's'}. Bars show how long the bill sat at each stage; hover or tap any mark for details.`}
      legend={datedAmdts.length > 0 && <AmendmentLegend />}
      hideable
    >
      {q.loading ? (
        <Loading msg="Loading amendments…" />
      ) : (
        <>
          {q.error && <ErrorBox error={q.error} />}
          <ProgressChart rows={p.rows} actions={p.actions} amendments={datedAmdts} />
          {!amendments.length && amendmentCount > 0 && demoKey && !q.loading && (
            <p className="m-0 text-small text-muted">Amendment marks need an API key; the Amendments tab lists them.</p>
          )}
          {amendments.length > 0 && (
            <p className="m-0 text-small text-muted">
              Amendments are placed at the date of their latest action.
              {undated ? ` ${undated.toLocaleString()} with no recorded action ${undated === 1 ? 'is' : 'are'} not shown.` : ''}
              {amendments.length < amendmentCount ? ` Showing the first ${amendments.length.toLocaleString()} of ${amendmentCount.toLocaleString()}.` : ''}
            </p>
          )}
        </>
      )}
    </ChartCard>
  );
}

// ---------- cosponsor support ----------

const PARTY_BG: Record<PartyKey, string> = { D: 'bg-dem', R: 'bg-rep', I: 'bg-ind' };

// One stacked bar of supporters by party, then a bar per party.
function PartyBars({ counts, total }: { counts: Partial<Record<PartyKey, number>>; total: number }) {
  const { label, rows } = partyBars(counts, total);
  return (
    <div className="flex flex-col gap-2.5">
      <div role="img" aria-label={label} className="flex h-3.5 overflow-hidden rounded-tag bg-surface-2">
        {rows.map((r) => (
          <span key={r.party} className={PARTY_BG[r.party]} style={{ width: `${r.share * 100}%` }} />
        ))}
      </div>
      {rows.map((r) => (
        <div key={r.party} className="grid grid-cols-[110px_minmax(0,1fr)_40px] items-center gap-2.5 text-small">
          <span>{r.name}</span>
          <span className="flex h-2.5 rounded-[2px] bg-surface-2" aria-hidden="true">
            <span className={`rounded-[2px] ${PARTY_BG[r.party]}`} style={{ width: `${r.of * 100}%` }} />
          </span>
          <span className="num text-right text-muted">{r.n}</span>
        </div>
      ))}
    </div>
  );
}

export function SupportCard({ bill, cosponsorCount, state: q }: { bill: BillDetail; cosponsorCount: number; state: AsyncState<BillCosponsor[]> }) {
  const sponsor = bill.sponsors?.[0];
  if (!sponsor && !cosponsorCount) return null;
  return (
    <Panel className="flex flex-col gap-4">
      <PanelHead title="Cosponsor support" blurb="Sponsor plus active cosponsors" />
      <NeedsKey what="Cosponsor support">
        {q.loading ? <Loading msg="Loading cosponsors…" /> : q.error ? <ErrorBox error={q.error} /> : <Support bill={bill} cosponsors={q.data || []} />}
      </NeedsKey>
    </Panel>
  );
}

function Support({ bill, cosponsors }: { bill: BillDetail; cosponsors: BillCosponsor[] }) {
  const { sponsor, active, supporters, counts, bipartisan, events, start, end } = supportData(bill, cosponsors);

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-6">
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="font-sans text-control font-semibold">Support by party</h3>
          {supporters.length > 1 && <Pill tone={bipartisan ? 'passed' : 'neutral'}>{bipartisan ? 'Bipartisan' : 'Single-party'}</Pill>}
          <span className="ml-auto text-small text-muted">
            {sponsor ? 'Sponsor + ' : ''}
            {active.length} active cosponsor{active.length === 1 ? '' : 's'}
          </span>
        </div>
        <PartyBars counts={counts} total={supporters.length} />
      </div>
      <div className="flex min-w-0 flex-col gap-2.5">
        <h3 className="font-sans text-control font-semibold">Support over time</h3>
        {cosponsors.length > 0 ? (
          <>
            <span className="text-small text-muted">By the date each signed on, less withdrawals</span>
            <SupportChart events={events} start={start} end={end} />
          </>
        ) : (
          <Empty>No cosponsors yet.</Empty>
        )}
      </div>
    </div>
  );
}
