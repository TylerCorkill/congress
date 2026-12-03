import { useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { PARTY_NAME, partyKey, STATES, type PartyKey } from '@congress/core/format';
import { memberHref } from '@congress/core/routes';
import { crossedSet, partyTotalsOf, tallyByParty, voteOutcome, VOTE_LABEL, type PartyTotals, type RollCall, type VoteCast, type VoteMember } from '@congress/core/votes';
import { Empty, LinkButton, Party, Pill, SearchField, SegmentedControl, Select, VoteTag, type PillTone } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { CapsHead, Panel, PanelHead, RowLink, TextLink } from '../kit';

// Pieces shared by the roll-call screens (/vote/senate/..., /house-vote/...), the bill's
// Votes tab and the Votes list (apps/web/components/views/votes/parts.tsx and the
// VoteBreakdown of apps/web/components/votes.tsx).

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

// ---------- how members voted ----------

type Show = 'all' | 'Yes' | 'No' | 'crossed';
type GroupBy = 'state' | 'party' | 'vote';

// The member list with a Yea / Nay / Crossed party filter and grouping (Senate roll calls).
export function MemberVotes({ data, title, note }: { data: RollCall; title: string; note?: ReactNode }) {
  const t = useTheme();
  const [show, setShow] = useState<Show>('all');
  const [group, setGroup] = useState<GroupBy>('state');
  const crossed = useMemo(() => crossedSet(data.members), [data.members]);
  const list = data.members.filter((m) => (show === 'all' ? true : show === 'crossed' ? crossed.has(m) : m.vote === show));
  const keyOf = (m: VoteMember) => (group === 'state' ? STATES[m.state] || m.state : group === 'party' ? PARTY_NAME[partyKey(m.party)] : VOTE_LABEL[m.vote]);
  const sorted = [...list].sort((a, b) =>
    group === 'vote' ? VOTE_ORDER[a.vote] - VOTE_ORDER[b.vote] || a.state.localeCompare(b.state) : keyOf(a).localeCompare(keyOf(b)) || a.state.localeCompare(b.state) || a.name.localeCompare(b.name),
  );
  const groups = new Map<string, VoteMember[]>();
  for (const m of sorted) groups.set(keyOf(m), [...(groups.get(keyOf(m)) || []), m]);
  const count = (s: Show) => (s === 'all' ? data.members.length : s === 'crossed' ? crossed.size : data.members.filter((m) => m.vote === s).length);
  const lines = (ms: VoteMember[]) => (
    <View style={t.wide ? { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24 } : undefined}>
      {ms.map((m, i) => (
        <View key={m.bioguideId || m.lisId || `${m.name}-${i}`} style={t.wide ? { width: '47%' } : undefined}>
          <MemberLine m={m} />
        </View>
      ))}
    </View>
  );

  return (
    <Panel padded={false}>
      <View style={{ gap: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.border, paddingHorizontal: 20, paddingVertical: 14 }}>
        <PanelHead title={title} />
        <ShowControl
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
      </View>
      {list.length ? (
        <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 16, gap: 12 }}>
          {group === 'state'
            ? lines(sorted)
            : [...groups].map(([g, ms]) => (
                <View key={g} accessibilityLabel={g}>
                  <Text token="label" tone="muted" caps accessibilityRole="header" style={{ marginTop: 8, marginBottom: 2 }}>
                    {g} <Text token="label" tone="muted" num>{`· ${ms.length}`}</Text>
                  </Text>
                  {lines(ms)}
                </View>
              ))}
        </View>
      ) : (
        <Text token="control" tone="muted" style={{ paddingHorizontal: 20, paddingVertical: 24 }}>
          No members match.
        </Text>
      )}
      {note ? (
        <Text token="small" tone="muted" style={{ paddingHorizontal: 20, paddingBottom: 16 }}>
          {note}
        </Text>
      ) : null}
    </Panel>
  );
}

function MemberLine({ m }: { m: VoteMember }) {
  const t = useTheme();
  const label = VOTE_LABEL[m.vote];
  const body = (
    <>
      <Text token="small" weight={600} tone="muted" style={{ width: 34 }}>
        {m.state}
      </Text>
      <Text token="control" tone={m.bioguideId ? 'accent' : 'text'} style={{ flexShrink: 1 }}>
        {m.name}
      </Text>
      <Party style={{ alignSelf: 'center' }} party={m.party}>{partyKey(m.party)}</Party>
      <View style={{ marginLeft: 'auto' }}>
        <VoteTag vote={m.vote}>{label}</VoteTag>
      </View>
    </>
  );
  const style = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, minHeight: 44, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.surface2 };
  const a11y = `${m.name}, ${partyKey(m.party)}-${m.state}: ${label}`;
  return m.bioguideId ? (
    <RowLink href={memberHref(m.bioguideId)} label={a11y} testID="member-row" style={style}>
      {body}
    </RowLink>
  ) : (
    <View accessible accessibilityLabel={a11y} style={style}>
      {body}
    </View>
  );
}

// ---------- House roll calls: party tally, a Yes/No/Present/Not Voting filter and the members ----------

const CATS: VoteCast[] = ['Yes', 'No', 'Present', 'Not Voting'];
const PARTY_ROWS: [PartyKey, string][] = [
  ['D', 'Democrats'],
  ['R', 'Republicans'],
  ['I', 'Independents'],
];

// summary={false} drops the result line and party table (the roll-call screens show their own).
export function VoteBreakdown({ data, summary = true }: { data: RollCall; summary?: boolean }) {
  const t = useTheme();
  const [filter, setFilter] = useState<VoteCast>('Yes');
  const [q, setQ] = useState('');
  const tally = useMemo(() => tallyByParty(data), [data]);
  const rows = PARTY_ROWS.filter(([p]) => CATS.some((c) => tally[p][c]));
  const needle = q.toLowerCase();
  const list = data.members
    .filter((m) => m.vote === filter && (!needle || `${m.name} ${m.state} ${STATES[m.state] || ''}`.toLowerCase().includes(needle)))
    .sort((a, b) => a.state.localeCompare(b.state) || a.name.localeCompare(b.name));
  return (
    <View style={{ gap: 12 }}>
      {summary && (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <ResultPill result={data.result} strong />
            <Text token="small" tone="muted" style={{ flexShrink: 1 }}>
              {data.question}
            </Text>
            {data.source ? (
              <TextLink href={data.source} token="small" external>
                Source
              </TextLink>
            ) : null}
          </View>
          <View style={{ borderWidth: StyleSheet.hairlineWidth, borderColor: t.colors.border, borderRadius: t.radii.control, overflow: 'hidden' }}>
            <CapsHead>Party · Yes · No · Present · Not voting</CapsHead>
            {[...rows, ['all', 'Total'] as const].map(([p, name]) => (
              <View key={p} accessible accessibilityLabel={`${name}: ${tally[p].Yes} yes, ${tally[p].No} no, ${tally[p].Present} present, ${tally[p]['Not Voting']} not voting`} style={{ flexDirection: 'row', paddingHorizontal: 20, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border }}>
                <Text token="control" style={{ flex: 1 }}>
                  {name}
                </Text>
                {CATS.map((c) => (
                  <Text key={c} token="control" num tone={c === 'Yes' ? 'yes' : c === 'No' ? 'no' : 'text'} style={{ width: 48, textAlign: 'right' }}>
                    {tally[p][c]}
                  </Text>
                ))}
              </View>
            ))}
          </View>
        </>
      )}
      <ShowControl aria-label="Show members who voted" options={CATS.map((c) => [c, `${c} (${tally.all[c]})`] as [typeof c, string])} value={filter} onChange={setFilter} />
      <SearchField aria-label="Find a member or state" placeholder="Find a member or state…" value={q} onChange={setQ} />
      {list.length ? (
        <View style={t.wide ? { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24 } : undefined}>
          {list.map((m, i) => {
            const a11y = `${m.name}, ${partyKey(m.party)}, ${STATES[m.state] || m.state}: ${m.vote}`;
            const style = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.surface2 };
            const body = (
              <>
                <Party style={{ alignSelf: 'center' }} party={m.party} />
                <View style={{ flex: 1 }}>
                  <Text weight={500}>{m.name}</Text>
                  <Text token="small" tone="muted">
                    {STATES[m.state] || m.state}
                  </Text>
                </View>
                <VoteTag vote={m.vote} />
              </>
            );
            return (
              <View key={m.bioguideId || `${m.lisId || m.name}-${i}`} style={t.wide ? { width: '47%' } : undefined}>
                {m.bioguideId ? (
                  <RowLink href={memberHref(m.bioguideId)} label={a11y} testID="member-row" style={style}>
                    {body}
                  </RowLink>
                ) : (
                  <View accessible accessibilityLabel={a11y} style={style}>
                    {body}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      ) : (
        <Empty>No members.</Empty>
      )}
    </View>
  );
}

// A filter with counts: segments on tablets, where the labels fit; a menu on phones.
function ShowControl<K extends string>({ options, value, onChange, 'aria-label': label }: { options: [K, string][]; value: K; onChange: (k: K) => void; 'aria-label': string }) {
  const t = useTheme();
  if (t.wide) return <SegmentedControl aria-label={label} options={options} value={value} onChange={onChange} />;
  return <Select aria-label={label} options={options.map(([id, l]) => ({ id, label: l }))} value={value} onChange={(k) => onChange(k as K)} />;
}
