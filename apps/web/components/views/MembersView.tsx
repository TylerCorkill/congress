'use client';

import Link from 'next/link';
import { Avatar, Button, ComboBox, Pagination, Party, SegmentedControl, TextField } from '@congress/ui';
import { displayName, PAGE_SIZE, partyKey, STATES, stateCode } from '@congress/core/format';
import { memberHref } from '@congress/core/routes';
import { isCurrentMember, useMembersView, type MembersParams } from '@congress/core/views/members';
import { CongressPicker, FilterChips, FilterGroup, FilterPanel, PageHeader, ResultRow, ResultsTable } from '../page';
import { Empty, ErrorBox, Loading } from '../ui';

// /members: the filters, the list and the paging come from useMembersView
// (@congress/core/views/members); this draws them.

const COLS = 'grid-cols-[minmax(0,1fr)_120px_190px_90px]';

export function MembersView(props: MembersParams) {
  const v = useMembersView(props);
  const { state, chamber, party, status, offset, loading, error, list, page, chips } = v;
  const count = !loading && !error && <span className="num text-small text-muted">{list.length.toLocaleString()} members</span>;

  return (
    <>
      <PageHeader
        eyebrow={v.eyebrow}
        title="Members"
        blurb={v.blurb}
        actions={
          v.fingerprint && (
            // The legislative fingerprint of the same scope: what these members sponsored.
            <Link href={v.fingerprint.href} className="text-control font-medium">
              {v.fingerprint.label}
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
            <FilterPanel clearHref={v.clearHref}>
              <CongressPicker congress={v.congress} />
              <FilterGroup legend="State">
                <ComboBox
                  aria-label="State"
                  options={[{ id: '', label: 'All states' }, ...Object.entries(STATES).map(([id, label]) => ({ id, label }))]}
                  value={state}
                  onChange={v.setState}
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
                  onChange={v.setChamber}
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
                  onChange={v.setParty}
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
                  onChange={v.setStatus}
                />
              </FilterGroup>
            </FilterPanel>
            <form
              className="flex flex-col gap-2 rounded-card border border-line bg-surface p-5"
              onSubmit={(e) => {
                e.preventDefault();
                v.goToBioguide();
              }}
            >
              <TextField label="Go to Bioguide ID" value={v.bio} onChange={v.setBio} placeholder="e.g. P000197" autoComplete="off" />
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
                    const ch = v.chamberOf(m);
                    const st = stateCode(m.state);
                    return (
                      <ResultRow key={m.bioguideId} href={memberHref(m.bioguideId)} cols={COLS} className="items-center">
                        <span className="flex min-w-0 items-center gap-3">
                          <Avatar url={m.depiction?.imageUrl} name={m.name} />
                          <span className="min-w-0">
                            <span className="block font-serif text-body-lg font-semibold">{displayName(m.name)}</span>
                            {!isCurrentMember(m) && <span className="text-small text-muted">Former member</span>}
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
                <Pagination offset={offset} size={PAGE_SIZE} total={list.length} hrefFor={v.pageHref} className="px-0 py-0" />
                {v.truncated && (
                  <p className="m-0 text-small text-muted">
                    From the first {v.truncated.shown.toLocaleString()} of {v.truncated.total.toLocaleString()} {STATES[state]} members congress.gov lists.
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
