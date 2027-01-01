'use client';

import Link from 'next/link';
import { MEMBERS_NAME, pageTitle } from '@congress/core/pageTitles';
import { useRef } from 'react';
import { Button, ComboBox, cx, ErrorBox, Frame, LoadingRows, Pager, PartySplit, RadioGroup, SearchField, StateTileMap, TextField } from '@congress/ui';
import { toError } from '@congress/core/fetching';
import { currentCongress, displayName, partyKey, STATES } from '@congress/core/format';
import { NO_MATCH } from '@congress/core/memberList';
import { memberHref } from '@congress/core/routes';
import { memberSeat, memberTag } from '@congress/core/views/memberWords';
import { isCurrentMember, useMembersView, type MembersParams } from '@congress/core/views/members';
import { keepOnClick, useKeptFocus, useLandFocus, type Keep } from '../keepFocus';
import { NameColumns } from '../NameColumns';
import { CongressPicker, FilterChips, ListHeader, ListPage, MoreFilters } from '../page';
import { PreviousLink } from '../ui';
import { useDocumentTitle } from '../useDocumentTitle';

// /members: the state map beside the party counts, then every member by name in columns.
// The data, filters and words come from useMembersView (@congress/core/views/members) and
// views/memberWords; the phone app's screen says the same.

type View = ReturnType<typeof useMembersView>;

const focus = 'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent';

export function MembersView(props: MembersParams) {
  const v = useMembersView(props);
  useDocumentTitle(pageTitle(MEMBERS_NAME));
  const { loading, error, list, page } = v;
  const listHeading = useRef<HTMLHeadingElement>(null);
  const ready = !loading && !error;
  // The error goes with its button, and the map takes its place.
  const land = useLandFocus(loading);
  // Chips, "Clear", the pager's end links and the way back a Congress all take themselves away.
  const { ref: line, keep } = useKeptFocus<HTMLParagraphElement>(v.offset);

  return (
    <ListPage>
      <ListHeader title="Members" blurb={ready && v.intro}>
        {v.fingerprint && (
          // The legislative fingerprint of the same scope: what these members sponsored.
          <Link href={v.fingerprint.href} className="inline-flex min-h-11 items-center underline underline-offset-4">
            {v.fingerprint.label}
          </Link>
        )}
      </ListHeader>

      {/* One error covers the map and the list. */}
      {error ? (
        <ErrorBox action={<Button onPress={land(v.refresh)}>Try again</Button>}>{toError(error).message}</ErrorBox>
      ) : (
        // From 1100px "By party" is beside the map; below, under it. The map keeps its width
        // while the frame is hidden.
        <div className="grid grid-cols-1 items-start gap-10 desktop:grid-cols-[minmax(0,1fr)_350px] desktop:gap-16">
          <section aria-labelledby="by-state" className="flex min-w-0 flex-col gap-5">
            <div className="flex flex-wrap items-baseline gap-x-6">
              <h2 id="by-state" className="m-0 text-section">
                By state
              </h2>
              {/* For keyboards: past the map's 56 tiles. Beside the heading, so showing it moves nothing. */}
              <a
                href="#every-member"
                className={cx('sr-only underline underline-offset-4 focus-visible:not-sr-only', focus)}
                onClick={(e) => {
                  e.preventDefault();
                  listHeading.current!.focus();
                }}
              >
                Skip the map
              </a>
            </div>
            <StateTileMap tiles={v.tiles} routerOptions={{ scroll: false }} aria-label="Members by state" />
          </section>
          {ready && list.length > 0 && (
            <Frame title="By party">
              <PartySplit counts={v.partyCounts} />
            </Frame>
          )}
        </div>
      )}

      <section aria-labelledby="every-member" className="flex min-w-0 flex-col gap-5">
        <h2 id="every-member" ref={listHeading} tabIndex={-1} className={cx('m-0 text-section', focus)}>
          Every member
        </h2>
        <MemberFilters v={v} status={props.status} keep={keep} />
        <p ref={line} tabIndex={-1} role="status" className={cx('num m-0 text-small text-muted', !ready && 'sr-only', focus)}>
          {ready ? (list.length ? v.countText : (v.notYet?.words ?? NO_MATCH)) : loading ? 'Loading members…' : ''}
        </p>
        {ready && v.notYet && (
          <div>
            <PreviousLink to={v.notYet.previous} keep={keep} />
          </div>
        )}
        <div className="flex flex-col gap-5 empty:hidden">
          {loading ? (
            <LoadingRows rows={6} label="Loading members…" silent />
          ) : error ? null : (
            <>
              {page.length > 0 && (
                <NameColumns
                  rows={page.map((x, i) => ({
                    key: x.bioguideId ?? `${x.name}-${i}`,
                    name: displayName(x.name),
                    href: memberHref(x.bioguideId),
                    party: partyKey(x.partyName),
                    tag: memberTag(x),
                    note: memberSeat(x, v.chamberOf(x), !isCurrentMember(x)),
                  }))}
                />
              )}
              <Pager offset={v.offset} size={v.pageSize} total={list.length} hrefFor={v.pageHref} />
            </>
          )}
        </div>
      </section>
    </ListPage>
  );
}

// Name, state, chamber and party above the list; current or former, the Congress and the
// Bioguide ID under "More filters".
function MemberFilters({ v, status, keep }: { v: View; status: MembersParams['status']; keep: Keep }) {
  const moreCount = (status ? 1 : 0) + (v.congress === currentCongress() ? 0 : 1);
  return (
    <MoreFilters
      count={moreCount}
      shown={
        <>
          <SearchField label="Name or state" value={v.search} onChange={v.setSearch} autoComplete="off" className="w-full tablet:w-60" />
          <ComboBox
            label="State"
            className="w-full tablet:w-60"
            options={[{ id: '', label: 'All states' }, ...Object.entries(STATES).map(([id, label]) => ({ id, label }))]}
            value={v.state}
            onChange={v.setState}
            placeholder="Choose a state…"
          />
          <RadioGroup
            label="Chamber"
            options={[
              ['all', 'Both'],
              ['house', 'House'],
              ['senate', 'Senate'],
            ]}
            value={v.chamber || 'all'}
            onChange={v.setChamber}
          />
          <RadioGroup
            label="Party"
            options={[
              ['all', 'All'],
              ['D', 'Democrats'],
              ['R', 'Republicans'],
              ['I', 'Independents'],
            ]}
            value={v.party || 'all'}
            onChange={v.setParty}
          />
        </>
      }
      summary={
        v.chips.length > 0 && (
          <FilterChips
            className="w-full"
            chips={v.chips}
            keep={keep}
            clear={
              <Link href={v.clearHref} scroll={false} onClick={keepOnClick(keep)} className="inline-flex min-h-11 items-center underline underline-offset-4">
                Clear
              </Link>
            }
          />
        )
      }
    >
      <RadioGroup
        label="Current or former"
        options={[
          ['current', 'Current'],
          ['former', 'Former'],
          ['all', 'All'],
        ]}
        value={v.status}
        onChange={v.setStatus}
      />
      <CongressPicker list="members" congress={v.congress} />
      <form
        className="flex min-w-0 flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          v.goToBioguide();
        }}
      >
        <TextField label="Go to Bioguide ID" value={v.bio} onChange={v.setBio} placeholder="e.g. P000197" autoComplete="off" />
        <Button variant="primary" type="submit">
          Go
        </Button>
      </form>
    </MoreFilters>
  );
}
