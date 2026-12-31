'use client';

import { useMemo } from 'react';
import { congressApi, useGetHouseVoteMemberVotesQuery } from '@congress/api/generated';
import { allPages, useAsync } from '../fetching';
import { stateCode } from '../format';
import { useAppDispatch, useGetSenateVoteQuery } from '../store';
import { houseRollCall, normName, type RollCall, type VoteRef } from '../votes';

// Roll-call data hooks shared by the roll-call pages, the bill's Votes tab and the
// roll calls a nomination or treaty cites.

// Load one roll call: House through the generated congress.gov endpoint, Senate
// through the senate.gov route.
export function useRollCall(ref: VoteRef, skip = false) {
  const isHouse = ref.chamber === 'House';
  const house = useGetHouseVoteMemberVotesQuery({ congress: ref.congress, session: ref.session as 1 | 2, voteNumber: ref.roll }, { skip: skip || !isHouse });
  const senate = useGetSenateVoteQuery({ congress: ref.congress, session: ref.session, roll: ref.roll }, { skip: skip || isHouse });
  const data = useMemo<RollCall | undefined>(() => {
    if (isHouse) {
      const v = house.data?.houseRollCallVoteMemberVotes;
      return v ? houseRollCall(v) : undefined;
    }
    return senate.data;
  }, [isHouse, house.data, senate.data]);
  const q = isHouse ? house : senate;
  return { data, error: q.error, isLoading: q.isLoading || q.isFetching, refetch: q.refetch };
}

// senate.gov's roll-call XML names senators by LIS ID only. Match them to Bioguide IDs by
// state and last name against the Congress's member list (one to three requests, cached a
// day by the proxy). Skipped in demo mode; unmatched senators just don't link. Apply the
// map with withBioguide (../votes).
export function useSenateBioguide(congress: number, enabled: boolean) {
  const dispatch = useAppDispatch();
  const q = useAsync(
    (signal) =>
      allPages(
        (offset, limit) =>
          // currentMember=false: without it congress.gov lists only members serving today.
          dispatch(congressApi.endpoints.getMembersByCongressNumber.initiate({ congress, offset, limit, currentMember: false }, { subscribe: false })).unwrap(),
        (r) => r.members,
        { maxPages: 4, signal },
      ),
    [congress],
    enabled,
  );
  return useMemo(() => {
    const ids = new Map<string, string>();
    for (const m of q.data || []) {
      if (!m.bioguideId || !(m.terms?.item || []).some((t) => /senate/i.test(t.chamber || ''))) continue;
      const last = String(m.name || '').split(',')[0];
      ids.set(`${stateCode(m.state)}|${normName(last)}`, m.bioguideId);
    }
    return ids;
  }, [q.data]);
}
