'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { congressApi, useGetMembersByStateCodeQuery } from '@congress/api/generated';
import type { MemberListItem } from '@congress/api/types';
import { Avatar, Button, ComboBox, Pagination, Party, SegmentedControl, TextField } from '@congress/ui';
import { useAppDispatch } from '@congress/core/store';
import { allPages, useAsync } from '@congress/core/fetching';
import { FIRST_CONGRESS } from '@congress/core/fingerprint';
import { CURRENT_CONGRESS, congressFirstYear, displayName, ordinal, PAGE_SIZE, PARTY_NAME, partyKey, STATES, stateCode } from '@congress/core/format';
import { memberHref, withParams } from '@congress/core/routes';
import { FilterChips, FilterGroup, FilterPanel, PageHeader, ResultRow, ResultsTable } from '../page';
import { Empty, ErrorBox, Loading } from '../ui';

// /members?state=&chamber=&party=&current=&congress=: one list of members (#4 "Members").
// With a state, its delegation (getMembersByStateCode, one page of up to 250); without,
// every member of the masthead's Congress (getMembersByCongressNumber, all pages).
// Neither endpoint filters by chamber or party, so those (and current/former in the
// Congress list) filter the loaded set here, and the list pages here too.

export type MemberChamber = '' | 'house' | 'senate';
export type MemberParty = '' | 'D' | 'R' | 'I';
export type MemberStatus = '' | 'current' | 'former' | 'all';

type Props = { state: string; chamber: MemberChamber; party: MemberParty; status: MemberStatus; congress: number; offset: number };

const COLS = 'grid-cols-[minmax(0,1fr)_120px_190px_90px]';

type Term = { chamber?: string; startYear?: number; endYear?: number };
const termsOf = (m: MemberListItem): Term[] => [...(m.terms?.item || [])].sort((a, b) => (a.startYear || 0) - (b.startYear || 0));
// A current member's latest term has no end year.
const isCurrent = (m: MemberListItem) => {
  const t = termsOf(m);
  return t.length > 0 && t[t.length - 1].endYear == null;
};
// The chamber they sat in during this Congress (the Congress list), else their latest.
function chamberOf(m: MemberListItem, congress?: number): 'Senate' | 'House' {
  const t = termsOf(m);
  const y = congress ? congressFirstYear(congress) : 0;
  const during = congress ? t.filter((x) => (x.startYear || 0) <= y + 1 && (x.endYear ?? Infinity) >= y) : [];
  const term = during[during.length - 1] || t[t.length - 1];
  return /senate/i.test(term?.chamber || '') ? 'Senate' : 'House';
}

export function MembersView({ state, chamber, party, status: statusParam, congress, offset }: Props) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [bio, setBio] = useState('');
  // A past Congress's list would be mostly former members, so it shows everyone by default.
  const status = statusParam || (state || congress === CURRENT_CONGRESS ? 'current' : 'all');

  // A state's current delegation fits in one page (California: 54). currentMember=false
  // lists current and former members alike; "Former" is filtered below.
  const byState = useGetMembersByStateCodeQuery(
    { stateCode: state, currentMember: status === 'current', limit: 250 },
    { skip: !state },
  );
  const byCongress = useAsync(
    (signal) =>
      allPages(
        (o, l) =>
          // currentMember=false: without it congress.gov lists only members serving today.
          dispatch(congressApi.endpoints.getMembersByCongressNumber.initiate({ congress, offset: o, limit: l, currentMember: false }, { subscribe: false })).unwrap(),
        (r) => r.members,
        { maxPages: 4, signal },
      ),
    [congress],
    !state,
  );
  const loading = state ? byState.isFetching && !byState.data : byCongress.loading;
  const error = state ? byState.error : byCongress.error;
  const loaded = useMemo(() => ((state ? byState.data?.members : byCongress.data) || []) as MemberListItem[], [state, byState.data, byCongress.data]);

  const list = useMemo(() => {
    const ch = (m: MemberListItem) => chamberOf(m, state ? undefined : congress);
    return loaded
      .filter((m) => (status === 'current' ? isCurrent(m) : status === 'former' ? !isCurrent(m) : true))
      .filter((m) => !chamber || ch(m).toLowerCase() === chamber)
      .filter((m) => !party || partyKey(m.partyName) === party)
      .sort((a, b) =>
        state ? ch(b).localeCompare(ch(a)) || (a.district || 0) - (b.district || 0) || String(a.name).localeCompare(String(b.name)) : String(a.name).localeCompare(String(b.name)),
      );
  }, [loaded, status, chamber, party, state, congress]);
  const page = list.slice(offset, offset + PAGE_SIZE);

  // ?current=true|false|all
  const currentParam = (s: string) => (s === 'current' ? 'true' : s === 'former' ? 'false' : s);
  const base = { state, chamber, party, current: currentParam(statusParam), congress: congress === CURRENT_CONGRESS ? '' : congress };
  const href = (o: Record<string, unknown>) => withParams('/members', { ...base, ...o });
  const go = (o: Record<string, unknown>) => router.push(href({ ...o, offset: '' }), { scroll: false });

  const chips = [
    state && { label: STATES[state], href: href({ state: '' }) },
    chamber && { label: chamber === 'senate' ? 'Senate' : 'House', href: href({ chamber: '' }) },
    party && { label: PARTY_NAME[party], href: href({ party: '' }) },
    statusParam && { label: statusParam === 'current' ? 'Current members' : statusParam === 'former' ? 'Former members' : 'Current and former', href: href({ current: '' }) },
  ].filter(Boolean) as { label: string; href: string }[];

  const count = !loading && !error && <span className="num text-small text-muted">{list.length.toLocaleString()} members</span>;

  return (
    <>
      <PageHeader
        eyebrow={state ? `${STATES[state]} delegation` : `${ordinal(congress)} Congress`}
        title="Members"
        blurb={state ? 'Senators and representatives from this state.' : 'Everyone who served in this Congress. Pick a state for its delegation.'}
        actions={
          congress >= FIRST_CONGRESS && (
            // The legislative fingerprint of the same scope: what these members sponsored.
            <Link href={withParams(`/fingerprint/${congress}`, { state, party, chamber })} className="text-control font-medium">
              {state ? `${STATES[state]}’s fingerprint` : party ? `${PARTY_NAME[party]}’ fingerprint` : 'Legislative fingerprint'}
            </Link>
          )
        }
      />
      {/* Desktop: the chips sit above both columns so the filter card and the results card
          share a top edge. Phones stack the rail first, so there they stay above the results. */}
      <div className="flex flex-col gap-3.5">
        <FilterChips chips={chips} aside={count} className="max-md:hidden" />
        <div className="flex flex-wrap items-start gap-6">
          <div className="flex max-w-full flex-[1_1_240px] flex-col gap-4 md:max-w-[300px]">
            <FilterPanel clearHref={withParams('/members', { congress: base.congress })}>
              <FilterGroup legend="State">
                <ComboBox
                  aria-label="State"
                  options={[{ id: '', label: 'All states' }, ...Object.entries(STATES).map(([id, label]) => ({ id, label }))]}
                  value={state}
                  onChange={(s) => go({ state: s })}
                  placeholder="Choose a state…"
                />
              </FilterGroup>
              <FilterGroup legend="Chamber">
                <SegmentedControl
                  aria-label="Chamber"
                  className="w-full [&>*]:flex-1"
                  options={[
                    ['all', 'Both'],
                    ['house', 'House'],
                    ['senate', 'Senate'],
                  ]}
                  value={chamber || 'all'}
                  onChange={(c) => go({ chamber: c === 'all' ? '' : c })}
                />
              </FilterGroup>
              <FilterGroup legend="Party">
                <SegmentedControl
                  aria-label="Party"
                  className="w-full [&>*]:flex-1"
                  options={[
                    ['all', 'All'],
                    ['D', 'Dem.'],
                    ['R', 'Rep.'],
                    ['I', 'Ind.'],
                  ]}
                  value={party || 'all'}
                  onChange={(p) => go({ party: p === 'all' ? '' : p })}
                />
              </FilterGroup>
              <FilterGroup legend="Serving">
                <SegmentedControl
                  aria-label="Current or former members"
                  className="w-full [&>*]:flex-1"
                  options={[
                    ['current', 'Current'],
                    ['former', 'Former'],
                    ['all', 'All'],
                  ]}
                  value={status}
                  onChange={(s) => go({ current: currentParam(s) })}
                />
              </FilterGroup>
            </FilterPanel>
            <form
              className="flex flex-col gap-2 rounded-card border border-line bg-surface p-5"
              onSubmit={(e) => {
                e.preventDefault();
                if (bio.trim()) router.push(memberHref(bio.trim().toUpperCase()));
              }}
            >
              <TextField label="Go to Bioguide ID" value={bio} onChange={setBio} placeholder="e.g. P000197" autoComplete="off" />
              <Button variant="primary" type="submit" className="self-start">
                Go
              </Button>
            </form>
          </div>

          <section aria-label="Results" className="flex min-w-0 flex-[999_1_560px] flex-col gap-3.5">
            <FilterChips chips={chips} aside={count} className="md:hidden" />
            {loading ? (
              <Loading msg="Loading members…" />
            ) : error ? (
              <ErrorBox error={error} />
            ) : page.length ? (
              <>
                <ResultsTable head={['Member', 'Party', 'State · district', 'Chamber']} cols={COLS}>
                  {page.map((m) => {
                    const ch = chamberOf(m, state ? undefined : congress);
                    const st = stateCode(m.state);
                    return (
                      <ResultRow key={m.bioguideId} href={memberHref(m.bioguideId)} cols={COLS} className="items-center">
                        <span className="flex min-w-0 items-center gap-3">
                          <Avatar url={m.depiction?.imageUrl} name={m.name} />
                          <span className="min-w-0">
                            <span className="block font-serif text-body-lg font-semibold">{displayName(m.name)}</span>
                            {!isCurrent(m) && <span className="text-small text-muted">Former member</span>}
                          </span>
                        </span>
                        <span>
                          <Party party={m.partyName}>{m.partyName || partyKey(m.partyName)}</Party>
                        </span>
                        <span className="text-control text-muted">
                          {STATES[st] || m.state || ''}
                          {ch === 'House' && (m.district ? ` · District ${m.district}` : ' · At-large')}
                        </span>
                        <span className="text-control font-semibold md:text-right">{ch}</span>
                      </ResultRow>
                    );
                  })}
                </ResultsTable>
                <Pagination offset={offset} size={PAGE_SIZE} total={list.length} hrefFor={(o) => href({ offset: o || '' })} className="px-0 py-0" />
                {state && (byState.data?.pagination?.count ?? 0) > loaded.length && (
                  <p className="m-0 text-small text-muted">
                    From the first {loaded.length.toLocaleString()} of {byState.data!.pagination!.count!.toLocaleString()} {STATES[state]} members congress.gov lists.
                  </p>
                )}
              </>
            ) : (
              <div className="rounded-card border border-line bg-surface">
                <Empty>No members match these filters.</Empty>
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
