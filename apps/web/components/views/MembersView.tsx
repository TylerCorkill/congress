'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useGetMembersByStateCodeQuery } from '@congress/api/generated';
import { displayName, STATES } from '@/lib/format';
import { memberHref, withParams } from '@/lib/routes';
import type { MemberListItem } from '@congress/api/types';
import { Button, ComboBox, TextField } from '@congress/ui';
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
            <span className="text-small text-muted">{chamber === 'Senate' ? 'Senator' : m.district ? `District ${m.district}` : 'At-large'}</span>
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
        <ComboBox
          label="State"
          className="min-w-[200px]"
          options={Object.entries(STATES).map(([id, label]) => ({ id, label }))}
          value={state || null}
          onChange={(s) => router.push(withParams('/members', { state: s }))}
          placeholder="Choose a state…"
        />
        <TextField label="Go to member by Bioguide ID" className="min-w-[180px] flex-1" value={bio} onChange={setBio} placeholder="e.g. P000197" autoComplete="off" />
        <Button variant="primary" type="submit">
          Go
        </Button>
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
