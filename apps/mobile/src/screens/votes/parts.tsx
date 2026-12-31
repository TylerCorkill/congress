import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { PARTY_NAME, partyKey, type PartyKey } from '@congress/core/format';
import { countLine, FIRST_ROWS, firstRows, GROUPINGS, isCandidateVote, memberList, partyState, voteChoices, voteWord, type MemberGrouping, type VoteChoice } from '@congress/core/memberList';
import { memberHref } from '@congress/core/routes';
import { partyTotalsOf, voteOutcome, type PartyTotals, type VoteCast, type VoteMember } from '@congress/core/votes';
import { Button, LinkButton, Party, Pill, RadioGroup, SearchField, Select, type PillTone } from '@congress/ui';
import { MIN_TOUCH, Text, useTheme } from '@congress/ui/native';
import { Panel, RowLink } from '../kit';

// Pieces shared by the roll-call screens (/vote/senate/..., /house-vote/...), the bill's
// Votes tab and the Votes list (apps/web/components/views/votes/parts.tsx).

// Result pill: tone "passed" (accent) in lists, "law" (success) on a roll call's own screen.
export function ResultPill({ result, strong = false }: { result: string; strong?: boolean }) {
  const o = voteOutcome(result);
  const tone: PillTone = o === 'failed' ? 'bad' : o === 'passed' ? (strong ? 'law' : 'passed') : 'neutral';
  return <Pill tone={tone}>{result}</Pill>;
}

// Party / Yea / Nay / (Present) / Not voting.
export function PartyTable({ rows }: { rows: PartyTotals[] }) {
  const t = useTheme();
  const present = rows.some((r) => r.present);
  const head = ['Party', 'Yea', 'Nay', ...(present ? ['Present'] : []), 'Not voting'];
  const cell = (i: number) => (i ? { width: t.wide ? 72 : 52, textAlign: 'right' as const } : { flex: 1 });
  return (
    <Panel padded={false}>
      <View accessibilityLabel="Votes by party">
        <View style={{ flexDirection: 'row', gap: 8, backgroundColor: t.colors.surface2, paddingHorizontal: 20, paddingVertical: 12 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {head.map((h, i) => (
            <Text key={h} token="label" tone="muted" caps style={cell(i)}>
              {h}
            </Text>
          ))}
        </View>
        {rows.map((r) => (
          <View
            key={r.party}
            accessible
            accessibilityLabel={`${PARTY_NAME[r.party]}: ${r.yes} yea, ${r.no} nay${present ? `, ${r.present} present` : ''}, ${r.nv} not voting`}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border, paddingHorizontal: 20, paddingVertical: 12 }}
          >
            <View style={cell(0)}>
              <Party party={r.party}>{PARTY_NAME[r.party]}</Party>
            </View>
            <Text weight={600} num style={cell(1)}>
              {r.yes}
            </Text>
            <Text weight={600} num style={cell(2)}>
              {r.no}
            </Text>
            {present && (
              <Text tone="muted" num style={cell(3)}>
                {r.present}
              </Text>
            )}
            <Text tone="muted" num style={cell(4)}>
              {r.nv}
            </Text>
          </View>
        ))}
      </View>
    </Panel>
  );
}

// "Vote 313" / "Vote 315" around this roll call. last: the session's highest roll, when known.
export function RollNav({ roll, last, href }: { roll: number; last?: number; href: (roll: number) => string }) {
  return (
    <>
      {roll > 1 && (
        <LinkButton href={href(roll - 1)} aria-label={`Previous roll call, vote ${roll - 1}`} testID="roll-prev">
          {`Vote ${roll - 1}`}
        </LinkButton>
      )}
      {(last == null || roll < last) && (
        <LinkButton href={href(roll + 1)} aria-label={`Next roll call, vote ${roll + 1}`} testID="roll-next">
          {`Vote ${roll + 1}`}
        </LinkButton>
      )}
    </>
  );
}

// ---------- the Senate chamber ----------

const PARTY_VAR: Record<PartyKey, 'cD' | 'cR' | 'cI'> = { D: 'cD', R: 'cR', I: 'cI' };
const VOTE_ORDER: Record<VoteCast, number> = { Yes: 0, No: 1, Present: 2, 'Not Voting': 3 };

// One dot per senator, grouped by party (D, I, R) then vote: filled for Yea, a ring for
// Nay, grey for present or not voting. 20 to a row, like the web.
export function SeatGrid({ members }: { members: VoteMember[] }) {
  const t = useTheme();
  const [w, setW] = useState(0);
  const seats = useMemo(
    () => [...members].sort((a, b) => 'DIR'.indexOf(partyKey(a.party)) - 'DIR'.indexOf(partyKey(b.party)) || VOTE_ORDER[a.vote] - VOTE_ORDER[b.vote]),
    [members],
  );
  const totals = partyTotalsOf(members);
  const desc = totals.map((r) => `${PARTY_NAME[r.party]}: ${r.yes} yea, ${r.no} nay, ${r.present + r.nv} not voting`).join('; ');
  const gap = t.wide ? 6 : 4;
  const size = w ? Math.floor((w - gap * 19) / 20) : 0;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${members.length} seats, filled for Yea, outlined for Nay, grey for not voting, colored by party. ${desc}.`}
      onLayout={(e) => setW(Math.floor(e.nativeEvent.layout.width))}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}
    >
      {size > 0 &&
        seats.map((m, i) => {
          const c = t.colors[PARTY_VAR[partyKey(m.party)]];
          const style = m.vote === 'Yes' ? { backgroundColor: c, borderColor: c } : m.vote === 'No' ? { backgroundColor: t.colors.surface, borderColor: c } : { backgroundColor: t.colors.border, borderColor: t.colors.border };
          return <View key={i} style={[{ width: size, height: size, borderRadius: size / 2, borderWidth: 2 }, style]} />;
        })}
    </View>
  );
}

// ---------- how each member voted (both chambers) ----------

const PARTY_TONE = { D: 'dem', R: 'rep', I: 'ind' } as const;
const VOTE_TONE = { Yes: 'yes', No: 'no', Present: 'muted', 'Not Voting': 'muted' } as const;

/**
 * Every member's vote: a "Name or state" search, the vote choice, grouping, and the first 20 rows
 * until "Show all". It draws no title: put it in a RecordSection. Its logic and wording are
 * @congress/core/memberList (the web's MemberVoteList).
 */
export function MemberVoteList({ members, note }: { members: VoteMember[]; note?: ReactNode }) {
  const [query, setQuery] = useState('');
  const [vote, setVote] = useState<VoteChoice>('all');
  const [group, setGroup] = useState<MemberGrouping>('none');
  const [all, setAll] = useState(false);
  const candidates = useMemo(() => isCandidateVote(members), [members]);
  const choices = useMemo(() => voteChoices(members), [members]);
  const list = useMemo(() => memberList(members, { query, vote, group }), [members, query, vote, group]);
  const limit = FIRST_ROWS.phone;
  const groups = all ? list.groups : firstRows(list.groups, limit);
  const shown = all ? list.matched : Math.min(limit, list.matched);

  // A new search, choice or grouping goes back to the first rows.
  const change =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setAll(false);
    };

  return (
    <View style={{ gap: 20 }}>
      <SearchField label="Name or state" value={query} onChange={change(setQuery)} autoComplete="off" />
      {!candidates && <RadioGroup label="Vote" options={choices} value={vote} onChange={change(setVote)} />}
      <Select label="Group by" options={GROUPINGS} value={group} onChange={change(setGroup)} />
      <ResultLine text={countLine(shown, list)} />
      {groups.map((g) => (
        <View key={g.key}>
          {g.heading ? (
            <Text token="bodyStrong" accessibilityRole="header">
              {g.heading}, {g.total}
            </Text>
          ) : null}
          {g.members.map((m, i) => (
            <MemberRow key={m.bioguideId || m.lisId || `${m.name}-${i}`} m={m} />
          ))}
        </View>
      ))}
      {shown < list.matched && <Button variant="primary" style={{ alignSelf: 'flex-start' }} onPress={() => setAll(true)}>{`Show all ${list.matched}`}</Button>}
      {note ? (
        <Text token="small" tone="muted">
          {note}
        </Text>
      ) : null}
    </View>
  );
}

// The count line, announced when it changes (not when it first appears).
function ResultLine({ text }: { text: string }) {
  const said = useRef(text);
  useEffect(() => {
    if (said.current === text) return;
    said.current = text;
    // accessibilityLiveRegion is Android only; VoiceOver is told directly.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
  return (
    <View accessibilityLiveRegion="polite">
      <Text token="small" tone="muted" num>
        {text}
      </Text>
    </View>
  );
}

// One element to a screen reader: "Ted Cruz (R-TX), Yes". A link with a Bioguide ID.
function MemberRow({ m }: { m: VoteMember }) {
  const t = useTheme();
  const label = `${m.name} ${partyState(m)}, ${voteWord(m)}`;
  const style = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, minHeight: MIN_TOUCH, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.border };
  const body = (
    <>
      <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 8 }}>
        <Text token="item" family="serif">
          {m.name}
        </Text>
        <Text token="small" weight={700} tone={PARTY_TONE[partyKey(m.party)]}>
          {partyState(m)}
        </Text>
      </View>
      <Text token="small" weight={700} tone={m.cast ? 'text' : VOTE_TONE[m.vote]} style={{ flexShrink: 1, textAlign: 'right' }}>
        {voteWord(m)}
      </Text>
    </>
  );
  return m.bioguideId ? (
    <RowLink href={memberHref(m.bioguideId)} label={label} testID="member-row" style={style}>
      {body}
    </RowLink>
  ) : (
    <View accessible accessibilityLabel={label} style={style}>
      {body}
    </View>
  );
}
