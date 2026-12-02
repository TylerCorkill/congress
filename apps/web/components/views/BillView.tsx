'use client';

import Link from 'next/link';
import { useCallback, useMemo, useState } from 'react';
import { congressApi, useGetBillQuery, useGetBillSummariesQuery } from '@congress/api/generated';
import { useAppDispatch } from '@/store/hooks';
import type { BillAction, BillCosponsor, BillDetail } from '@congress/api/types';
import { allPages, useAsync } from '@/lib/fetching';
import { AMDT_LABEL, DAY_MS, fmtDay, label, ordinal, partyKey, toT, day, type BillType, type PartyKey } from '@/lib/format';
import { memberHref, withParams } from '@/lib/routes';
import { milestonesFromActions, progressFromActions, SHORT_STAGE, stagesFor, type Progress, type Stage } from '@/lib/status';
import type { RollCall } from '@/lib/votes';
import { AmendmentLegend, ProgressChart, SupportChart, VoteChart, type AmendmentMark, type Outcome, type ProgressRow, type SupportEvent, type VoteChartRow } from '../charts/billCharts';
import { TrackButton } from '../bills';
import { SegmentedControl, Tab, TabList, TabPanel, Tabs } from '@congress/ui';
import { Avatar, SafeHtml, Crumbs, Empty, ErrorBox, Fact, Latest, Loading, Party, photoUrl, Pill, Spacer, Stack, StagePill, Tracker, ActionsList, DetailHead } from '../ui';
import { VoteCard, type VoteRef } from '../votes';

type TabKey = 'support' | 'votes' | 'timeline' | 'actions' | 'summary';

export function BillView({ congress, type, number }: { congress: number; type: BillType; number: number }) {
  const dispatch = useAppDispatch();
  const arg = { congress, billType: type, billNumber: number };
  const billQ = useGetBillQuery(arg);
  const actionsQ = useAsync(
    () =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getBillActions.initiate({ ...arg, offset, limit }, { subscribe: false })).unwrap(),
        (r) => r.actions,
      ),
    [congress, type, number],
  );
  const [tab, setTab] = useState<TabKey>('support');

  const bill = billQ.data?.bill;
  const name = label(type, number);
  if (billQ.isLoading || actionsQ.loading) return <Loading msg={`Loading ${name}…`} />;
  if (billQ.error || actionsQ.error || !bill) return <ErrorBox error={billQ.error || actionsQ.error || 'Bill not found.'} />;
  return <BillPage bill={bill} actions={actionsQ.data || []} congress={congress} type={type} number={number} tab={tab} setTab={setTab} />;
}

function BillPage({
  bill,
  actions,
  congress,
  type,
  number,
  tab,
  setTab,
}: {
  bill: BillDetail;
  actions: BillAction[];
  congress: number;
  type: BillType;
  number: number;
  tab: TabKey;
  setTab: (t: TabKey) => void;
}) {
  const name = label(type, number);
  // Actions are reported by several source systems; collapse duplicates.
  const uniqActions = useMemo(() => {
    const seen = new Set<string>();
    return actions.filter((a) => {
      const k = `${a.actionDate}|${a.text}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [actions]);
  const progress = useMemo(() => {
    const p = progressFromActions(actions);
    if (bill.laws?.length) p.reached.add('Law');
    return p;
  }, [actions, bill.laws]);
  const stages = stagesFor(type, bill.originChamber);
  const current = bill.laws?.length ? 'Law' : progress.stage;

  // Roll-call votes, de-duplicated (the same vote is often attached to several actions).
  const votes = useMemo(() => {
    const out: VoteRef[] = [];
    const keys = new Set<string>();
    for (const a of uniqActions) {
      for (const v of a.recordedVotes || []) {
        const k = `${v.chamber}-${v.congress}-${v.sessionNumber}-${v.rollNumber}`;
        if (keys.has(k) || !v.rollNumber || !v.sessionNumber) continue;
        keys.add(k);
        out.push({
          chamber: v.chamber === 'Senate' ? 'Senate' : 'House',
          congress: v.congress ?? congress,
          session: v.sessionNumber,
          roll: v.rollNumber,
          label: a.text,
          date: a.actionDate,
          url: v.url,
        });
      }
    }
    return out;
  }, [uniqActions, congress]);

  const sponsor = bill.sponsors?.[0];
  const cosponsorCount = bill.cosponsors?.count ?? 0;
  const lastStageIdx = Math.max(...stages.map((s, i) => (progress.reached.has(s) ? i : 0)));

  const tabs: [TabKey, string, number?][] = [
    ['support', 'Supporters', cosponsorCount + (sponsor ? 1 : 0)],
    ['votes', 'Votes', votes.length],
    ['timeline', 'Timeline'],
    ['actions', 'Actions', uniqActions.length],
    ['summary', 'Summary'],
  ];

  return (
    <>
      <Crumbs items={[[`${ordinal(congress)} Congress`, withParams('/', { congress })], [name, null]]} />
      <Stack>
        <DetailHead
          kicker={`${name} · ${ordinal(congress)} Congress`}
          title={bill.title}
          side={<TrackButton congress={congress} type={type} number={number} />}
          facts={
            <>
              <span>
                Status <StagePill stage={current} />
              </span>
              {sponsor && (
                <Fact name="Sponsor">
                  <Link href={memberHref(sponsor.bioguideId)}>{sponsor.fullName}</Link>
                </Fact>
              )}
              <Fact name="Introduced">{day(bill.introducedDate)}</Fact>
              <Fact name="Policy area">{bill.policyArea?.name}</Fact>
              <Fact name="Law">{bill.laws?.map((l) => `${l.type} ${l.number}`).join(', ')}</Fact>
              <span>
                <a href={bill.legislationUrl || `https://www.congress.gov/bill/${ordinal(congress)}-congress`} target="_blank" rel="noopener">
                  congress.gov ↗
                </a>
              </span>
            </>
          }
        />

        <section className="card px-[18px] py-4">
          <Tracker
            steps={stages.map((s, i) => {
              const halted = !!progress.terminal && i === lastStageIdx + 1;
              const text = halted ? (progress.terminal as string) : s;
              return { name: text, short: SHORT_STAGE[text] || text, done: progress.reached.has(s) || i < lastStageIdx, current: i === lastStageIdx, law: s === 'Law', halted };
            })}
          />
          {bill.latestAction && <Latest date={bill.latestAction.actionDate} text={bill.latestAction.text} />}
        </section>

        <Tabs className="card" selectedKey={tab} onSelectionChange={(k) => setTab(k as TabKey)}>
          <TabList aria-label="Bill details">
            {tabs.map(([k, text, count]) => (
              <Tab key={k} id={k} count={count}>
                {text}
              </Tab>
            ))}
          </TabList>
          {tabs.map(([k]) => (
            <TabPanel key={k} id={k} className="px-[18px] py-4">
              {k === 'support' && <SupportersTab bill={bill} congress={congress} type={type} number={number} />}
              {k === 'votes' && <VotesTab votes={votes} />}
              {k === 'timeline' && <TimelineTab bill={bill} congress={congress} type={type} number={number} actions={uniqActions} stages={stages} progress={progress} />}
              {k === 'actions' && <ActionsList actions={uniqActions} />}
              {k === 'summary' && <SummaryTab congress={congress} type={type} number={number} />}
            </TabPanel>
          ))}
        </Tabs>
      </Stack>
    </>
  );
}

// ---------- supporters ----------

function PartyBar({ counts, total }: { counts: Partial<Record<PartyKey, number>>; total: number }) {
  const pct = (n: number) => (total ? (n / total) * 100 : 0);
  return (
    <>
      <div className="breakdown">
        {(['D', 'R', 'I'] as PartyKey[]).map((p) => (
          <span key={p} style={{ width: `${pct(counts[p] || 0)}%`, background: `var(--${p === 'D' ? 'dem' : p === 'R' ? 'rep' : 'ind'})` }} />
        ))}
      </div>
      <div className="legend">
        <span>
          <i style={{ background: 'var(--dem)' }} />
          Democrats {counts.D || 0}
        </span>
        <span>
          <i style={{ background: 'var(--rep)' }} />
          Republicans {counts.R || 0}
        </span>
        {!!counts.I && (
          <span>
            <i style={{ background: 'var(--ind)' }} />
            Independents {counts.I}
          </span>
        )}
      </div>
    </>
  );
}

function PersonCard({ c }: { c: BillCosponsor }) {
  const sub = [
    c.state && `${c.state}${c.district ? '-' + c.district : ''}`,
    c.sponsorshipWithdrawnDate ? `withdrew ${day(c.sponsorshipWithdrawnDate)}` : c.isOriginalCosponsor ? 'original cosponsor' : c.sponsorshipDate && `joined ${day(c.sponsorshipDate)}`,
  ]
    .filter(Boolean)
    .join(' · ');
  const name = c.fullName ? c.fullName.replace(/\s*\[.*\]$/, '') : `${c.firstName} ${c.lastName}`;
  return (
    <Link className={`person ${c.sponsorshipWithdrawnDate ? 'opacity-55' : ''}`} href={memberHref(c.bioguideId)}>
      <Party party={c.party} />
      <span>
        <span className="font-medium">{name}</span>
        <br />
        <span className="text-small text-muted">{sub}</span>
      </span>
    </Link>
  );
}

function SupportersTab({ bill, congress, type, number }: { bill: BillDetail; congress: number; type: BillType; number: number }) {
  const dispatch = useAppDispatch();
  const sponsor = bill.sponsors?.[0];
  const cosponsorCount = bill.cosponsors?.count ?? 0;
  const q = useAsync(
    () =>
      allPages(
        (offset, limit) =>
          dispatch(congressApi.endpoints.getBillCosponsors.initiate({ congress, billType: type, billNumber: number, offset, limit }, { subscribe: false })).unwrap(),
        (r) => r.cosponsors,
      ),
    [congress, type, number],
    cosponsorCount > 0,
  );
  const [filter, setFilter] = useState<string>('all');
  if (q.loading) return <Loading msg="Loading sponsors…" />;
  if (q.error) return <ErrorBox error={q.error} />;

  const cosponsors = q.data || [];
  const active = cosponsors.filter((c) => !c.sponsorshipWithdrawnDate);
  const withdrawn = cosponsors.filter((c) => c.sponsorshipWithdrawnDate);
  const supporters = [...(sponsor ? [sponsor] : []), ...active];
  const counts: Partial<Record<PartyKey, number>> = {};
  for (const s of supporters) counts[partyKey(s.party)] = (counts[partyKey(s.party)] || 0) + 1;
  const bipartisan = counts.D && counts.R;
  const list = (filter === 'withdrawn' ? withdrawn : active).filter((c) => filter === 'all' || filter === 'withdrawn' || partyKey(c.party) === filter);

  const events: SupportEvent[] = [];
  if (sponsor && bill.introducedDate) events.push({ t: toT(bill.introducedDate), party: partyKey(sponsor.party), delta: 1, name: `${sponsor.fullName} (sponsor)` });
  for (const c of cosponsors) {
    const ev = { party: partyKey(c.party), name: c.fullName || `${c.firstName} ${c.lastName}` };
    if (c.sponsorshipDate) events.push({ ...ev, t: toT(c.sponsorshipDate), delta: 1 });
    if (c.sponsorshipWithdrawnDate) events.push({ ...ev, t: toT(c.sponsorshipWithdrawnDate), delta: -1 });
  }
  const end = bill.latestAction?.actionDate ? toT(bill.latestAction.actionDate) : 0;

  const filters: [string, string][] = [['all', 'All'], ['D', 'Dem'], ['R', 'Rep']];
  if (counts.I) filters.push(['I', 'Ind']);
  if (withdrawn.length) filters.push(['withdrawn', `Withdrawn (${withdrawn.length})`]);

  return (
    <Stack>
      {sponsor && (
        <Link className="flex items-center gap-3.5 rounded-card bg-surface-2 p-3.5 text-inherit hover:no-underline" href={memberHref(sponsor.bioguideId)}>
          <Avatar url={photoUrl(sponsor.bioguideId)} name={sponsor.fullName} />
          <div>
            <div className="text-small text-muted">Sponsor</div>
            <div className="font-semibold text-ink">{sponsor.fullName}</div>
          </div>
          <Spacer />
          <Party party={sponsor.party} />
        </Link>
      )}
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h3>Support by party</h3>
          {supporters.length > 1 && <Pill tone={bipartisan ? 'passed' : 'neutral'}>{bipartisan ? 'Bipartisan' : 'Single-party'}</Pill>}
          <Spacer />
          <span className="text-small text-muted">
            Sponsor + {active.length} active cosponsor{active.length === 1 ? '' : 's'}
          </span>
        </div>
        <PartyBar counts={counts} total={supporters.length} />
      </div>
      {cosponsors.length > 0 && (
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h3>Support over time</h3>
            <Spacer />
            <span className="text-small text-muted">Sponsor and cosponsors by the date they signed on, less withdrawals</span>
          </div>
          <SupportChart events={events} start={events[0]?.t ?? end} end={end} />
        </div>
      )}
      <div>
        <div className="mb-2.5 flex flex-wrap items-center gap-3">
          <h3>Cosponsors</h3>
          <Spacer />
          <SegmentedControl aria-label="Show cosponsors" options={filters} value={filter} onChange={setFilter} />
        </div>
        {list.length ? (
          <div className="people">
            {list.map((c) => (
              <PersonCard key={`${c.bioguideId}-${c.sponsorshipDate}`} c={c} />
            ))}
          </div>
        ) : (
          <Empty>No cosponsors{filter === 'all' ? '' : ' in this group'}.</Empty>
        )}
      </div>
    </Stack>
  );
}

// ---------- votes ----------

function VotesTab({ votes }: { votes: VoteRef[] }) {
  const [loaded, setLoaded] = useState<Map<number, RollCall>>(new Map());
  const onLoaded = useCallback((i: number, d: RollCall) => setLoaded((m) => (m.get(i) === d ? m : new Map(m).set(i, d))), []);
  const handlers = useMemo(() => votes.map((_, i) => (d: RollCall) => onLoaded(i, d)), [votes, onLoaded]);

  if (!votes.length)
    return (
      <Empty>
        No recorded roll-call votes on this bill yet.
        <br />
        <span className="text-small">Many measures pass by voice vote or unanimous consent, which don&apos;t record individual votes.</span>
      </Empty>
    );

  const chartable = votes.length > 1;
  const rows = [...loaded.entries()]
    .map(([i, data]) => ({ i, v: votes[i], data }))
    .sort((a, b) => String(a.v.date).localeCompare(String(b.v.date)) || a.v.roll - b.v.roll);
  const chartRows: VoteChartRow[] = rows.map(({ v, data }) => {
    const parties: VoteChartRow['parties'] = {};
    for (const m of data.members) {
      const c = (parties[partyKey(m.party)] ??= { yes: 0, no: 0 });
      if (m.vote === 'Yes') c.yes++;
      else if (m.vote === 'No') c.no++;
    }
    return {
      label: `${v.chamber} #${v.roll}`,
      short: new Date(toT(v.date)).toLocaleDateString(undefined, { timeZone: 'UTC', month: 'short', day: 'numeric' }),
      date: fmtDay(toT(v.date)),
      question: data.question || v.label || '',
      result: data.result,
      parties,
    };
  });

  return (
    <>
      {chartable && (loaded.size < votes.length || rows.length >= 2) && (
        <div className="mb-[18px] border-b border-line pb-4">
          <div className="flex flex-wrap items-center gap-3">
            <h3>Yes share by party</h3>
            <Spacer />
            <span className="text-small text-muted">Of members voting Yes or No, in date order</span>
          </div>
          {rows.length >= 2 ? (
            <VoteChart votes={chartRows} onSelect={(k) => document.getElementById(`vote-${rows[k].i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />
          ) : (
            <Loading msg="Loading roll calls…" />
          )}
        </div>
      )}
      <div className="flex flex-col gap-3">
        {votes.map((v, i) => (
          <VoteCard key={`${v.chamber}-${v.session}-${v.roll}`} id={`vote-${i}`} vref={v} onLoaded={handlers[i]} />
        ))}
      </div>
    </>
  );
}

// ---------- timeline ----------

const STAGE_LABEL: Record<string, string> = {
  Introduced: 'Introduced', Committee: 'Committee', 'Passed House': 'Passed House', 'Passed Senate': 'Passed Senate',
  'To President': 'To President', Law: 'Became law', Vetoed: 'Vetoed', Failed: 'Failed',
};
const amendmentOutcome = (text = ''): Outcome =>
  /not agreed|failed|rejected|tabled|fell|ruled out of order/i.test(text) ? 'Rejected' : /agreed to|adopted/i.test(text) ? 'Adopted' : 'Other';

function TimelineTab({
  bill,
  congress,
  type,
  number,
  actions,
  stages,
  progress,
}: {
  bill: BillDetail;
  congress: number;
  type: BillType;
  number: number;
  actions: BillAction[];
  stages: Stage[];
  progress: Progress;
}) {
  const dispatch = useAppDispatch();
  const amendmentCount = bill.amendments?.count ?? 0;
  const q = useAsync(
    () =>
      allPages(
        (offset, limit) =>
          dispatch(congressApi.endpoints.getBillAmendments.initiate({ congress, billType: type, billNumber: number, offset, limit }, { subscribe: false })).unwrap(),
        (r) => r.amendments,
      ),
    [congress, type, number],
    amendmentCount > 0,
  );
  if (q.loading) return <Loading msg={amendmentCount ? 'Loading amendments…' : 'Building timeline…'} />;
  if (q.error) return <ErrorBox error={q.error} />;
  if (!actions.length) return <Empty>No actions recorded yet.</Empty>;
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
    <>
      <div className="flex flex-wrap items-center gap-3">
        <h3>Progress and amendments</h3>
        <Spacer />
        <span className="text-small text-muted">
          {fmtDay(firstT)} – {fmtDay(lastActionT)} · {spanDays.toLocaleString()} day{spanDays === 1 ? '' : 's'}
        </span>
      </div>
      <p className="mt-1 mb-2.5 text-small text-muted">Bars show how long the bill sat at each stage. Hover or tap any mark for details.</p>
      {datedAmdts.length > 0 && <AmendmentLegend />}
      <ProgressChart rows={rows} actions={[...byDay.values()]} amendments={datedAmdts} />
      {amendments.length > 0 && (
        <p className="mt-2 mb-0 text-small text-muted">
          Amendments are placed at the date of their latest action.
          {undated ? ` ${undated.toLocaleString()} with no recorded action ${undated === 1 ? 'is' : 'are'} not shown.` : ''}
          {amendments.length < amendmentCount ? ` Showing the first ${amendments.length.toLocaleString()} of ${amendmentCount.toLocaleString()}.` : ''}
        </p>
      )}
    </>
  );
}

// ---------- summary ----------

function SummaryTab({ congress, type, number }: { congress: number; type: BillType; number: number }) {
  const q = useGetBillSummariesQuery({ congress, billType: type, billNumber: number });
  const s = useMemo(
    () => [...(q.data?.summaries || [])].sort((a, b) => String(b.updateDate).localeCompare(String(a.updateDate)))[0],
    [q.data],
  );
  if (q.isLoading) return <Loading msg="Loading summary…" />;
  if (q.error) return <ErrorBox error={q.error} />;
  if (!s)
    return <Empty>No CRS summary yet. Summaries are written by the Congressional Research Service and often lag introduction by weeks.</Empty>;
  return (
    <>
      <div className="mb-2.5 text-small text-muted">
        {s.actionDesc || 'Summary'} · {day(s.actionDate)} · Congressional Research Service
      </div>
      <SafeHtml html={s.text || ''} />
    </>
  );
}

