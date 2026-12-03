'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { congressApi as api } from '@congress/api/generated';
import type * as G from '@congress/api/generated';
import { useGetSenateVoteListQuery } from '@congress/core/store';
import { useAppDispatch } from '@congress/core/store';
import { allPages, useAsync, useNow } from '@congress/core/fetching';
import { congressStart, daysBetween, fmtDay, median, ordinal, toT } from '@congress/core/format';
import { MarginsChart, type MarginVote } from '../../charts/viz';
import { cx, SegmentedControl } from '@congress/ui';
import { ErrorBox, Loading } from '../../ui';
import { ChartCard, NeedsKey } from '../../page';
import { type VizProps, sub0, run } from './shared';

// ---------- nominations: pipeline + Senate vote margins ----------

type NominationItem = NonNullable<G.GetNominationsByCongressApiResponse['nominations']>[number];

// Stages in pipeline order: key, label, color, how the wait is described. Hearing sits
// between committee grey and the accent as a light blue step (no token fits).
const NOM_STATUS: [string, string, string, string][] = [
  ['committee', 'In committee', 'var(--c-other)', 'waiting'],
  ['hearing', 'Hearing held', 'var(--color-blue-300)', 'waiting'],
  ['calendar', 'Reported, awaiting floor', 'var(--accent)', 'waiting'],
  ['confirmed', 'Confirmed', 'var(--success)', 'to confirm'],
  ['withdrawn', 'Withdrawn', 'var(--c-fail)', 'until withdrawn'],
  ['returned', 'Returned to the President', 'var(--danger)', 'until returned'],
  ['rejected', 'Rejected', 'var(--danger)', 'until rejected'],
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

const PIPELINE_TITLE = 'Where nominations stand';

export function NominationsViz({ congress, total, showItems, clearSignal }: VizProps<NominationItem, unknown>) {
  return (
    <>
      <NeedsKey what="This chart">
        <NominationPipeline congress={congress} total={total} showItems={showItems} clearSignal={clearSignal} />
      </NeedsKey>
      <NominationMargins congress={congress} />
    </>
  );
}

type Stage = { key: string; label: string; n: number; color: string; note: string; list: NominationItem[] };

function NominationPipeline({ congress, total, showItems, clearSignal }: Pick<VizProps<NominationItem, unknown>, 'congress' | 'total' | 'showItems' | 'clearSignal'>) {
  const dispatch = useAppDispatch();
  const now = useNow();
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
  const today = new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  const stages: Stage[] = NOM_STATUS.map(([key, lbl, color, waitWord]) => {
    const list = subset.filter((n) => nomStatusKey(n) === key);
    const end = (n: NominationItem) => (waitWord === 'waiting' ? today : n.latestAction?.actionDate);
    const m = median(list.filter((n) => n.receivedDate && end(n)).map((n) => daysBetween(n.receivedDate, end(n))));
    return { key, label: lbl, n: list.length, color, list, note: m == null ? '' : `median ${m.toLocaleString()} day${m === 1 ? '' : 's'} ${waitWord}` };
  }).filter((r) => r.n || ['committee', 'confirmed'].includes(r.key));
  const sum = stages.reduce((a, r) => a + r.n, 0) || 1;

  const clear = () => {
    setPicked(null);
    showItems(null);
  };
  const pick = (k: string) => {
    if (picked === k) return clear();
    setPicked(k);
    const r = stages.find((x) => x.key === k)!;
    showItems(
      [...r.list].sort((a, b) => String(b.receivedDate).localeCompare(String(a.receivedDate))),
      `${r.n.toLocaleString()} ${r.label.toLowerCase()} · ${current[1]}`,
    );
    document.getElementById('items')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <ChartCard
      title={PIPELINE_TITLE}
      blurb="Every nomination in this Congress by its latest action; waits run from the day the Senate received it. Click a stage to list those nominations."
      legend={<span className="num text-small text-muted">{q.loading ? `Loaded ${loaded.toLocaleString()} of ${total.toLocaleString()}` : `${subset.length.toLocaleString()} nominations`}</span>}
      hideable
    >
      {q.loading ? (
        <Loading msg={`Loading ${total.toLocaleString()} nominations…`} />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : (
        <>
          <SegmentedControl
            aria-label="Group nominations by"
            className="flex-wrap self-start"
            options={splits.map(([k, n]) => [k, n] as [string, string])}
            value={current[0]}
            onChange={(k) => {
              setSplit(k);
              clear();
            }}
          />
          {/* One bar split by stage; each segment is a button that lists its nominations. */}
          <div className="flex h-9 gap-0.5 overflow-hidden rounded-control" role="group" aria-label="Nominations by stage">
            {stages
              .filter((r) => r.n)
              .map((r) => (
                <button
                  key={r.key}
                  type="button"
                  aria-pressed={picked === r.key}
                  aria-label={`${r.label}: ${r.n.toLocaleString()}`}
                  title={`${r.label}: ${r.n.toLocaleString()}`}
                  onClick={() => pick(r.key)}
                  className={cx('min-w-1 cursor-pointer border-0 p-0 transition-opacity', picked && picked !== r.key && 'opacity-35')}
                  style={{ width: `${(r.n / sum) * 100}%`, background: r.color }}
                />
              ))}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {stages.map((r) => (
              <button
                key={r.key}
                type="button"
                aria-pressed={picked === r.key}
                disabled={!r.n}
                onClick={() => pick(r.key)}
                className={cx(
                  'flex min-h-11 cursor-pointer flex-col items-start justify-center gap-0.5 rounded-control border-0 bg-transparent px-1.5 py-1 text-left text-small text-ink hover:bg-surface-2 disabled:cursor-default disabled:hover:bg-transparent md:min-h-0',
                  picked === r.key && 'bg-accent-soft',
                )}
              >
                <span className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="inline-block size-2.5 rounded-[2px]" style={{ background: r.color }} />
                  <span className={picked === r.key ? 'font-semibold' : undefined}>{r.label}</span>
                  <span className="num text-muted">{r.n.toLocaleString()}</span>
                </span>
                {r.note && <span className="pl-4 text-muted">{r.note}</span>}
              </button>
            ))}
          </div>
        </>
      )}
    </ChartCard>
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
    <ChartCard
      title="How close were the votes?"
      blurb="Senate cloture and confirmation votes on nominations this Congress, by date and margin (yeas minus nays). Click a dot to open the nomination."
      legend={!loading && votes.length > 0 && <span className="num text-small text-muted">{votes.length.toLocaleString()} votes</span>}
      hideable={votes.length > 0}
    >
      {loading ? (
        <Loading msg="Loading Senate votes…" />
      ) : !votes.length ? (
        s1.error && s2.error ? (
          <ErrorBox error={s1.error} />
        ) : (
          <p className="m-0 px-4 py-6 text-center text-control text-muted">No Senate votes on nominations found for the {ordinal(congress)} Congress.</p>
        )
      ) : (
        <>
          {conf.length > 0 && m != null && (
            <p className="m-0 text-control">
              <span className="num">{conf.length.toLocaleString()}</span> confirmation votes · median margin{' '}
              <b className="num">
                {m > 0 ? '+' : ''}
                {m}
              </b>{' '}
              · <b className="num">{close.toLocaleString()}</b> decided by 10 votes or fewer
            </p>
          )}
          <MarginsChart votes={votes} start={congressStart(congress)} end={Math.min(now, congressStart(congress + 1))} onSelect={(i) => router.push(votes[i].href)} />
        </>
      )}
    </ChartCard>
  );
}
