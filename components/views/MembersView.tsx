'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useGetMembersByStateCodeQuery } from '@/store/congressApi.generated';
import { displayName, STATES } from '@/lib/format';
import { memberHref, withParams } from '@/lib/routes';
import type { MemberListItem } from '@/lib/api-types';
import { Avatar, ErrorBox, Loading, PageHead, Party, Stack } from '../ui';

const chamberOf = (m: MemberListItem) => {
  const items = m.terms?.item || [];
  return (items[items.length - 1]?.chamber || '').includes('Senate') ? 'Senate' : 'House';
};

export function MembersView({ state }: { state: string }) {
  const router = useRouter();
  const [bio, setBio] = useState('');
  // A state's whole delegation fits in one page (California: 54).
  const q = useGetMembersByStateCodeQuery({ stateCode: state, currentMember: true, limit: 250 }, { skip: !state });

  const group = (chamber: 'Senate' | 'House') =>
    (q.data?.members || [])
      .filter((m) => chamberOf(m) === chamber)
      .sort((a, b) => (a.district || 0) - (b.district || 0) || String(a.name).localeCompare(String(b.name)))
      .map((m) => (
        <Link key={m.bioguideId} className="person" href={memberHref(m.bioguideId)}>
          <Avatar url={m.depiction?.imageUrl} name={m.name} />
          <span className="flex-1">
            <span className="font-medium">{displayName(m.name)}</span>
            <br />
            <span className="text-[0.78rem] text-muted">{chamber === 'Senate' ? 'Senator' : m.district ? `District ${m.district}` : 'At-large'}</span>
          </span>
          <Party party={m.partyName}>{String(m.partyName || '').charAt(0)}</Party>
        </Link>
      ));

  return (
    <>
      <PageHead title="Members of Congress" sub="Find current senators and representatives by state." />
      <form
        className="card mb-4 flex flex-wrap items-end gap-3 px-4 py-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (bio.trim()) router.push(memberHref(bio.trim().toUpperCase()));
        }}
      >
        <label className="field">
          State
          <select value={state} onChange={(e) => router.push(withParams('/members', { state: e.target.value }))}>
            <option value="">Choose a state…</option>
            {Object.entries(STATES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="field min-w-[180px] flex-1">
          Go to member by Bioguide ID
          <input className="w-full" value={bio} onChange={(e) => setBio(e.target.value)} placeholder="e.g. P000197" autoComplete="off" />
        </label>
        <button className="primary" type="submit">
          Go
        </button>
      </form>
      {!state ? (
        <div className="card px-4 py-10 text-center text-muted">Pick a state to see its delegation.</div>
      ) : q.isFetching && !q.data ? (
        <Loading msg="Loading members…" />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : (
        <Stack>
          {(['Senate', 'House'] as const).map((ch) => {
            const people = group(ch);
            return (
              <section key={ch} className="card px-[18px] py-4">
                <h2 className="mb-3">{ch}</h2>
                {people.length ? <div className="people">{people}</div> : <span className="text-muted">None</span>}
              </section>
            );
          })}
        </Stack>
      )}
    </>
  );
}
