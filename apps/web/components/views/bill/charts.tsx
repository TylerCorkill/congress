'use client';

import type { BillAction, BillAmendment, BillCosponsor, BillDetail } from '@congress/api/types';
import { Pill } from '@congress/ui';
import { useDemoKey } from '@congress/core/store';
import type { AsyncState } from '@congress/core/fetching';
import { AMDT_LABEL, DAY_MS, fmtDay, partyKey, PARTY_NAME, toT, type PartyKey } from '@congress/core/format';
import { milestonesFromActions, SHORT_STAGE, type Progress, type Stage } from '@congress/core/status';
import { AmendmentLegend, ProgressChart, SupportChart, type AmendmentMark, type Outcome, type ProgressRow, type SupportEvent } from '../../charts/billCharts';
import { ChartCard, NeedsKey, Panel, PanelHead } from '../../page';
import { Empty, ErrorBox, Loading } from '../../ui';

// The bill page's chart cards: "Progress and amendments" and "Cosponsor support".

const STAGE_LABEL: Record<string, string> = {
  Introduced: 'Introduced', Committee: 'Committee', 'Passed House': 'Passed House', 'Passed Senate': 'Passed Senate',
  'To President': 'To President', Law: 'Became law', Vetoed: 'Vetoed', Failed: 'Failed',
};
export const amendmentOutcome = (text = ''): Outcome =>
  /not agreed|failed|rejected|tabled|fell|ruled out of order/i.test(text) ? 'Rejected' : /agreed to|adopted/i.test(text) ? 'Adopted' : 'Other';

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
  if (!actions.length) return null;
  const amendments = q.data || [];

  // One row per stage, dated by the first action that reached it.
  const ms = milestonesFromActions(actions);
  if (!ms.has('Introduced') && bill.introducedDate) ms.set('Introduced', { actionDate: bill.introducedDate, text: 'Introduced' });
  const names: Stage[] = [...stages];
  for (const bad of ['Vetoed', 'Failed'] as Stage[]) {
    if (!ms.has(bad)) continue;
    const li = names.indexOf('Law');
    if (li >= 0) names.splice(li, 0, bad);
    else names.push(bad);
  }
  const lastActionT = Math.max(...actions.map((a) => toT(a.actionDate)));
  const dated = names.filter((n) => ms.has(n)).map((n) => toT(ms.get(n)!.actionDate));
  const rows: ProgressRow[] = names.map((n) => {
    const a = ms.get(n);
    const kind = n === 'Law' ? 'law' : n === 'Vetoed' || n === 'Failed' ? 'bad' : 'stage';
    if (!a) return { label: STAGE_LABEL[n], short: SHORT_STAGE[n] || n, t: null, reached: progress.reached.has(n), kind };
    const t = toT(a.actionDate);
    const later = dated.filter((d) => d > t);
    const until = kind !== 'stage' ? null : later.length ? Math.min(...later) : lastActionT;
    const days = until != null ? Math.round((until - t) / DAY_MS) : null;
    const tip = (
      <>
        <b>{STAGE_LABEL[n]}</b> · {fmtDay(t)}
        <div>{a.text}</div>
        {!!days && (
          <div className="muted">
            {days} day{days === 1 ? '' : 's'} {later.length ? 'until the next stage' : 'since, as of the latest action'}
          </div>
        )}
      </>
    );
    return { label: STAGE_LABEL[n], short: SHORT_STAGE[n] || n, t, until, reached: true, kind, tip };
  });

  const byDay = new Map<number, { t: number; texts: string[] }>();
  for (const a of actions) {
    const t = toT(a.actionDate);
    if (!byDay.has(t)) byDay.set(t, { t, texts: [] });
    byDay.get(t)!.texts.push(a.text || '');
  }
  const shaped = amendments.map((a) => ({
    t: a.latestAction?.actionDate ? toT(a.latestAction.actionDate) : null,
    outcome: amendmentOutcome(a.latestAction?.text),
    label: `${AMDT_LABEL[String(a.type).toLowerCase()] || a.type} ${a.number}`,
    text: a.purpose || a.description || a.latestAction?.text || '',
  }));
  const datedAmdts = shaped.filter((a): a is AmendmentMark => a.t != null);
  const undated = shaped.length - datedAmdts.length;
  const firstT = Math.min(...dated, ...byDay.keys());
  const spanDays = Math.round((lastActionT - firstT) / DAY_MS);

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
          <ProgressChart rows={rows} actions={[...byDay.values()]} amendments={datedAmdts} />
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
  const parties = (['D', 'R', 'I'] as PartyKey[]).filter((p) => counts[p]);
  const pct = (n = 0) => `${total ? (n / total) * 100 : 0}%`;
  const max = Math.max(1, ...parties.map((p) => counts[p] || 0));
  return (
    <div className="flex flex-col gap-2.5">
      <div role="img" aria-label={parties.map((p) => `${PARTY_NAME[p]} ${counts[p]}`).join(', ')} className="flex h-3.5 overflow-hidden rounded-tag bg-surface-2">
        {parties.map((p) => (
          <span key={p} className={PARTY_BG[p]} style={{ width: pct(counts[p]) }} />
        ))}
      </div>
      {parties.map((p) => (
        <div key={p} className="grid grid-cols-[110px_minmax(0,1fr)_40px] items-center gap-2.5 text-small">
          <span>{PARTY_NAME[p]}</span>
          <span className="flex h-2.5 rounded-[2px] bg-surface-2" aria-hidden="true">
            <span className={`rounded-[2px] ${PARTY_BG[p]}`} style={{ width: `${((counts[p] || 0) / max) * 100}%` }} />
          </span>
          <span className="num text-right text-muted">{counts[p]}</span>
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
  const sponsor = bill.sponsors?.[0];
  const active = cosponsors.filter((c) => !c.sponsorshipWithdrawnDate);
  const supporters = [...(sponsor ? [sponsor] : []), ...active];
  const counts: Partial<Record<PartyKey, number>> = {};
  for (const s of supporters) counts[partyKey(s.party)] = (counts[partyKey(s.party)] || 0) + 1;
  const bipartisan = counts.D && counts.R;

  const events: SupportEvent[] = [];
  if (sponsor && bill.introducedDate) events.push({ t: toT(bill.introducedDate), party: partyKey(sponsor.party), delta: 1, name: `${sponsor.fullName} (sponsor)` });
  for (const c of cosponsors) {
    const ev = { party: partyKey(c.party), name: c.fullName || `${c.firstName} ${c.lastName}` };
    if (c.sponsorshipDate) events.push({ ...ev, t: toT(c.sponsorshipDate), delta: 1 });
    if (c.sponsorshipWithdrawnDate) events.push({ ...ev, t: toT(c.sponsorshipWithdrawnDate), delta: -1 });
  }
  const end = bill.latestAction?.actionDate ? toT(bill.latestAction.actionDate) : 0;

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
            <SupportChart events={events} start={events[0]?.t ?? end} end={end} />
          </>
        ) : (
          <Empty>No cosponsors yet.</Empty>
        )}
      </div>
    </div>
  );
}
