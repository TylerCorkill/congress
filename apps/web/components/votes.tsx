'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { STATES } from '@congress/core/format';
import { tallyByParty, type RollCall, type VoteCast } from '@congress/core/votes';
import { memberHref } from '@congress/core/routes';
import { SearchField, SegmentedControl, VoteTag } from '@congress/ui';
import { Empty, Party, Spacer } from './ui';

export type { VoteRef } from '@congress/core/votes';
export { tallyByParty } from '@congress/core/votes';
export { useRollCall } from '@congress/core/views/rollCall';

const CATS: VoteCast[] = ['Yes', 'No', 'Present', 'Not Voting'];
// A Yes/No/Present/Not Voting filter and the member list for one roll call.
export function VoteBreakdown({ data }: { data: RollCall }) {
  const [filter, setFilter] = useState<VoteCast>('Yes');
  const [q, setQ] = useState('');
  const t = useMemo(() => tallyByParty(data), [data]);
  const needle = q.toLowerCase();
  const list = data.members
    .filter((m) => m.vote === filter && (!needle || `${m.name} ${m.state} ${STATES[m.state] || ''}`.toLowerCase().includes(needle)))
    .sort((a, b) => a.state.localeCompare(b.state) || a.name.localeCompare(b.name));

  return (
    <>
      <div className="mb-2.5 flex flex-wrap items-center gap-3">
        <SegmentedControl aria-label="Show members who voted" options={CATS.map((c) => [c, `${c} (${t.all[c]})`])} value={filter} onChange={setFilter} />
        <Spacer />
        <SearchField aria-label="Find a member or state" placeholder="Find a member or state…" value={q} onChange={setQ} />
      </div>
      {list.length ? (
        <div className="people">
          {list.map((m, i) => {
            const inner = (
              <>
                <Party party={m.party} />
                <span>
                  <span className="font-medium">{m.name}</span>
                  <br />
                  <span className="text-small text-muted">{STATES[m.state] || m.state}</span>
                </span>
                <VoteTag vote={m.vote} className="ml-auto" />
              </>
            );
            return m.bioguideId ? (
              <Link key={m.bioguideId} className="person" href={memberHref(m.bioguideId)}>
                {inner}
              </Link>
            ) : (
              <div key={`${m.lisId || m.name}-${i}`} className="person">
                {inner}
              </div>
            );
          })}
        </div>
      ) : (
        <Empty className="!py-4 text-small">No members.</Empty>
      )}
    </>
  );
}
