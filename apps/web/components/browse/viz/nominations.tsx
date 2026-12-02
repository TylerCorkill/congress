'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { congressApi as api } from '@congress/api/generated';
import type * as G from '@congress/api/generated';
import { useGetSenateVoteListQuery } from '@/store/senateApi';
import { useAppDispatch, useDemoKey } from '@/store/hooks';
import { allPages, useAsync, useNow } from '@/lib/fetching';
import { congressStart, daysBetween, fmtDay, median, ordinal, toT, todayIso } from '@/lib/format';
import { BarRows, MarginsChart, ShareBar, type BarRow, type MarginVote } from '../../charts/viz';
import { SegmentedControl } from '@congress/ui';
import { ErrorBox, Loading } from '../../ui';
import { type VizProps, sub0, run, VizCard, NeedKey } from './shared';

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
