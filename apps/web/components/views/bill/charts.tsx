'use client';

import { useState, type ReactNode } from 'react';
import type { BillAction, BillAmendment, BillCosponsor, BillDetail } from '@congress/api/types';
import { Button } from '@congress/ui';
import { useDemoKey } from '@congress/core/store';
import type { AsyncState } from '@congress/core/fetching';
import { fmtDay, type PartyKey } from '@congress/core/format';
import type { Progress, Stage } from '@congress/core/status';
import { partyBars, progressData, supportData } from '@congress/core/charts/bill';
import { AmendmentLegend, ProgressChart, SupportChart } from '../../charts/billCharts';
import { NeedsKey } from '../../page';
import { ErrorBox, Loading } from '../../ui';

// The bill page's two charts, on the page background: "Progress and amendments" (under "How it
// got here") and "Cosponsor support" (at the top of the Cosponsors tab). The data is
// @congress/core/charts/bill's progressData and supportData.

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
    <ProgressFigure
      blurb={`${fmtDay(firstT)} – ${fmtDay(lastActionT)} · ${spanDays.toLocaleString()} day${spanDays === 1 ? '' : 's'}. Bars show how long the bill sat at each stage; hover or tap any mark for details.`}
    >
      {q.loading ? (
        <Loading msg="Loading amendments…" />
      ) : (
        <>
          {q.error && <ErrorBox error={q.error} />}
          {datedAmdts.length > 0 && <AmendmentLegend />}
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
    </ProgressFigure>
  );
}

// The chart's heading, sentence and hide button.
function ProgressFigure({ blurb, children }: { blurb: string; children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  return (
    <div className="on-page flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h3 className="m-0 font-sans text-body-strong">Progress and amendments</h3>
        <Button variant="quiet" onPress={() => setHidden((h) => !h)} aria-expanded={!hidden}>
          {hidden ? 'Show chart' : 'Hide chart'}
        </Button>
      </div>
      <p className="m-0 text-small text-muted">{blurb}</p>
      {!hidden && children}
    </div>
  );
}

// ---------- cosponsor support ----------

const PARTY_BG: Record<PartyKey, string> = { D: 'bg-dem', R: 'bg-rep', I: 'bg-ind' };

// One stacked bar of supporters by party, then a bar per party with its name and count.
function PartyBars({ counts, total }: { counts: Partial<Record<PartyKey, number>>; total: number }) {
  const { label, rows } = partyBars(counts, total);
  return (
    <div className="flex flex-col gap-2.5">
      <div role="img" aria-label={label} className="flex h-3.5 gap-0.5 overflow-hidden">
        {rows.map((r) => (
          <span key={r.party} className={PARTY_BG[r.party]} style={{ width: `${r.share * 100}%` }} />
        ))}
      </div>
      {rows.map((r) => (
        <div key={r.party} className="grid grid-cols-[110px_minmax(0,1fr)_40px] items-center gap-2.5 text-small">
          <span>{r.name}</span>
          <span className="flex h-2.5" aria-hidden="true">
            <span className={PARTY_BG[r.party]} style={{ width: `${r.of * 100}%` }} />
          </span>
          <span className="num text-right text-muted">{r.n}</span>
        </div>
      ))}
    </div>
  );
}

// Nothing while the cosponsors load or if they fail: the tab's list below says so.
export function CosponsorSupport({ bill, cosponsorCount, state: q }: { bill: BillDetail; cosponsorCount: number; state: AsyncState<BillCosponsor[]> }) {
  const demoKey = useDemoKey();
  const sponsor = bill.sponsors?.[0];
  if (!sponsor && !cosponsorCount) return null;
  if (!demoKey && (q.loading || q.error)) return null;
  return (
    <div className="on-page flex min-w-0 flex-col gap-4">
      <div>
        <h3 className="m-0 font-sans text-body-strong">Cosponsor support</h3>
        <p className="m-0 text-small text-muted">Sponsor plus active cosponsors</p>
      </div>
      <NeedsKey what="Cosponsor support">
        <Support bill={bill} cosponsors={q.data || []} />
      </NeedsKey>
    </div>
  );
}

function Support({ bill, cosponsors }: { bill: BillDetail; cosponsors: BillCosponsor[] }) {
  const { sponsor, active, supporters, counts, bipartisan, events, start, end } = supportData(bill, cosponsors);

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(260px,100%),1fr))] gap-6">
      <div className="flex min-w-0 flex-col gap-2.5">
        <h4 className="m-0 font-sans text-small font-bold">Support by party</h4>
        <p className="m-0 text-small text-muted">
          {supporters.length > 1 && <b className="text-ink">{bipartisan ? 'Bipartisan' : 'Single-party'}. </b>}
          {sponsor ? 'Sponsor + ' : ''}
          {active.length} active cosponsor{active.length === 1 ? '' : 's'}
        </p>
        <PartyBars counts={counts} total={supporters.length} />
      </div>
      {/* With no cosponsors at all, the list below says so. */}
      {cosponsors.length > 0 && (
        <div className="flex min-w-0 flex-col gap-2.5">
          <h4 className="m-0 font-sans text-small font-bold">Support over time</h4>
          <p className="m-0 text-small text-muted">By the date each signed on, less withdrawals</p>
          <SupportChart events={events} start={start} end={end} />
        </div>
      )}
    </div>
  );
}
