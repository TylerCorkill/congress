'use client';

import { useRouter } from 'next/navigation';
import type * as G from '@congress/api/generated';
import { useHouseVotesViz } from '@congress/core/browse/viz';
import { PartyMap } from '../../charts/viz';
import { Button } from '@congress/ui';
import { type VizProps, VizCard, NeedKey } from './shared';

// ---------- House roll calls: party-line map ----------

type HouseVoteDetail = G.GetHouseVoteByCongressSessionAndVoteNumberApiResponse;
type HouseVoteItem = NonNullable<G.GetHouseVotesByCongressApiResponse['houseRollCallVotes']>[number];

export function HouseVotesViz({ congress, sub, total, details }: VizProps<HouseVoteItem, HouseVoteDetail>) {
  const router = useRouter();
  const v = useHouseVotesViz({ congress, sub, total, details });
  return (
    <VizCard
      title={v.title}
      blurb={v.blurb}
      status={!v.demoKey && v.status}
      actions={
        v.canMapAll && (
          <Button variant="primary" isDisabled={v.mapping} onPress={v.mapAll}>
            {v.mapLabel}
          </Button>
        )
      }
    >
      {v.demoKey ? <NeedKey /> : <PartyMap points={v.points} label={v.label} onSelect={(i) => router.push(v.points[i].href)} />}
    </VizCard>
  );
}
