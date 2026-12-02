'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';
import { congressApi as api } from '@congress/api/generated';
import type * as G from '@congress/api/generated';
import { useGetSenateVoteListQuery } from '@/store/senateApi';
import { useAppDispatch, useDemoKey } from '@/store/hooks';
import type { AppDispatch } from '@/store/store';
import { allPages, pool, useAsync, useNow, useThrottled } from '@/lib/fetching';
import { congressStart, DAY_MS, dateTime, daysBetween, fmtDay, join, lc, legLabel, longDay, median, ordinal, PAGE_SIZE, toT, todayIso } from '@/lib/format';
import { houseVoteHref } from '@/lib/routes';
import { BarRows, CalendarHeatmap, MarginsChart, PartyMap, RECORD_SECTIONS, RecordChart, ShareBar, type BarRow, type CalendarStrip, type MarginVote, type PartyPoint, type RecordPages } from '../charts/viz';
import { TipTable } from '../charts/core';
import { Button, SegmentedControl, Tooltip } from '@congress/ui';
import { ErrorBox, Loading, Spacer } from '../ui';
import { MeetingStatusPill } from './common';

// Charts above a Browse collection's list. Each gets the rows' detail records the
// list already fetches (`details`), and can swap the list for a subset it loaded
// itself (`showItems`). `clearSignal` changes when the list asks it to unpick.

export type VizProps<T, D> = {
  congress: number;
  sub: string;
  total: number;
  items: T[];
  details: Map<string, D | null>;
  showItems: (subset: T[] | null, note?: string) => void;
  clearSignal: number;
};

const sub0 = { subscribe: false } as const;
const run = <R,>(dispatch: AppDispatch, action: unknown) => (dispatch(action as never) as unknown as { unwrap: () => Promise<R> }).unwrap();

function VizCard({ title, blurb, status, actions, children }: { title: string; blurb: string; status?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="card px-[18px] py-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-sans text-heading">{title}</h2>
        <Spacer />
        <span className="text-small text-muted">{status}</span>
        {actions}
      </div>
      <p className="mt-1 mb-2.5 text-small text-muted">{blurb}</p>
      {children}
    </section>
  );
}
const NeedKey = () => <div className="px-4 py-10 text-center text-small text-muted">This chart needs its own API key (the shared DEMO_KEY can’t afford the requests).</div>;

// ---------- House roll calls: party-line map ----------

type HouseVoteDetail = G.GetHouseVoteByCongressSessionAndVoteNumberApiResponse;
type HouseVoteItem = NonNullable<G.GetHouseVotesByCongressApiResponse['houseRollCallVotes']>[number];

export function HouseVotesViz({ congress, sub, total, details }: VizProps<HouseVoteItem, HouseVoteDetail>) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const [extra, setExtra] = useState<Map<string, HouseVoteDetail>>(new Map());
  const [loadingAll, setLoadingAll] = useState<'idle' | 'loading' | 'done'>('idle');

  const all = useThrottled(useMemo(() => [...details.values(), ...extra.values()], [details, extra]));
  const points = useMemo(() => {
    const seen = new Set<string>();
    const out: (PartyPoint & { href: string })[] = [];
    for (const d of all) {
      const v = d?.houseRollCallVote;
      if (!v) continue;
      const k = `${v.sessionNumber}-${v.rollCallNumber}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const party = (t: string) => (v.votePartyTotal || []).find((p) => (p.party?.type || p.voteParty) === t);
      const share = (p?: { yeaTotal?: number; nayTotal?: number }) => (p && (p.yeaTotal || 0) + (p.nayTotal || 0) ? (p.yeaTotal || 0) / ((p.yeaTotal || 0) + (p.nayTotal || 0)) : null);
      const D = party('D');
      const R = party('R');
      const sd = share(D);
      const sr = share(R);
      if (sd == null || sr == null) continue; // quorum calls etc.
      const leg = v.legislationType ? legLabel(v.legislationType, v.legislationNumber) : '';
      out.push({
        d: sd,
        r: sr,
        passed: !/fail|reject|not agreed/i.test(v.result || ''),
        href: houseVoteHref(v.congress, v.sessionNumber, v.rollCallNumber),
        tip: (
          <>
            <b>
              Roll {v.rollCallNumber} · {dateTime(v.startDate)}
            </b>
            <div>{join(v.voteQuestion, leg)}</div>
            <div className="muted">{v.result}</div>
            <TipTable
              rows={[
                ['var(--c-R)', 'Republicans', `${R?.yeaTotal}–${R?.nayTotal}`, `${Math.round(sr * 100)}% yea`],
                ['var(--c-D)', 'Democrats', `${D?.yeaTotal}–${D?.nayTotal}`, `${Math.round(sd * 100)}% yea`],
              ]}
            />
            <div className="muted">Click to open</div>
          </>
        ),
      });
    }
    return out;
  }, [all]);

  const mapAll = async () => {
    setLoadingAll('loading');
    const s = Number(sub) as 1 | 2;
    const list = await allPages(
      (offset, limit) =>
        run<G.GetHouseVotesByCongressApiResponse>(
          dispatch,
          sub
            ? api.endpoints.getHouseVotesByCongressAndSession.initiate({ congress, session: s, offset, limit }, sub0)
            : api.endpoints.getHouseVotesByCongress.initiate({ congress, offset, limit }, sub0),
        ),
      (r) => r.houseRollCallVotes,
      { maxPages: 12 },
    );
    await pool(list, 6, async (v) => {
      const d = await run<HouseVoteDetail>(
        dispatch,
        api.endpoints.getHouseVoteByCongressSessionAndVoteNumber.initiate({ congress, session: Number(v.sessionNumber) as 1 | 2, voteNumber: Number(v.rollCallNumber) }, sub0),
      );
      setExtra((m) => new Map(m).set(`${v.sessionNumber}-${v.rollCallNumber}`, d));
    });
    setLoadingAll('done');
  };

  return (
    <VizCard
      title="Party-line map"
      blurb="Each dot is a roll call, placed by the share of voting Democrats and Republicans who voted Yea. Consensus votes sit top right; party-line votes in the opposite corners. Click a dot to open it."
      status={!demoKey && `${points.length.toLocaleString()} of ${total.toLocaleString()} mapped`}
      actions={
        !demoKey &&
        total > PAGE_SIZE &&
        loadingAll !== 'done' && (
          <Button variant="primary" isDisabled={loadingAll === 'loading'} onPress={mapAll}>
            {loadingAll === 'loading' ? 'Loading…' : `Map all ${total.toLocaleString()} votes`}
          </Button>
        )
      }
    >
      {demoKey ? <NeedKey /> : <PartyMap points={points} onSelect={(i) => router.push(points[i].href)} />}
    </VizCard>
  );
}

// ---------- nominations: pipeline + Senate vote margins ----------

type NominationItem = NonNullable<G.GetNominationsByCongressApiResponse['nominations']>[number];

const NOM_STATUS: [string, string, string, string][] = [
  ['committee', 'In committee', 'var(--c-other)', 'waiting'],
  ['hearing', 'Hearing held', 'var(--c-I)', 'waiting'],
  ['calendar', 'Reported, awaiting floor', 'var(--accent)', 'waiting'],
  ['confirmed', 'Confirmed', 'var(--success)', 'to confirm'],
  ['withdrawn', 'Withdrawn', 'var(--c-fail)', 'until withdrawn'],
  ['returned', 'Returned to the President', 'var(--c-fail)', 'until returned'],
  ['rejected', 'Rejected', 'var(--no)', 'until rejected'],
];
function nomStatusKey(n: NominationItem) {
  const t = n.latestAction?.text || '';
  if (/confirmed/i.test(t)) return 'confirmed';
  if (/withdraw/i.test(t)) return 'withdrawn';
  if (/returned to the president/i.test(t)) return 'returned';
  if (/rejected|failed/i.test(t)) return 'rejected';
  if (/reported|placed on .*calendar|discharged/i.test(t)) return 'calendar';
  if (/hearings? held/i.test(t)) return 'hearing';
  return 'committee';
}

export function NominationsViz({ congress, total, showItems, clearSignal }: VizProps<NominationItem, unknown>) {
  const demoKey = useDemoKey();
  return (
    <>
      {demoKey ? (
        <VizCard title="Where nominations stand" blurb="Every nomination in this Congress by its latest action.">
          <NeedKey />
        </VizCard>
      ) : (
        <NominationPipeline congress={congress} total={total} showItems={showItems} clearSignal={clearSignal} />
      )}
      <NominationMargins congress={congress} />
    </>
  );
}

function NominationPipeline({ congress, total, showItems, clearSignal }: Pick<VizProps<NominationItem, unknown>, 'congress' | 'total' | 'showItems' | 'clearSignal'>) {
  const dispatch = useAppDispatch();
  const [loaded, setLoaded] = useState(0);
  const q = useAsync(
    (signal) =>
      allPages(
        async (offset, limit) => {
          const r = await run<G.GetNominationsByCongressApiResponse>(dispatch, api.endpoints.getNominationsByCongress.initiate({ congress, offset, limit }, sub0));
          setLoaded(offset + (r.nominations?.length || 0));
          return r;
        },
        (r) => r.nominations,
        { maxPages: 20, signal },
      ),
    [congress],
  );
  const [split, setSplit] = useState('all');
  const [picked, setPicked] = useState<string | null>(null);
  // The list's "Show this page instead" bumps clearSignal: unpick.
  const [signal, setSignal] = useState(clearSignal);
  if (signal !== clearSignal) {
    setSignal(clearSignal);
    setPicked(null);
  }

  const all = useMemo(() => q.data || [], [q.data]);
  const splits = useMemo(() => {
    const orgs: Record<string, number> = {};
    for (const n of all) if (!n.nominationType?.isMilitary && n.organization) orgs[n.organization] = (orgs[n.organization] || 0) + 1;
    const top = Object.entries(orgs)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([o]) => [`org:${o}`, o, (n: NominationItem) => n.organization === o] as const);
    return [
      ['all', 'All', () => true] as const,
      ['civ', 'Civilian', (n: NominationItem) => !n.nominationType?.isMilitary] as const,
      ['mil', 'Military', (n: NominationItem) => !!n.nominationType?.isMilitary] as const,
      ...top,
    ];
  }, [all]);
  const current = splits.find(([k]) => k === split) || splits[0];
  const subset = all.filter(current[2]);
  const today = todayIso();
  const rows: (BarRow & { list: NominationItem[] })[] = NOM_STATUS.map(([key, lbl, color, waitWord]) => {
    const list = subset.filter((n) => nomStatusKey(n) === key);
    const end = (n: NominationItem) => (waitWord === 'waiting' ? today : n.latestAction?.actionDate);
    const m = median(list.filter((n) => n.receivedDate && end(n)).map((n) => daysBetween(n.receivedDate, end(n))));
    return { key, label: lbl, n: list.length, color, list, note: m == null ? '' : `median ${m.toLocaleString()} day${m === 1 ? '' : 's'} ${waitWord}` };
  }).filter((r) => r.n || ['committee', 'confirmed'].includes(r.key));

  const clear = () => {
    setPicked(null);
    showItems(null);
  };

  return (
    <VizCard
      title="Where nominations stand"
      blurb="Every nomination in this Congress by its latest action. Waits run from the day the Senate received it. Click a stage to list those nominations."
      status={q.loading ? `Loaded ${loaded.toLocaleString()} of ${total.toLocaleString()}` : `${subset.length.toLocaleString()} nominations`}
    >
      {q.loading ? (
        <Loading msg={`Loading ${total.toLocaleString()} nominations…`} />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : (
        <>
          <SegmentedControl
            aria-label="Group nominations by"
            className="mb-3 flex-wrap"
            options={splits.map(([k, n]) => [k, n] as [string, string])}
            value={current[0]}
            onChange={(k) => {
              setSplit(k);
              clear();
            }}
          />
          <ShareBar rows={rows} />
          <BarRows
            rows={rows}
            selected={picked}
            onPick={(k) => {
              if (picked === k) return clear();
              setPicked(k);
              const r = rows.find((x) => x.key === k)!;
              showItems(
                [...r.list].sort((a, b) => String(b.receivedDate).localeCompare(String(a.receivedDate))),
                `${r.n.toLocaleString()} ${r.label.toLowerCase()} · ${current[1]}`,
              );
              document.getElementById('items')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
          />
        </>
      )}
    </VizCard>
  );
}

function NominationMargins({ congress }: { congress: number }) {
  const router = useRouter();
  const now = useNow();
  const s1 = useGetSenateVoteListQuery({ congress, session: 1 });
  const s2 = useGetSenateVoteListQuery({ congress, session: 2 });
  const loading = s1.isLoading || s2.isLoading;
  const votes = useMemo(() => {
    return [...(s1.data?.votes || []), ...(s2.data?.votes || [])]
      .filter((v) => /PN\d/.test(v.issue) && /cloture|nomination/i.test(v.question) && v.date)
      .map((v) => {
        const kind = /cloture/i.test(v.question) ? ('cloture' as const) : ('confirm' as const);
        const id = v.issue.match(/PN(\d+(?:-\d+)?)/)![1];
        return {
          t: toT(v.date),
          margin: v.yeas - v.nays,
          kind,
          passed: /agreed|confirmed/i.test(v.result),
          href: `/nomination/${congress}/${id}`,
          tip: (
            <>
              <b>{v.title || v.issue}</b>
              <div>
                {fmtDay(toT(v.date))} · Senate roll call {v.roll}
              </div>
              <div>
                {v.yeas}–{v.nays} · {v.result}
              </div>
              <div className="muted">Click to open {v.issue}</div>
            </>
          ),
        } satisfies MarginVote & { href: string };
      });
  }, [s1.data, s2.data, congress]);
  const conf = votes.filter((v) => v.kind === 'confirm');
  const close = conf.filter((v) => Math.abs(v.margin) <= 10).length;
  const m = median(conf.map((v) => v.margin));

  return (
    <VizCard
      title="How close were the votes?"
      blurb="Every Senate cloture and confirmation vote on a nomination this Congress, by date and margin (yeas minus nays). Click a dot to open the nomination."
      status={!loading && votes.length > 0 && `${votes.length.toLocaleString()} votes`}
    >
      {loading ? (
        <Loading msg="Loading Senate votes…" />
      ) : !votes.length ? (
        s1.error && s2.error ? (
          <ErrorBox error={s1.error} />
        ) : (
          <div className="px-4 py-10 text-center text-small text-muted">No Senate votes on nominations found for the {ordinal(congress)} Congress.</div>
        )
      ) : (
        <>
          {conf.length > 0 && m != null && (
            <p className="mt-0 mb-2 text-small">
              {conf.length.toLocaleString()} confirmation votes · median margin{' '}
              <b>
                {m > 0 ? '+' : ''}
                {m}
              </b>{' '}
              · <b>{close.toLocaleString()}</b> decided by 10 votes or fewer
            </p>
          )}
          <MarginsChart votes={votes} start={congressStart(congress)} end={Math.min(now, congressStart(congress + 1))} onSelect={(i) => router.push(votes[i].href)} />
        </>
      )}
    </VizCard>
  );
}

// ---------- committee meetings: calendar heatmap ----------

type MeetingItem = NonNullable<G.GetCommitteeMeetingsByCongressApiResponse['committeeMeetings']>[number];
type MeetingDetail = G.GetCommitteeMeetingByCongressChamberAndEventIdApiResponse;
type CalMeeting = { date: string; title?: string; chamber: string; status?: string; committees: string; href: string };

const etDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

function MeetingLi({ m }: { m: CalMeeting }) {
  return (
    <li>
      <span className="min-w-[150px] text-small text-muted">{dateTime(m.date)}</span>
      <Link href={m.href} className="min-w-[220px] flex-1">
        {m.title || 'Untitled meeting'}
      </Link>
      <span className="text-small text-muted">{join(m.chamber, m.committees)}</span>
      {m.status && m.status !== 'Scheduled' && <MeetingStatusPill s={m.status} />}
    </li>
  );
}

export function MeetingsViz({ congress, sub, details }: VizProps<MeetingItem, MeetingDetail>) {
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const now = useNow();
  const [extra, setExtra] = useState<Map<string, MeetingDetail>>(new Map());
  const [fill, setFill] = useState<'idle' | 'loading' | 'done'>('idle');
  const [picked, setPicked] = useState<{ t: number; list: CalMeeting[]; strip: string } | null>(null);
  const all = useThrottled(useMemo(() => [...details.values(), ...extra.values()], [details, extra]));

  const meetings = useMemo(() => {
    const map = new Map<string, CalMeeting>();
    for (const d of all) {
      const m = d?.committeeMeeting;
      if (!m?.eventId || map.has(String(m.eventId))) continue;
      map.set(String(m.eventId), {
        date: String(m.date || ''),
        title: m.title,
        chamber: String(m.chamber || ''),
        status: m.meetingStatus,
        committees: (m.committees || []).map((c) => c.name).filter(Boolean).join(', '),
        href: `/committee-meeting/${m.congress}/${lc(m.chamber)}/${m.eventId}`,
      });
    }
    return map;
  }, [all]);

  const today = toT(todayIso());
  const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * DAY_MS;
  const weeks = 16;
  const start = monday - 13 * 7 * DAY_MS;
  const live = [...meetings.values()].filter((m) => m.date && !/cancel|postpone/i.test(m.status || ''));
  const chambers = [...new Set(live.map((m) => m.chamber))].sort((a, b) => (a === 'House' ? -1 : b === 'House' ? 1 : a.localeCompare(b)));
  const strips: CalendarStrip<CalMeeting>[] = chambers.map((name) => {
    const days = new Map<number, CalMeeting[]>();
    for (const m of live.filter((x) => x.chamber === name)) {
      const t = toT(etDay(m.date));
      if (!days.has(t)) days.set(t, []);
      days.get(t)!.push(m);
    }
    return { name, days };
  });
  const upcoming = live
    .filter((m) => Date.parse(m.date) >= now - 3 * 3600e3)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
    .slice(0, 6);

  const fillIn = async () => {
    setFill('loading');
    const list = await allPages(
      (offset, limit) =>
        run<G.GetCommitteeMeetingsByCongressApiResponse>(
          dispatch,
          sub
            ? api.endpoints.getCommitteeMeetingsByCongressAndChamber.initiate({ congress, chamber: sub as 'house', offset, limit }, sub0)
            : api.endpoints.getCommitteeMeetingsByCongress.initiate({ congress, offset, limit }, sub0),
        ),
      (r) => r.committeeMeetings,
      { maxPages: 2 },
    );
    await pool(
      list.filter((m) => !meetings.has(String(m.eventId))),
      6,
      async (m) => {
        const d = await run<MeetingDetail>(
          dispatch,
          api.endpoints.getCommitteeMeetingByCongressChamberAndEventId.initiate({ congress: Number(m.congress), chamber: lc(m.chamber) as 'house', eventId: String(m.eventId) }, sub0),
        );
        setExtra((x) => new Map(x).set(String(m.eventId), d));
      },
    );
    setFill('done');
  };

  return (
    <VizCard
      title="Committee calendar"
      blurb="Meetings per day for each chamber (canceled and postponed ones left out), built from the meetings loaded so far, most recently updated first. Click a day to list its meetings."
      status={!demoKey && `${meetings.size.toLocaleString()} meetings loaded`}
      actions={
        !demoKey &&
        fill !== 'done' && (
          <Tooltip content="Loads the 500 most recently updated meetings (one request each the first time)">
            <Button variant="primary" isDisabled={fill === 'loading'} onPress={fillIn}>
              {fill === 'loading' ? 'Loading…' : 'Fill in the calendar'}
            </Button>
          </Tooltip>
        )
      }
    >
      {demoKey ? (
        <NeedKey />
      ) : (
        <>
          {upcoming.length > 0 && (
            <>
              <h3 className="mt-1 mb-2">Coming up</h3>
              <ul className="doc-list mb-3.5">
                {upcoming.map((m) => (
                  <MeetingLi key={m.href} m={m} />
                ))}
              </ul>
            </>
          )}
          {strips.length ? (
            <CalendarHeatmap strips={strips} start={start} weeks={weeks} today={today} onPick={setPicked} />
          ) : (
            <Loading msg="Waiting for meeting details…" />
          )}
          {picked && (
            <>
              <h3 className="mt-3 mb-1.5">
                {picked.strip} · {fmtDay(picked.t)}
              </h3>
              <ul className="doc-list">
                {[...picked.list]
                  .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
                  .map((m) => (
                    <MeetingLi key={m.href} m={m} />
                  ))}
              </ul>
            </>
          )}
        </>
      )}
    </VizCard>
  );
}

// ---------- Congressional Record: pages per issue ----------

type DailyItem = NonNullable<G.GetDailyCongressionalRecordsApiResponse['dailyCongressionalRecord']>[number];
type IssueDetail = G.GetDailyCongressionalRecordIssueApiResponse;
type Issue = NonNullable<IssueDetail['issue']>;

const pageNum = (p: unknown) => Number(String(p || '').replace(/^\D+/, '')) || 0;
export function recordPages(issue: Issue): RecordPages {
  const pages: RecordPages = { senate: 0, house: 0, ext: 0, digest: 0 };
  for (const s of issue?.fullIssue?.sections || []) {
    const name = String(s.name || '');
    const k = /senate/i.test(name) ? 'senate' : /house/i.test(name) ? 'house' : /extension/i.test(name) ? 'ext' : /digest/i.test(name) ? 'digest' : null;
    if (k && s.startPage && s.endPage) pages[k] += Math.max(1, pageNum(s.endPage) - pageNum(s.startPage) + 1);
  }
  return pages;
}

export function RecordViz({ details }: VizProps<DailyItem, IssueDetail>) {
  const router = useRouter();
  const demoKey = useDemoKey();
  const list = useThrottled(
    useMemo(() => {
      const issues = new Map<string, { date: string; href: string; bar: Parameters<typeof RecordChart>[0]['issues'][number] }>();
      for (const d of details.values()) {
        const r = d?.issue;
        if (!r) continue;
        const pages = recordPages(r);
        const total = Object.values(pages).reduce((a, b) => a + b, 0);
        const date = String(r.issueDate).slice(0, 10);
        issues.set(`${r.volumeNumber}-${r.issueNumber}`, {
          date,
          href: `/daily-congressional-record/${r.volumeNumber}/${r.issueNumber}`,
          bar: {
            label: `No. ${r.issueNumber}`,
            short: new Date(date + 'T12:00:00Z').toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' }),
            pages,
            tip: (
              <>
                <b>{longDay(r.issueDate)}</b>
                <div>
                  Vol. {r.volumeNumber}, No. {r.issueNumber} · {total} pages
                </div>
                <TipTable rows={RECORD_SECTIONS.filter(([k]) => pages[k]).map(([k, n, c]) => [c, n, pages[k]])} />
                <div className="muted">Click to open the issue</div>
              </>
            ),
          },
        });
      }
      return [...issues.values()].sort((a, b) => a.date.localeCompare(b.date));
    }, [details]),
  );
  return (
    <VizCard
      title="Pages per issue"
      blurb="How long each issue on this page ran, by section. A long Senate section usually means a floor fight; a long House section, a big vote series. Click a bar to open the issue."
    >
      {demoKey ? (
        <NeedKey />
      ) : list.length ? (
        <RecordChart issues={list.map((x) => x.bar)} onSelect={(i) => router.push(list[i].href)} />
      ) : (
        <Loading msg="Loading issues…" />
      )}
    </VizCard>
  );
}

