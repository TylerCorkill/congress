'use client';

import Link from 'next/link';
import { pageTitle, searchName } from '@congress/core/pageTitles';
import { Fragment, useEffect, useRef } from 'react';
import { Button, DetailLayout, Frame, LoadingRows, Notice, PageTitle, Pager, RecordList, Section, SearchField, cx, partyOf, type ListRecord } from '@congress/ui';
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
  searchSections,
  TITLE_SEARCH_LABEL,
  useBillLookup,
  useFoundEvent,
  useMemberMatches,
  useSearch,
  useTitleMatches,
  type TitleMatchesView,
} from '@congress/core/views/search';
import { Held, keepOnClick, keptRing, useKeptFocus } from '../keepFocus';
import { CongressPicker, ListPage } from '../page';
import { NothingYet } from '../ui';
import { useDocumentTitle } from '../useDocumentTitle';

// /search?q=: the query is read as the records it could name (@congress/core/search), and,
// when it reads as a member, a state or nothing, matched against bill titles. The readings, the
// direct jump, the lookups and the words come from @congress/core/views/search; this draws them.

const link = 'inline-flex min-h-11 items-center text-accent underline underline-offset-4';
const PARTY_TEXT = { D: 'text-dem', R: 'text-rep', I: 'text-ind' };

type Props = { q: string; congress: number; show?: 'titles'; offset?: number };
type Members = ReturnType<typeof useMemberMatches>;

export function SearchView(props: Props) {
  const s = useSearch(props);
  const { q, congress, readings, direct, value, setValue } = s;
  const titles = useTitleMatches(props);
  useDocumentTitle(pageTitle(searchName(props)));
  const demoKey = useDemoKey();
  const name = readings[0]?.kind === 'member' ? readings[0].name : '';
  // with titles to search too, what the page says of members depends on both
  const members = useMemberMatches(name, congress, !!name && !demoKey && !titles.full);
  useFoundEvent({ q, congress, readings, members, titles });
  const noMember = !!name && !demoKey && !members.loading && !members.error && !members.notYet && !members.total;
  // "Read as a member's name." is wrong about words that only bills have
  const readAs = readings.length > 0 && !(noMember && titles.state === 'ready' && titles.total > 0);
  const results = q ? (
    direct ? (
      <LoadingRows rows={0} label={`Opening ${citation(readings[0])}…`} />
    ) : titles.state !== 'off' ? (
      <Found view={titles} readings={readings} congress={congress} q={q} offset={props.offset ?? 0} members={members} noMember={noMember} />
    ) : name ? (
      <MemberResults members={members} congress={congress} q={q} />
    ) : readings.length ? (
      <Results readings={readings} congress={congress} />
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
            <SearchField label={TITLE_SEARCH_LABEL} className="min-w-0 flex-[1_1_14rem]" value={value} onChange={setValue} autoComplete="off" autoFocus={!q} />
            {/* the field's 48px: the button's own padding would make it 52 */}
            <Button type="submit" variant="primary" className="min-h-12! py-2!">
              Search
            </Button>
          </div>
          <CongressPicker list="search" congress={congress} className="min-w-45" />
          {q && readAs && <ReadAs readings={readings} congress={congress} listed={s.listed} />}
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

// Bills are looked up; everything else is listed from the reading itself. A query with a bill
// number or a link with no page has that one reading. (Names are MemberResults'.)
function Results({ readings, congress }: { readings: Reading[]; congress: number }) {
  const first = readings[0];
  if (first.kind === 'bill') return <Bills r={first} congress={congress} />;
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
    <Section key={section.key} title={section.title}>
      <RecordList records={section.rows} />
    </Section>
  ));
}

type BillReading = Extract<Reading, { kind: 'bill' }>;

function Bills({ r, congress }: { r: BillReading; congress: number }) {
  const demoKey = useDemoKey();
  return (
    <Section title={billSectionTitle(r)}>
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
    </Section>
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
function MemberResults({ members, congress, q }: { members: Members; congress: number; q: string }) {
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
  return <MemberMatches members={members} congress={congress} q={q} />;
}

const HELD_SECTION = `flex min-w-0 flex-col gap-5 ${keptRing}`;

// silent: with none, say nothing, as the bill titles under it have the answer. The element
// stays, so focus left on it does.
function MemberMatches({ members, congress, q, silent }: { members: Members; congress: number; q: string; silent?: boolean }) {
  const { ref, keep } = useKeptFocus<HTMLElement>();
  // The same element as the matches below, so the focus the way back leaves on it stays.
  if (members.notYet)
    return (
      <section ref={ref} tabIndex={-1} className={HELD_SECTION}>
        <NothingYet {...members.notYet} keep={keep} />
      </section>
    );
  const none = !members.loading && !members.error && !members.total;
  if (none && silent) return <section ref={ref} tabIndex={-1} className="sr-only" />;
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
                {m.partyWord && <span className={cx('mr-2 font-bold', PARTY_TEXT[partyOf(m.party)])}>{m.partyWord}</span>}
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

// ---------- members, a state and bill titles ----------

type Titles = Exclude<TitleMatchesView, { state: 'off' }>;

type FoundProps = { view: Titles; readings: Reading[]; congress: number; q: string; offset: number; members: Members; noMember: boolean };

// Members (or the state's row) first, then the bills whose titles match.
function Found({ view, readings, congress, q, offset, members, noMember }: FoundProps) {
  const kind = readings[0]?.kind;
  const state = kind === 'state' && !view.full && searchSections(readings, congress);
  return (
    <>
      {kind === 'member' && !view.full && view.state !== 'needsKey' && (
        <MemberMatches members={members} congress={congress} q={q} silent={noMember && view.state !== 'failed'} />
      )}
      {state &&
        state.map((section) => (
          <Section key={section.key} title={section.title}>
            <RecordList records={section.rows} />
          </Section>
        ))}
      {view.state === 'needsKey' ? (
        // one note for members and titles both
        <Notice
          action={
            kind === 'member' ? (
              <Link href="/members" className={link}>
                Browse members by state
              </Link>
            ) : kind ? undefined : (
              <CongressGov q={q} />
            )
          }
        >
          {view.words}
        </Notice>
      ) : (
        // a Congress with no members listed yet already leads to the one before
        <TitleMatches view={view} q={q} offset={offset} alone={!view.full && (!kind || noMember)} ledBack={kind === 'member' && !view.full && !!members.notYet} />
      )}
    </>
  );
}

// alone: nothing else on the page matched, so "no bill" is "nothing". ledBack: the link a
// Congress back is on the page already.
function TitleMatches({ view, q, offset, alone, ledBack }: { view: Exclude<Titles, { state: 'needsKey' }>; q: string; offset: number; alone: boolean; ledBack: boolean }) {
  const { ref, keep } = useKeptFocus<HTMLElement>();
  const place = `${view.full}|${offset}`;
  const last = useRef(place);
  // Another page of the list: focus goes to its start, which is scrolled to if it is above.
  useEffect(() => {
    if (last.current === place) return;
    last.current = place;
    const section = ref.current!;
    section.focus({ preventScroll: true });
    if (section.getBoundingClientRect().top < 0) section.scrollIntoView({ block: 'start' });
  }, [place, ref]);
  const head = view.state === 'searching' || view.state === 'ready' ? view.head : undefined;
  const none = view.state === 'ready' ? view.none : undefined;
  const back = ledBack ? undefined : none?.previous;
  // only the heading over again, for a screen reader: it must not take a row of its own
  const spoken = view.state === 'ready' && !!head && !none;
  const records: ListRecord[] =
    view.state === 'ready'
      ? view.rows.map(({ status, ...row }) => ({
          ...row,
          // a sentence is never cut; official wording stops at 2 lines on phones, 3 wider
          status: status && (status.plain ? status.text : <span className="line-clamp-2 tablet:line-clamp-3">{status.text}</span>),
        }))
      : [];
  return (
    <section ref={ref} tabIndex={-1} className={HELD_SECTION}>
      {head && (
        <>
          <h2 className="m-0 font-serif text-section text-balance">{head.heading}</h2>
          <p className="m-0 text-muted">{head.note}</p>
        </>
      )}
      {/* always there, so each answer is announced; the progress figures are outside it, so
          the wait is announced once and not at every step */}
      <div role="status" className={spoken ? 'sr-only' : 'min-w-0 empty:sr-only'}>
        {view.state === 'searching' || view.state === 'preparing' ? (
          <p className="m-0 text-muted">{view.words}</p>
        ) : none ? (
          <Notice
            action={
              (back || alone) && (
                <span className="flex flex-wrap gap-x-6">
                  {back && (
                    <Link href={back.href} onClick={keepOnClick(keep)} className={link}>
                      {back.label}
                    </Link>
                  )}
                  {alone && <CongressGov q={q} />}
                </span>
              )
            }
          >
            {alone ? none.nothingWords : none.words}
          </Notice>
        ) : head ? (
          head.heading
        ) : null}
      </div>
      {view.state === 'preparing' && view.progress && <p className="num m-0 text-muted">{view.progress}</p>}
      {view.state === 'failed' && (
        <Notice urgent action={<Button onPress={keep(view.retry)}>Try again</Button>}>
          {view.words} {view.message}
        </Notice>
      )}
      <RecordList records={records} statusLayout="sentence" />
      {view.state === 'ready' && view.all && (
        <p className="m-0">
          <Link href={view.all.href} className={`${link} font-bold`}>
            {view.all.label}
          </Link>
        </p>
      )}
      {head?.pager && <Pager {...head.pager} />}
    </section>
  );
}

function CongressGov({ q }: { q: string }) {
  return (
    <a href={congressGovSearch(q)} target="_blank" rel="noopener" className={link}>
      {congressGovLabel(q)}
    </a>
  );
}

function NoMatch({ q, words }: { q: string; words: string }) {
  return <Notice action={<CongressGov q={q} />}>{words}</Notice>;
}
