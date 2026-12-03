'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pill } from '@congress/ui';
import { clip, day, fmtDay, partyKey, PARTY_NAME, toT, type PartyKey } from '@congress/core/format';
import { voteHref } from '@congress/core/routes';
import type { RollCall } from '@congress/core/votes';
import { VoteChart, type VoteChartRow } from '../../charts/billCharts';
import { KeyRequired, PanelHead } from '../../page';
import { useDemoKey } from '@congress/core/store';
import { Empty, ErrorBox, Loading } from '../../ui';
import { tallyByParty, useRollCall, type VoteRef } from '../../votes';

// The Votes tab: Yes share by party across the bill's roll calls, then one row per roll
// call with its totals and party split, linking to the roll-call page (members, map).

const PARTIES: PartyKey[] = ['D', 'R', 'I'];
const PARTY_BG: Record<PartyKey, string> = { D: 'bg-dem', R: 'bg-rep', I: 'bg-ind' };
const voteName = (v: VoteRef) => (v.chamber === 'House' ? `House · Roll no. ${v.roll}` : `Senate · Record vote ${v.roll}`);

export function VotesTab({ votes }: { votes: VoteRef[] }) {
  const [loaded, setLoaded] = useState<Map<number, RollCall>>(new Map());
  const onLoaded = useCallback((i: number, d: RollCall) => setLoaded((m) => (m.get(i) === d ? m : new Map(m).set(i, d))), []);
  const handlers = useMemo(() => votes.map((_, i) => (d: RollCall) => onLoaded(i, d)), [votes, onLoaded]);
  const demoKey = useDemoKey();

  if (!votes.length)
    return (
      <Empty>
        No recorded roll-call votes on this bill yet.
        <br />
        <span className="text-small">Many measures pass by voice vote or unanimous consent, which don&apos;t record individual votes.</span>
      </Empty>
    );

  // On the DEMO_KEY each roll call would be its own request: list them as links only.
  if (demoKey)
    return (
      <div className="flex flex-col gap-5">
        <PanelHead as="h3" title="Roll-call votes" blurb="Every recorded vote on this bill, oldest first" />
        {votes.length > 1 && <KeyRequired what="The Yes share by party chart" />}
        {votes.map((v) => (
          <div key={`${v.chamber}-${v.session}-${v.roll}`} className="flex flex-col gap-1">
            <span className="flex flex-wrap items-baseline gap-x-4 text-control">
              <Link href={voteHref(v.chamber, v.congress, v.session, v.roll)} className="font-semibold">
                {voteName(v)}
              </Link>
              <span className="num text-muted">{day(v.date)}</span>
            </span>
            {v.label && <span className="text-small text-muted">{clip(v.label, 220)}</span>}
          </div>
        ))}
      </div>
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
    <div className="flex flex-col gap-5">
      <PanelHead as="h3" title="Roll-call votes" blurb="Every recorded vote on this bill, oldest first" />
      {chartable && (loaded.size < votes.length || rows.length >= 2) && (
        <div className="flex flex-col gap-2 border-b border-line pb-4">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h4 className="font-sans text-control font-semibold">Yes share by party</h4>
            <span className="text-small text-muted">Of members voting Yes or No, in date order</span>
          </div>
          {rows.length >= 2 ? (
            <VoteChart votes={chartRows} onSelect={(k) => document.getElementById(`vote-${rows[k].i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })} />
          ) : (
            <Loading msg="Loading roll calls…" />
          )}
        </div>
      )}
      <div className="flex flex-col gap-5">
        {votes.map((v, i) => (
          <VoteRow key={`${v.chamber}-${v.session}-${v.roll}`} id={`vote-${i}`} vref={v} onLoaded={handlers[i]} />
        ))}
      </div>
    </div>
  );
}

function VoteRow({ vref: v, id, onLoaded }: { vref: VoteRef; id: string; onLoaded: (d: RollCall) => void }) {
  const { data, error, isLoading } = useRollCall(v);
  useEffect(() => {
    if (data) onLoaded(data);
  }, [data, onLoaded]);
  const href = voteHref(v.chamber, v.congress, v.session, v.roll);
  const head = (
    <span className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-control">
      <Link href={href} className="font-semibold">
        {voteName(v)}
      </Link>
      <span className="num text-muted">{day(v.date)}</span>
      {data && (
        <span className="num ml-auto">
          <span className="font-bold text-yes">{tallyByParty(data).all.Yes} Yes</span> · <span className="font-bold text-no">{tallyByParty(data).all.No} No</span>
        </span>
      )}
    </span>
  );

  if (isLoading)
    return (
      <div id={id} className="flex flex-col gap-2">
        {head}
        <Loading msg="Loading how members voted…" />
      </div>
    );
  if (error || !data)
    return (
      <div id={id} className="flex flex-col gap-2">
        {head}
        {v.label && <span className="text-small text-muted">{clip(v.label, 220)}</span>}
        <ErrorBox error={v.chamber === 'House' && v.congress < 115 ? 'The congress.gov API has House roll calls from the 115th Congress (2017) on.' : error || 'Roll call not available.'} />
        {v.url && (
          <a href={v.url} target="_blank" rel="noopener" className="text-small">
            Open the official roll call ↗
          </a>
        )}
      </div>
    );

  const t = tallyByParty(data);
  const total = t.all.Yes + t.all.No;
  const w = (n: number) => `${total ? (n / total) * 100 : 0}%`;
  const parties = PARTIES.filter((p) => t[p].Yes + t[p].No);
  return (
    <div id={id} className="flex scroll-mt-4 flex-col gap-2">
      {head}
      <span className="flex flex-wrap items-center gap-2 text-small text-muted">
        <Pill tone={/pass|agreed|confirmed/i.test(data.result) ? 'law' : /fail|reject/i.test(data.result) ? 'bad' : 'neutral'}>{data.result}</Pill>
        {clip(data.question || v.label, 220)}
      </span>
      <span role="img" aria-label={`${v.chamber}: ${t.all.Yes} Yes, ${t.all.No} No`} className="flex h-3.5 overflow-hidden rounded-tag bg-surface-2">
        {parties.map((p) => (
          <span key={`y${p}`} className={PARTY_BG[p]} style={{ width: w(t[p].Yes) }} />
        ))}
        {parties.map((p) => (
          <span key={`n${p}`} className={`${PARTY_BG[p]} opacity-35`} style={{ width: w(t[p].No) }} />
        ))}
      </span>
      <span className="text-small text-muted">
        {parties.map((p) => `${PARTY_NAME[p]} ${t[p].Yes} Yes, ${t[p].No} No`).join(' · ')}
        {' · '}
        <Link href={href}>How each member voted</Link>
      </span>
    </div>
  );
}
