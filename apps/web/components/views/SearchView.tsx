'use client';

import Link from 'next/link';
import { Fragment } from 'react';
import { Button, DetailLayout, Frame, LoadingRows, Notice, PageTitle, Party, RecordList, RecordSection, SearchField, type ListRecord } from '@congress/ui';
import { toError } from '@congress/core/fetching';
import { ordinal } from '@congress/core/format';
import { citation, congressGovSearch, describe, type Reading } from '@congress/core/search';
import { useDemoKey } from '@congress/core/store';
import {
  billSectionTitle,
  congressGovLabel,
  demoBillRow,
  exampleText,
  listedNote,
  membersTitle,
  memberSummary,
  NEEDS_KEY,
  noMatch,
  noMemberMatch,
  NOT_A_PAGE,
  OTHER_WAYS,
  recentCongresses,
  SEARCH_EXAMPLES,
  SEARCH_LABEL,
  searchSections,
  useBillLookup,
  useMemberMatches,
  useSearch,
} from '@congress/core/views/search';
import { Held, keptRing, useKeptFocus } from '../keepFocus';
import { CongressPicker, ListPage } from '../page';
import { NothingYet } from '../ui';

// /search?q=: the API has no full-text search, so the query is read as the records it could
// name (@congress/core/search). The readings, the direct jump, the lookups and the words come
// from @congress/core/views/search; this draws them.

const link = 'inline-flex min-h-11 items-center text-accent underline underline-offset-4';

export function SearchView(props: { q: string; congress: number }) {
  const s = useSearch(props);
  const { q, congress, readings, direct, value, setValue } = s;
  const results = q ? (
    direct ? (
      <LoadingRows rows={0} label={`Opening ${citation(readings[0])}…`} />
    ) : readings.length ? (
      <Results readings={readings} congress={congress} q={q} />
    ) : (
      <NoMatch q={q} words={noMatch(q)} />
    )
  ) : null;
  const ways = <OtherWays hrefOf={s.exampleHref} />;

  return (
    <ListPage>
      {/* the field belongs to the title: less space between them than between the page's parts */}
      <div className="flex min-w-0 flex-col gap-7 desktop:gap-9">
        <PageTitle title="Search" />
        <form
          role="search"
          className="flex min-w-0 flex-col items-start gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            s.submit();
          }}
        >
          <div className="flex w-full flex-wrap items-end gap-3">
            <SearchField label={SEARCH_LABEL} className="min-w-0 flex-[1_1_14rem]" value={value} onChange={setValue} autoComplete="off" autoFocus={!q} />
            {/* the field's 48px: the button's own padding would make it 52 */}
            <Button type="submit" variant="primary" className="min-h-12! py-2!">
              Search
            </Button>
          </div>
          <CongressPicker congress={congress} className="min-w-45" />
          {q && readings.length > 0 && <ReadAs readings={readings} congress={congress} listed={s.listed} />}
        </form>
      </div>
      {q ? <DetailLayout aside={ways}>{results}</DetailLayout> : <div className="w-full max-w-xl">{ways}</div>}
    </ListPage>
  );
}

function ReadAs({ readings, congress, listed }: { readings: Reading[]; congress: number; listed: boolean }) {
  return (
    <p className="m-0 text-muted">
      Read as{' '}
      {readings.map((x, i) => (
        <Fragment key={i}>
          {i > 0 && ' or '}
          <strong className="text-ink">{describe(x)}</strong>
        </Fragment>
      ))}
      . {listedNote(listed, congress)}
    </p>
  );
}

function OtherWays({ hrefOf }: { hrefOf: (ex: string) => string }) {
  return (
    <Frame title={OTHER_WAYS}>
      <ul className="m-0 list-none p-0">
        {SEARCH_EXAMPLES.map((f) => (
          <li key={f.what} className="border-t border-line py-2">
            <span className="flex flex-wrap gap-x-4">
              {f.ex.map((ex) => (
                <Link key={ex} href={hrefOf(ex)} className={link}>
                  {exampleText(ex)}
                </Link>
              ))}
            </span>
            <span className="block text-muted">{f.what}</span>
          </li>
        ))}
        <li className="border-t border-line pt-2">
          See{' '}
          <Link href="/browse" className={link}>
            every collection
          </Link>
        </li>
      </ul>
    </Frame>
  );
}

// ---------- results ----------

// Bills and members are looked up; everything else is listed from the reading itself. A query
// with a bill number, a name or a link with no page has that one reading.
function Results({ readings, congress, q }: { readings: Reading[]; congress: number; q: string }) {
  const first = readings[0];
  if (first.kind === 'bill') return <Bills r={first} congress={congress} />;
  if (first.kind === 'member') return <Members name={first.name} congress={congress} q={q} />;
  if (first.kind === 'external')
    return (
      <Notice>
        {NOT_A_PAGE}{' '}
        <a href={first.href} target="_blank" rel="noopener" className={link}>
          Open it on congress.gov
        </a>
      </Notice>
    );
  return searchSections(readings, congress).map((section) => (
    <RecordSection key={section.key} title={section.title}>
      <RecordList records={section.rows} />
    </RecordSection>
  ));
}

type BillReading = Extract<Reading, { kind: 'bill' }>;

function Bills({ r, congress }: { r: BillReading; congress: number }) {
  const demoKey = useDemoKey();
  return (
    <RecordSection title={billSectionTitle(r)}>
      {demoKey ? (
        <RecordList records={recentCongresses(congress).map((c) => demoBillRow(r, c))} />
      ) : (
        // one list a lookup, so their rules are drawn once between them
        <div className="[&>div:not(:last-child)>ul]:border-b-0">
          {recentCongresses(congress).map((c) => (
            <BillLookup key={c} r={r} congress={c} />
          ))}
        </div>
      )}
    </RecordSection>
  );
}

// A bill number in one Congress, looked up for its title, sponsor and status.
function BillLookup({ r, congress }: { r: BillReading; congress: number }) {
  const { row, retry } = useBillLookup(r, congress);
  const { status, plain, law, failed, ...record } = row;
  const listed: ListRecord = {
    ...record,
    status: failed ? null : (
      status && (
        <>
          {/* official wording is cut short; our own sentence never is */}
          <span className={plain ? undefined : 'line-clamp-2 tablet:line-clamp-3'}>{status}</span>
          {/* a law keeps its number after the sentence */}
          {law && <span className="block">{law}</span>}
        </>
      )
    ),
  };
  return (
    <Held>
      {(keep) => (
        <RecordList
          records={[
            failed
              ? {
                  ...listed,
                  status: (
                    <Button variant="quiet" className="-mx-2" onPress={keep(retry)}>
                      Try again
                    </Button>
                  ),
                }
              : listed,
          ]}
          statusLayout="sentence"
        />
      )}
    </Held>
  );
}

// The API has no name search: match the selected Congress's member list.
function Members({ name, congress, q }: { name: string; congress: number; q: string }) {
  const demoKey = useDemoKey();
  if (demoKey)
    return (
      <Notice
        action={
          <Link href="/members" className={link}>
            Browse members by state
          </Link>
        }
      >
        {NEEDS_KEY}
      </Notice>
    );
  return <MemberMatches name={name} congress={congress} q={q} />;
}

const HELD_SECTION = `flex min-w-0 flex-col gap-5 ${keptRing}`;

function MemberMatches({ name, congress, q }: { name: string; congress: number; q: string }) {
  const members = useMemberMatches(name, congress);
  const { ref, keep } = useKeptFocus<HTMLElement>();
  // The same element as the matches below, so the focus the way back leaves on it stays.
  if (members.notYet)
    return (
      <section ref={ref} tabIndex={-1} className={HELD_SECTION}>
        <NothingYet {...members.notYet} keep={keep} />
      </section>
    );
  const none = !members.loading && !members.error && !members.total;
  return (
    <section ref={ref} tabIndex={-1} className={HELD_SECTION}>
      {!none && <h2 className="m-0 font-serif text-section text-balance">{membersTitle(congress)}</h2>}
      {/* the region stays, so the count or "no match" is announced when it arrives */}
      <div role="status" className={none ? undefined : 'm-0 text-muted empty:sr-only'}>
        {none ? <NoMatch q={q} words={noMemberMatch(q)} /> : members.total ? memberSummary(members.total) : null}
      </div>
      {none ? null : members.loading ? (
        <LoadingRows label={`Searching members of the ${ordinal(congress)} Congress…`} />
      ) : members.error ? (
        <Notice urgent action={<Button onPress={keep(members.retry)}>Try again</Button>}>
          {toError(members.error).message}
        </Notice>
      ) : (
        <RecordList
          records={members.rows.map((m) => ({
            key: m.key,
            number: m.chamber ?? '',
            title: m.name,
            href: m.href,
            meta: (
              <>
                {m.partyWord && (
                  <Party party={m.party} className="mr-2">
                    {m.partyWord}
                  </Party>
                )}
                {m.place}
              </>
            ),
          }))}
        />
      )}
      {members.total > members.rows.length && (
        <Link href="/members" className={link}>
          Browse all members
        </Link>
      )}
    </section>
  );
}

function NoMatch({ q, words }: { q: string; words: string }) {
  return (
    <Notice
      action={
        <a href={congressGovSearch(q)} target="_blank" rel="noopener" className={link}>
          {congressGovLabel(q)}
        </a>
      }
    >
      {words}
    </Notice>
  );
}
