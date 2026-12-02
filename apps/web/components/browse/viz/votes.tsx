'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { congressApi as api } from '@congress/api/generated';
import type * as G from '@congress/api/generated';
import { useAppDispatch, useDemoKey } from '@/store/hooks';
import { allPages, pool, useThrottled } from '@/lib/fetching';
import { dateTime, join, legLabel, PAGE_SIZE } from '@/lib/format';
import { houseVoteHref } from '@/lib/routes';
import { PartyMap, type PartyPoint } from '../../charts/viz';
import { TipTable } from '../../charts/core';
import { Button } from '@congress/ui';
import { type VizProps, sub0, run, VizCard, NeedKey } from './shared';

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
