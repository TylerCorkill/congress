'use client';

import Link from 'next/link';
import { useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import {
  Button, DetailLayout, FactList, Frame, LinkButton, LoadingRows, Notice, PartyVoteTable, Pill, RadioGroup, RecordHero, RecordSection, SearchField, Select,
  VoteTotals, cx, shownFacts, type PillTone,
} from '@congress/ui';
import { toError } from '@congress/core/fetching';
import { PARTY_NAME, partyKey, safeUrl, type PartyKey } from '@congress/core/format';
import {
  countLine,
  FIRST_ROWS,
  firstRows,
  GROUPINGS,
  isCandidateVote,
  memberList,
  partyState,
  voteChoices,
  voteWord,
  type MemberGrouping,
  type VoteChoice,
} from '@congress/core/memberList';
import { memberHref } from '@congress/core/routes';
import { partyTotalsOf, voteOutcome, type PartyTotals, type VoteCast, type VoteFact, type VoteMember } from '@congress/core/votes';

// Pieces shared by the roll-call pages (/vote/senate/..., /house-vote/...) and the Votes list.

// The keyboard ring of a plain link, as the library's controls draw it.
const linkRing = 'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent';

// ---------- results and measures ----------

// Result pill: tone "passed" (accent) in lists, "law" (success) on a roll call's own page.
export function ResultPill({ result, strong = false }: { result: string; strong?: boolean }) {
  const o = voteOutcome(result);
  const tone: PillTone = o === 'failed' ? 'bad' : o === 'passed' ? (strong ? 'law' : 'passed') : 'neutral';
  return <Pill tone={tone}>{result}</Pill>;
}

// ---------- header actions ----------

// "Vote 313" / "Vote 315" around this roll call. last: the session's highest roll, when known.
export function RollNav({ roll, last, href }: { roll: number; last?: number; href: (roll: number) => string }) {
  return (
    <>
      {roll > 1 && (
        <LinkButton href={href(roll - 1)} aria-label={`Previous roll call, vote ${roll - 1}`}>
          Vote {roll - 1}
        </LinkButton>
      )}
      {(last == null || roll < last) && (
        <LinkButton href={href(roll + 1)} aria-label={`Next roll call, vote ${roll + 1}`}>
          Vote {roll + 1}
        </LinkButton>
      )}
    </>
  );
}

// ---------- the Senate chamber ----------

const PARTY_VAR: Record<PartyKey, string> = { D: 'var(--c-D)', R: 'var(--c-R)', I: 'var(--c-I)' };
const VOTE_ORDER: Record<VoteCast, number> = { Yes: 0, No: 1, Present: 2, 'Not Voting': 3 };

// One dot per senator, grouped by party (D, I, R) then vote: filled for Yes, a ring for
// No, grey for present or not voting.
export function SeatGrid({ members }: { members: VoteMember[] }) {
  const seats = useMemo(
    () => [...members].sort((a, b) => 'DIR'.indexOf(partyKey(a.party)) - 'DIR'.indexOf(partyKey(b.party)) || VOTE_ORDER[a.vote] - VOTE_ORDER[b.vote]),
    [members],
  );
  const t = partyTotalsOf(members);
  const desc = t.map((r) => `${PARTY_NAME[r.party]}: ${r.yes} yes, ${r.no} no, ${r.present + r.nv} not voting`).join('; ');
  return (
    <div
      role="img"
      aria-label={`${members.length} seats, filled for Yes, outlined for No, grey for not voting, colored by party. ${desc}.`}
      className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-1 md:gap-1.5"
    >
      {seats.map((m, i) => {
        const c = PARTY_VAR[partyKey(m.party)];
        const style =
          m.vote === 'Yes'
            ? { background: c, borderColor: c }
            : m.vote === 'No'
              ? { background: 'transparent', borderColor: c }
              : { background: 'var(--border)', borderColor: 'var(--border)' };
        return <span key={i} className="aspect-square rounded-full border-2" style={style} />;
      })}
    </div>
  );
}

// ---------- how each member voted (both chambers) ----------

// The layout's steps: Tailwind's `desktop:` (1100px) and `tablet:` (700px).
const DESKTOP = '(min-width: 68.75rem)';
const TABLET = '(min-width: 43.75rem)';

function onWidthChange(notify: () => void) {
  const queries = [DESKTOP, TABLET].map((q) => window.matchMedia(q));
  queries.forEach((q) => q.addEventListener('change', notify));
  return () => queries.forEach((q) => q.removeEventListener('change', notify));
}
const firstRowsHere = () => FIRST_ROWS[window.matchMedia(DESKTOP).matches ? 'desktop' : window.matchMedia(TABLET).matches ? 'tablet' : 'phone'];
const firstRowsOnServer = () => FIRST_ROWS.desktop;

const PARTY_TONE: Record<PartyKey, string> = { D: 'text-dem', R: 'text-rep', I: 'text-ind' };
const VOTE_TONE: Record<VoteCast, string> = { Yes: 'text-yes', No: 'text-no', Present: 'text-muted', 'Not Voting': 'text-muted' };

/**
 * Every member's vote: a "Name or state" search, the vote choice, grouping, and the first
 * 60, 40 or 20 rows (desktop, tablet, phone) until "Show all". It draws no title: put it in a
 * RecordSection. Its logic and wording are @congress/core/memberList.
 */
export function MemberVoteList({ members, note }: { members: VoteMember[]; note?: ReactNode }) {
  const [query, setQuery] = useState('');
  const [vote, setVote] = useState<VoteChoice>('all');
  const [group, setGroup] = useState<MemberGrouping>('none');
  const [all, setAll] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const limit = useSyncExternalStore(onWidthChange, firstRowsHere, firstRowsOnServer);
  const candidates = useMemo(() => isCandidateVote(members), [members]);
  const choices = useMemo(() => voteChoices(members), [members]);
  const list = useMemo(() => memberList(members, { query, vote, group }), [members, query, vote, group]);
  const groups = all ? list.groups : firstRows(list.groups, limit);
  const shown = all ? list.matched : Math.min(limit, list.matched);

  // A new search, choice or grouping goes back to the first rows.
  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setAll(false);
    };
  // Focus goes to the first name that wasn't showing.
  const showAll = () => {
    flushSync(() => setAll(true));
    listRef.current!.querySelectorAll<HTMLElement>('[data-name]')[limit].focus();
  };

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
        <SearchField label="Name or state" value={query} onChange={change(setQuery)} autoComplete="off" className="w-full tablet:w-60" />
        {!candidates && <RadioGroup label="Vote" options={choices} value={vote} onChange={change(setVote)} />}
        <Select label="Group by" options={GROUPINGS} value={group} onChange={change(setGroup)} className="w-full tablet:w-36" />
      </div>
      <p role="status" className="num m-0 text-small text-muted">
        {countLine(shown, list)}
      </p>
      <div ref={listRef} aria-live="off" className="flex flex-col gap-8 empty:hidden">
        {groups.map((g) =>
          g.heading ? (
            <section key={g.key} aria-label={g.heading} className="flex flex-col gap-2">
              <h3 className="m-0 font-sans text-body-strong">
                {g.heading}, <span className="num">{g.total}</span>
              </h3>
              <MemberRows members={g.members} />
            </section>
          ) : (
            <MemberRows key={g.key} members={g.members} />
          ),
        )}
      </div>
      {shown < list.matched && (
        <Button variant="primary" className="self-start" onPress={showAll}>
          Show all {list.matched}
        </Button>
      )}
      {note && <p className="m-0 text-small text-muted">{note}</p>}
    </div>
  );
}

// Names read down the columns: three on a desktop, two on a tablet, one on a phone.
function MemberRows({ members }: { members: VoteMember[] }) {
  const name = cx('inline-flex min-h-11 items-center font-serif text-item', linkRing);
  return (
    <ul className="m-0 list-none columns-1 gap-x-12 p-0 tablet:columns-2 desktop:columns-3">
      {members.map((m, i) => (
        <li key={m.bioguideId || m.lisId || `${m.name}-${i}`} className="flex min-w-0 break-inside-avoid items-baseline gap-3 border-b border-line">
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
            {m.bioguideId ? (
              <Link data-name href={memberHref(m.bioguideId)} className={cx(name, 'text-ink underline-offset-4')}>
                {m.name}
              </Link>
            ) : (
              <span data-name tabIndex={-1} className={name}>
                {m.name}
              </span>
            )}
            <span className={cx('text-small font-bold whitespace-nowrap', PARTY_TONE[partyKey(m.party)])}>{partyState(m)}</span>
          </span>
          <span className={cx('ml-auto text-right text-small font-bold', m.cast ? 'text-ink' : VOTE_TONE[m.vote])}>{voteWord(m)}</span>
        </li>
      ))}
    </ul>
  );
}

// ---------- a roll call's page (both chambers) ----------

// The vote is still loading, or failed to load. The band names the page from the address at
// once, so it doesn't pop in with the data. actions (previous and next) show only on a
// failure, so it isn't a dead end. No onRetry: trying again wouldn't help.
export function VotePending({ number, loading, error, onRetry, actions }: { number: string; loading: boolean; error: unknown; onRetry?: () => void; actions?: ReactNode }) {
  return (
    <>
      <RecordHero title={number} actions={!loading && actions} />
      <VoteBody>
        {loading ? (
          <LoadingRows label={`Loading ${number}`} />
        ) : (
          <Notice urgent title="This vote can’t be shown" action={onRetry && <Button onPress={onRetry}>Try again</Button>}>
            {toError(error).message}
          </Notice>
        )}
      </VoteBody>
    </>
  );
}

// The band's controls: previous and next vote, and the official record.
export function VoteActions({ roll, last, href, source, sourceLabel }: { roll: number; last?: number; href: (roll: number) => string; source?: string; sourceLabel?: string }) {
  const url = safeUrl(source);
  return (
    <>
      <RollNav roll={roll} last={last} href={href} />
      {url && sourceLabel && (
        <LinkButton href={url} target="_blank" rel="noopener">
          {sourceLabel}
        </LinkButton>
      )}
    </>
  );
}

// Everything under the band, spaced as on every record page (on top of <main>'s own gap).
export function VoteBody({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-11.5 pt-3 pb-3 tablet:gap-13 tablet:pt-6 tablet:pb-6 desktop:gap-15 desktop:pt-8.5 desktop:pb-9">{children}</div>;
}

// "How the House voted" (split sentence, totals, then children: the seat chart's place)
// beside "By party" and "At a glance". With no yes or no votes (a quorum call, a Speaker
// election) there is no such section, and the frames stand side by side. The party table
// is left out when no one voted yes, no or present; pass no parties to leave it out.
export function VoteOverview({
  chamber,
  split,
  parties,
  facts,
  children,
}: {
  chamber: 'House' | 'Senate';
  split: string;
  parties: PartyTotals[];
  facts: VoteFact[];
  children?: ReactNode;
}) {
  const yes = parties.reduce((n, p) => n + p.yes, 0);
  const no = parties.reduce((n, p) => n + p.no, 0);
  const shown = shownFacts(
    facts.map(({ label, text, href }) => ({
      label,
      value: href ? (
        // At least 44px to tap, without spreading the row.
        <Link href={href} className={cx('-my-2.5 inline-flex min-h-11 items-center underline underline-offset-4', linkRing)}>
          {text}
        </Link>
      ) : (
        text
      ),
    })),
  );
  const frames = (
    <>
      {parties.some((p) => p.yes || p.no || p.present) && (
        <Frame title="By party">
          <PartyVoteTable parties={parties.map(({ nv, ...p }) => ({ ...p, notVoting: nv }))} />
        </Frame>
      )}
      {shown.length > 0 && (
        <Frame title="At a glance">
          <FactList facts={shown} />
        </Frame>
      )}
    </>
  );
  if (!yes && !no) return <div className="grid grid-cols-1 items-start gap-8 tablet:grid-cols-2">{frames}</div>;
  return (
    <DetailLayout aside={frames}>
      <RecordSection title={`How the ${chamber} voted`}>
        {split && <p className="m-0 max-w-[38em] font-serif text-standfirst text-pretty">{split}</p>}
        <VoteTotals yes={yes} no={no} />
        {children}
      </RecordSection>
    </DetailLayout>
  );
}
