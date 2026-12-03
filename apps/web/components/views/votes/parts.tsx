'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactNode } from 'react';
import { congressApi } from '@congress/api/generated';
import { LinkButton, Party, Pill, SegmentedControl, Select, VoteTag, cx, type PillTone } from '@congress/ui';
import { useAppDispatch } from '@congress/core/store';
import { allPages, useAsync } from '@congress/core/fetching';
import { PARTY_NAME, partyKey, STATES, stateCode, type PartyKey } from '@congress/core/format';
import { citationHref } from '@congress/core/citations';
import { legHref, memberHref } from '@congress/core/routes';
import { voteOutcome, type RollCall, type VoteCast, type VoteMember, type VoteRow } from '@congress/core/votes';
import { Panel, PanelHead } from '../../page';

// Pieces shared by the roll-call pages (/vote/senate/..., /house-vote/...) and the Votes list.

// ---------- results and measures ----------

// Result pill: tone "passed" (accent) in lists, "law" (success) on a roll call's own page.
export function ResultPill({ result, strong = false }: { result: string; strong?: boolean }) {
  const o = voteOutcome(result);
  const tone: PillTone = o === 'failed' ? 'bad' : o === 'passed' ? (strong ? 'law' : 'passed') : 'neutral';
  return <Pill tone={tone}>{result}</Pill>;
}

// The in-app page of a measure a roll call was on: a bill, an amendment or a nomination.
// House rows carry [type, number]; Senate rows only the cited text ("H.R. 3684", "PN12").
export function measureHref(row: Pick<VoteRow, 'congress' | 'issue' | 'leg'>): string | null {
  if (row.leg) return legHref(row.congress, row.leg[0], row.leg[1]);
  const issue = row.issue.trim();
  const pn = issue.match(/^PN\s?(\d+(?:-\d+)?)$/i);
  if (pn) return `/nomination/${row.congress}/${pn[1]}`;
  const m = issue.match(/^(.*?)\s?(\d+)$/);
  return m ? citationHref('leg', m[1], m[2], row.congress) : null;
}

// ---------- totals ----------

export type PartyTotals = { party: PartyKey; yes: number; no: number; present: number; nv: number };
export const VOTE_LABEL: Record<VoteCast, string> = { Yes: 'Yea', No: 'Nay', Present: 'Present', 'Not Voting': 'Not voting' };

export function partyTotalsOf(members: VoteMember[]): PartyTotals[] {
  const by = new Map<PartyKey, PartyTotals>();
  for (const m of members) {
    const p = partyKey(m.party);
    const t = by.get(p) || { party: p, yes: 0, no: 0, present: 0, nv: 0 };
    if (m.vote === 'Yes') t.yes++;
    else if (m.vote === 'No') t.no++;
    else if (m.vote === 'Present') t.present++;
    else t.nv++;
    by.set(p, t);
  }
  return (['D', 'I', 'R'] as PartyKey[]).filter((p) => by.has(p)).map((p) => by.get(p)!);
}

export function totalsTiles(rows: PartyTotals[]) {
  const sum = (k: keyof Omit<PartyTotals, 'party'>) => rows.reduce((n, r) => n + r[k], 0);
  return [
    { n: sum('yes'), label: 'Yea', tone: 'yes' as const },
    { n: sum('no'), label: 'Nay', tone: 'no' as const },
    ...(sum('present') ? [{ n: sum('present'), label: 'Present', tone: 'muted' as const }] : []),
    { n: sum('nv'), label: 'Not voting', tone: 'muted' as const },
  ];
}

// Party / Yea / Nay / (Present) / Not voting.
export function PartyTable({ rows }: { rows: PartyTotals[] }) {
  const present = rows.some((r) => r.present);
  const cols = present ? 'grid-cols-[minmax(0,1fr)_56px_56px_64px_80px]' : 'grid-cols-[minmax(0,1fr)_64px_64px_88px]';
  const head = ['Party', 'Yea', 'Nay', ...(present ? ['Present'] : []), 'Not voting'];
  return (
    <Panel padded={false} className="flex-[1_1_380px] overflow-hidden">
      <div role="table" aria-label="Votes by party">
        <div role="row" className={cx('grid gap-3 bg-surface-2 px-5 py-3 text-label tracking-caps text-muted uppercase', cols)}>
          {head.map((h, i) => (
            <span key={h} role="columnheader" className={i ? 'text-right' : undefined}>
              {h}
            </span>
          ))}
        </div>
        {rows.map((r) => (
          <div key={r.party} role="row" className={cx('num grid gap-3 border-t border-line px-5 py-3 text-body', cols)}>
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

// Who voted against most of their own party (Yea/Nay only).
function crossedSet(members: VoteMember[]) {
  const maj = new Map<PartyKey, VoteCast>();
  for (const p of ['D', 'R', 'I'] as PartyKey[]) {
    const ms = members.filter((m) => partyKey(m.party) === p);
    const y = ms.filter((m) => m.vote === 'Yes').length;
    const n = ms.filter((m) => m.vote === 'No').length;
    if (y !== n) maj.set(p, y > n ? 'Yes' : 'No');
  }
  return new Set(members.filter((m) => (m.vote === 'Yes' || m.vote === 'No') && maj.has(partyKey(m.party)) && maj.get(partyKey(m.party)) !== m.vote));
}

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

// ---------- Senate Bioguide IDs ----------

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');

// senate.gov's roll-call XML names senators by LIS ID only. Match them to Bioguide IDs by
// state and last name against the Congress's member list (one to three requests, cached a
// day by the proxy). Skipped in demo mode; unmatched senators just don't link.
export function useSenateBioguide(congress: number, enabled: boolean) {
  const dispatch = useAppDispatch();
  const q = useAsync(
    (signal) =>
      allPages(
        (offset, limit) =>
          // currentMember=false: without it congress.gov lists only members serving today.
          dispatch(congressApi.endpoints.getMembersByCongressNumber.initiate({ congress, offset, limit, currentMember: false }, { subscribe: false })).unwrap(),
        (r) => r.members,
        { maxPages: 4, signal },
      ),
    [congress],
    enabled,
  );
  return useMemo(() => {
    const ids = new Map<string, string>();
    for (const m of q.data || []) {
      if (!m.bioguideId || !(m.terms?.item || []).some((t) => /senate/i.test(t.chamber || ''))) continue;
      const last = String(m.name || '').split(',')[0];
      ids.set(`${stateCode(m.state)}|${norm(last)}`, m.bioguideId);
    }
    return ids;
  }, [q.data]);
}

export function withBioguide(data: RollCall, ids: Map<string, string>): RollCall {
  if (!ids.size) return data;
  return {
    ...data,
    members: data.members.map((m) => {
      if (m.bioguideId) return m;
      // "Catherine Cortez Masto": try everything after the first name, then the last word.
      const words = m.name.split(' ');
      const id = ids.get(`${m.state}|${norm(words.slice(1).join(' ') || m.name)}`) || ids.get(`${m.state}|${norm(words[words.length - 1])}`);
      return id ? { ...m, bioguideId: id } : m;
    }),
  };
}
