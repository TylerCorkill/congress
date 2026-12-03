'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useGetHouseVoteMemberVotesQuery } from '@congress/api/generated';
import { useGetSenateVoteQuery } from '@congress/core/store';
import { day, partyKey, STATES, type PartyKey } from '@congress/core/format';
import { houseRollCall, type RollCall, type VoteCast } from '@congress/core/votes';
import { memberHref, voteHref } from '@congress/core/routes';
import { SearchField, SegmentedControl, VoteTag } from '@congress/ui';
import { Empty, ErrorBox, Loading, Party, Pill, Spacer } from './ui';

export type VoteRef = { chamber: 'House' | 'Senate'; congress: number; session: number; roll: number; label?: string; date?: string; url?: string };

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
  return { data, error: q.error, isLoading: q.isLoading || q.isFetching };
}

const CATS: VoteCast[] = ['Yes', 'No', 'Present', 'Not Voting'];
const PARTY_ROWS: [PartyKey, string][] = [
  ['D', 'Democrats'],
  ['R', 'Republicans'],
  ['I', 'Independents'],
];

export function tallyByParty(data: RollCall) {
  const t: Record<PartyKey | 'all', Record<VoteCast, number>> = {
    D: { Yes: 0, No: 0, Present: 0, 'Not Voting': 0 },
    R: { Yes: 0, No: 0, Present: 0, 'Not Voting': 0 },
    I: { Yes: 0, No: 0, Present: 0, 'Not Voting': 0 },
    all: { Yes: 0, No: 0, Present: 0, 'Not Voting': 0 },
  };
  for (const m of data.members) {
    t[partyKey(m.party)][m.vote]++;
    t.all[m.vote]++;
  }
  return t;
}

// Party tally, a Yes/No/Present/Not Voting filter and the member list for one roll call.
// summary={false} drops the result line and party table (the roll-call pages show their own).
export function VoteBreakdown({ data, summary = true }: { data: RollCall; summary?: boolean }) {
  const [filter, setFilter] = useState<VoteCast>('Yes');
  const [q, setQ] = useState('');
  const t = useMemo(() => tallyByParty(data), [data]);
  const rows = PARTY_ROWS.filter(([p]) => CATS.some((c) => t[p][c]));
  const needle = q.toLowerCase();
  const list = data.members
    .filter((m) => m.vote === filter && (!needle || `${m.name} ${m.state} ${STATES[m.state] || ''}`.toLowerCase().includes(needle)))
    .sort((a, b) => a.state.localeCompare(b.state) || a.name.localeCompare(b.name));

  return (
    <>
      {summary && (
        <>
          <div className="mb-1.5 flex flex-wrap items-center gap-3 text-small">
            <Pill tone={/pass|agreed|confirmed/i.test(data.result) ? 'law' : /fail|reject/i.test(data.result) ? 'bad' : 'neutral'}>{data.result}</Pill>
            <span className="text-muted">{data.question}</span>
            <Spacer />
            {data.source && (
              <a href={data.source} target="_blank" rel="noopener">
                Source ↗
              </a>
            )}
          </div>
          <table className="tally">
            <thead>
              <tr>
                <th>Party</th>
                <th>Yes</th>
                <th>No</th>
                <th>Present</th>
                <th>Not voting</th>
              </tr>
            </thead>
            <tbody>
              {[...rows, ['all', 'Total'] as const].map(([p, name]) => (
                <tr key={p}>
                  <td>{name}</td>
                  <td className="text-yes">{t[p].Yes}</td>
                  <td className="text-no">{t[p].No}</td>
                  <td>{t[p].Present}</td>
                  <td>{t[p]['Not Voting']}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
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

// A roll call card: what it was about, then how members voted (loaded on mount).
export function VoteCard({ vref, id, showPageLink = false, onLoaded }: { vref: VoteRef; id?: string; showPageLink?: boolean; onLoaded?: (d: RollCall) => void }) {
  const { data, error, isLoading } = useRollCall(vref);
  useEffect(() => {
    if (data) onLoaded?.(data);
  }, [data, onLoaded]);
  return (
    <div className="rounded-card border border-line" id={id}>
      <div className="flex flex-wrap items-start gap-3 px-4 py-3.5">
        <div className="min-w-[220px] flex-1">
          <div className="text-small text-muted">
            {vref.chamber} roll call #{vref.roll} · {day(vref.date)}
          </div>
          <div className="font-semibold">{vref.label}</div>
        </div>
        {showPageLink && (
          <Link className="text-small" href={voteHref(vref.chamber, vref.congress, vref.session, vref.roll)}>
            Roll call page →
          </Link>
        )}
      </div>
      <div className="px-4 pb-4">
        {isLoading ? (
          <Loading msg="Loading how members voted…" />
        ) : error || !data ? (
          <>
            <ErrorBox
              error={
                vref.chamber === 'House' && vref.congress < 115
                  ? 'The congress.gov API has House roll calls from the 115th Congress (2017) on.'
                  : error || 'Roll call not available.'
              }
            />
            {vref.url && (
              <p className="text-small">
                <a href={vref.url} target="_blank" rel="noopener">
                  Open the official roll call ↗
                </a>
              </p>
            )}
          </>
        ) : (
          <VoteBreakdown data={data} />
        )}
      </div>
    </div>
  );
}

export function VoteList({ refs, showPageLink = true }: { refs: VoteRef[]; showPageLink?: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      {refs.map((v) => (
        <VoteCard key={`${v.chamber}-${v.session}-${v.roll}`} vref={v} showPageLink={showPageLink} />
      ))}
    </div>
  );
}
