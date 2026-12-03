'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { congressApi as api } from '@congress/api/generated';
import type * as G from '@congress/api/generated';
import { useAppDispatch, useDemoKey } from '@congress/core/store';
import { allPages, pool, useThrottled } from '@congress/core/fetching';
import { PAGE_SIZE } from '@congress/core/format';
import { houseVotePoints } from '@congress/core/charts/browse';
import { PartyMap } from '../../charts/viz';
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
  const points = useMemo(() => houseVotePoints(all), [all]);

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
      {demoKey ? <NeedKey /> : <PartyMap points={points} label="Each House roll call by the share of Democrats and Republicans voting Yea" onSelect={(i) => router.push(points[i].href)} />}
    </VizCard>
  );
}
