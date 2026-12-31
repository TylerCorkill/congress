'use client';

import Link from 'next/link';
import { useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import {
  Button, DetailLayout, FactList, Frame, LinkButton, LoadingRows, Notice, Party, PartyVoteTable, Pill, RadioGroup, RecordHero, RecordSection, SearchField, SegmentedControl, Select,
  VoteTag, VoteTotals, cx, shownFacts, type PillTone,
} from '@congress/ui';
import { toError } from '@congress/core/fetching';
import { PARTY_NAME, partyKey, safeUrl, STATES, type PartyKey } from '@congress/core/format';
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
import { crossedSet, partyTotalsOf, voteOutcome, VOTE_LABEL, type PartyTotals, type RollCall, type VoteCast, type VoteFact, type VoteMember } from '@congress/core/votes';
import { Panel, PanelHead } from '../../page';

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

// ---------- totals ----------

export { measureHref, partyTotalsOf, totalsTiles, VOTE_LABEL, withBioguide, type PartyTotals } from '@congress/core/votes';
export { useSenateBioguide } from '@congress/core/views/rollCall';

// Party / Yea / Nay / (Present) / Not voting.
export function PartyTable({ rows }: { rows: PartyTotals[] }) {
  const present = rows.some((r) => r.present);
  // Narrower columns on a phone, so the party pill ("Independents") keeps its width.
  const cols = present
    ? 'grid-cols-[minmax(0,1fr)_32px_32px_64px_56px] md:grid-cols-[minmax(0,1fr)_56px_56px_64px_80px]'
    : 'grid-cols-[minmax(0,1fr)_40px_40px_72px] md:grid-cols-[minmax(0,1fr)_64px_64px_88px]';
  const head = ['Party', 'Yea', 'Nay', ...(present ? ['Present'] : []), 'Not voting'];
  return (
    <Panel padded={false} className="flex-[1_1_380px] overflow-hidden">
      <div role="table" aria-label="Votes by party">
        <div role="row" className={cx('grid gap-2 bg-surface-2 px-3 py-3 md:gap-3 md:px-5 text-label tracking-caps text-muted uppercase', cols)}>
          {head.map((h, i) => (
            <span key={h} role="columnheader" className={i ? 'text-right' : undefined}>
              {h}
            </span>
          ))}
        </div>
        {rows.map((r) => (
          <div key={r.party} role="row" className={cx('num grid gap-2 border-t border-line px-3 py-3 text-body md:gap-3 md:px-5', cols)}>
            <span role="cell">
              <Party party={r.party}>{PARTY_NAME[r.party]}</Party>
            </span>
            <span role="cell" className="text-right font-semibold">
              {r.yes}
            </span>
            <span role="cell" className="text-right font-semibold">
              {r.no}
            </span>
            {present && (
              <span role="cell" className="text-right text-muted">
                {r.present}
              </span>
            )}
            <span role="cell" className="text-right text-muted">
              {r.nv}
            </span>
          </div>
        ))}
      </div>
    </Panel>
  );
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

// One dot per senator, grouped by party (D, I, R) then vote: filled for Yea, a ring for
// Nay, grey for present or not voting.
export function SeatGrid({ members }: { members: VoteMember[] }) {
  const seats = useMemo(
    () => [...members].sort((a, b) => 'DIR'.indexOf(partyKey(a.party)) - 'DIR'.indexOf(partyKey(b.party)) || VOTE_ORDER[a.vote] - VOTE_ORDER[b.vote]),
    [members],
  );
  const t = partyTotalsOf(members);
  const desc = t.map((r) => `${PARTY_NAME[r.party]}: ${r.yes} yea, ${r.no} nay, ${r.present + r.nv} not voting`).join('; ');
  return (
    <div
      role="img"
      aria-label={`${members.length} seats, filled for Yea, outlined for Nay, grey for not voting, colored by party. ${desc}.`}
      className="grid grid-cols-[repeat(20,minmax(0,1fr))] gap-1 md:gap-1.5"
    >
      {seats.map((m, i) => {
        const c = PARTY_VAR[partyKey(m.party)];
        const style =
          m.vote === 'Yes'
            ? { background: c, borderColor: c }
            : m.vote === 'No'
              ? { background: 'var(--surface)', borderColor: c }
              : { background: 'var(--border)', borderColor: 'var(--border)' };
        return <span key={i} className="aspect-square rounded-full border-2" style={style} />;
      })}
    </div>
  );
}

// ---------- how members voted ----------

type Show = 'all' | 'Yes' | 'No' | 'crossed';
type GroupBy = 'state' | 'party' | 'vote';

// The member list with a Yea / Nay / Crossed party filter and grouping. Each name links
// to its member page when the Bioguide ID is known.
export function MemberVotes({ data, title, note }: { data: RollCall; title: string; note?: ReactNode }) {
  const [show, setShow] = useState<Show>('all');
  const [group, setGroup] = useState<GroupBy>('state');
  const crossed = useMemo(() => crossedSet(data.members), [data.members]);
  const labels = VOTE_LABEL;
  const list = data.members.filter((m) => (show === 'all' ? true : show === 'crossed' ? crossed.has(m) : m.vote === show));
  const groups = new Map<string, VoteMember[]>();
  const keyOf = (m: VoteMember) => (group === 'state' ? STATES[m.state] || m.state : group === 'party' ? PARTY_NAME[partyKey(m.party)] : labels[m.vote]);
  const sorted = [...list].sort((a, b) =>
    group === 'vote'
      ? VOTE_ORDER[a.vote] - VOTE_ORDER[b.vote] || a.state.localeCompare(b.state)
      : keyOf(a).localeCompare(keyOf(b)) || a.state.localeCompare(b.state) || a.name.localeCompare(b.name),
  );
  for (const m of sorted) groups.set(keyOf(m), [...(groups.get(keyOf(m)) || []), m]);
  const count = (s: Show) => (s === 'all' ? data.members.length : s === 'crossed' ? crossed.size : data.members.filter((m) => m.vote === s).length);

  return (
    <Panel padded={false}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-line px-5 py-3.5">
        <PanelHead title={title} />
        <SegmentedControl
          aria-label="Show"
          options={(
            [
              ['all', 'All'],
              ['Yes', 'Yea'],
              ['No', 'Nay'],
              ['crossed', 'Crossed party'],
            ] as [Show, string][]
          ).map(([k, l]) => [k, `${l} (${count(k)})`])}
          value={show}
          onChange={setShow}
        />
        <span className="ml-auto flex items-center gap-2 text-small text-muted">
          <Select
            aria-label="Group by"
            options={[
              { id: 'state', label: 'Group by state' },
              { id: 'party', label: 'Group by party' },
              { id: 'vote', label: 'Group by vote' },
            ]}
            value={group}
            onChange={(g) => setGroup(g as GroupBy)}
          />
        </span>
      </div>
      {list.length ? (
        <div className={cx('px-5 pt-2 pb-4', group === 'state' ? 'grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-x-6' : 'flex flex-col gap-4')}>
          {group === 'state'
            ? sorted.map((m, i) => <MemberLine key={m.bioguideId || m.lisId || `${m.name}-${i}`} m={m} label={labels[m.vote]} />)
            : [...groups].map(([g, ms]) => (
                <section key={g} aria-label={g}>
                  <h3 className="mt-2 mb-1 font-sans text-label tracking-caps text-muted uppercase">
                    {g} <span className="num">· {ms.length}</span>
                  </h3>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-x-6">
                    {ms.map((m, i) => (
                      <MemberLine key={m.bioguideId || m.lisId || `${m.name}-${i}`} m={m} label={labels[m.vote]} />
                    ))}
                  </div>
                </section>
              ))}
        </div>
      ) : (
        <p className="m-0 px-5 py-6 text-control text-muted">No members match.</p>
      )}
      {note && <p className="m-0 px-5 pb-4 text-small text-muted">{note}</p>}
    </Panel>
  );
}

function MemberLine({ m, label }: { m: VoteMember; label: string }) {
  return (
    <div className="flex min-h-11 items-center gap-2.5 border-b border-surface-2 py-2 text-control">
      <span className="w-9 shrink-0 text-small font-semibold text-muted">{m.state}</span>
      {m.bioguideId ? <Link href={memberHref(m.bioguideId)}>{m.name}</Link> : <span>{m.name}</span>}
      <Party party={m.party}>{partyKey(m.party)}</Party>
      <VoteTag vote={m.vote} className="ml-auto">
        {label}
      </VoteTag>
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
