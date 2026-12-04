import { createRef, useCallback, useEffect, useMemo, useState, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { voteChartRow } from '@congress/core/charts/bill';
import { clip, day, PARTY_NAME, type PartyKey } from '@congress/core/format';
import { voteHref } from '@congress/core/routes';
import { useDemoKey } from '@congress/core/store';
import { useRollCall } from '@congress/core/views/rollCall';
import { tallyByParty, type RollCall, type VoteRef } from '@congress/core/votes';
import { Empty, Loading } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { VoteChart } from '~/charts';
import { ErrorBox } from '~/components/common';
import { KeyRequired, PanelHead, TextLink, useScrollTo } from '../kit';
import { ResultPill } from '../votes/parts';

// The Votes tab: Yes share by party across the bill's roll calls, then one row per roll
// call with its totals and party split, linking to the roll-call screen
// (apps/web/components/views/bill/votes.tsx). A chart bar scrolls to its row.

const PARTIES: PartyKey[] = ['D', 'R', 'I'];
const PARTY_BG = { D: 'dem', R: 'rep', I: 'ind' } as const;
const voteName = (v: VoteRef) => (v.chamber === 'House' ? `House · Roll no. ${v.roll}` : `Senate · Record vote ${v.roll}`);

export function VotesTab({ votes }: { votes: VoteRef[] }) {
  const t = useTheme();
  const scrollTo = useScrollTo();
  const [loaded, setLoaded] = useState<Map<number, RollCall>>(new Map());
  const onLoaded = useCallback((i: number, d: RollCall) => setLoaded((m) => (m.get(i) === d ? m : new Map(m).set(i, d))), []);
  const handlers = useMemo(() => votes.map((_, i) => (d: RollCall) => onLoaded(i, d)), [votes, onLoaded]);
  // One ref per roll-call row, for the chart's "scroll to it".
  const refs = useMemo(() => votes.map(() => createRef<ComponentRef<typeof View>>()), [votes]);
  const demoKey = useDemoKey();
  const rows = useMemo(
    () =>
      [...loaded.entries()].map(([i, data]) => ({ i, v: votes[i], data })).sort((a, b) => String(a.v.date).localeCompare(String(b.v.date)) || a.v.roll - b.v.roll),
    [loaded, votes],
  );
  const chartRows = useMemo(() => rows.map(({ v, data }) => voteChartRow(v, data)), [rows]);

  const pad = { paddingHorizontal: 20, paddingVertical: 20, gap: 20 };
  if (!votes.length)
    return (
      <View style={pad}>
        <Empty>
          {'No recorded roll-call votes on this bill yet.\n'}
          <Text token="small" tone="muted">
            Many measures pass by voice vote or unanimous consent, which don’t record individual votes.
          </Text>
        </Empty>
      </View>
    );

  const head = <PanelHead level={3} title="Roll-call votes" blurb="Every recorded vote on this bill, oldest first" />;

  // On the DEMO_KEY each roll call would be its own request: list them as links only.
  if (demoKey)
    return (
      <View style={pad}>
        {head}
        {votes.length > 1 && <KeyRequired what="The Yes share by party chart" />}
        {votes.map((v) => (
          <View key={`${v.chamber}-${v.session}-${v.roll}`} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 16 }}>
              <TextLink href={voteHref(v.chamber, v.congress, v.session, v.roll)} weight={600} token="control" testID="vote-link">
                {voteName(v)}
              </TextLink>
              <Text token="control" tone="muted" num>
                {day(v.date)}
              </Text>
            </View>
            {v.label ? (
              <Text token="small" tone="muted">
                {clip(v.label, 220)}
              </Text>
            ) : null}
          </View>
        ))}
      </View>
    );

  const chartable = votes.length > 1;
  return (
    <View style={pad}>
      {head}
      {chartable && (loaded.size < votes.length || rows.length >= 2) && (
        <View style={{ gap: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.border, paddingBottom: 16 }}>
          <Text token="control" weight={600} accessibilityRole="header">
            Yes share by party
          </Text>
          <Text token="small" tone="muted">
            Of members voting Yes or No, in date order
          </Text>
          {rows.length >= 2 ? <VoteChart votes={chartRows} onSelect={(k) => scrollTo(refs[rows[k].i])} /> : <Loading msg="Loading roll calls…" />}
        </View>
      )}
      {votes.map((v, i) => (
        <View key={`${v.chamber}-${v.session}-${v.roll}`} ref={refs[i]} collapsable={false}>
          <VoteRow vref={v} onLoaded={handlers[i]} />
        </View>
      ))}
    </View>
  );
}

function VoteRow({ vref: v, onLoaded }: { vref: VoteRef; onLoaded: (d: RollCall) => void }) {
  const t = useTheme();
  const { data, error, isLoading } = useRollCall(v);
  useEffect(() => {
    if (data) onLoaded(data);
  }, [data, onLoaded]);
  const href = voteHref(v.chamber, v.congress, v.session, v.roll);
  const tally = data ? tallyByParty(data) : null;
  const head = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 16, rowGap: 4 }}>
      <TextLink href={href} weight={600} token="control" testID="vote-link">
        {voteName(v)}
      </TextLink>
      <Text token="control" tone="muted" num>
        {day(v.date)}
      </Text>
      {tally && (
        <Text token="control" num style={{ marginLeft: 'auto' }}>
          <Text token="control" weight={700} tone="yes">
            {tally.all.Yes} Yes
          </Text>
          {' · '}
          <Text token="control" weight={700} tone="no">
            {tally.all.No} No
          </Text>
        </Text>
      )}
    </View>
  );

  if (isLoading)
    return (
      <View style={{ gap: 8 }}>
        {head}
        <Loading msg="Loading how members voted…" />
      </View>
    );
  if (error || !data || !tally)
    return (
      <View style={{ gap: 8 }}>
        {head}
        {v.label ? (
          <Text token="small" tone="muted">
            {clip(v.label, 220)}
          </Text>
        ) : null}
        <ErrorBox error={v.chamber === 'House' && v.congress < 115 ? 'The congress.gov API has House roll calls from the 115th Congress (2017) on.' : error || 'Roll call not available.'} />
        {v.url ? (
          <TextLink href={v.url} token="small" external>
            Open the official roll call
          </TextLink>
        ) : null}
      </View>
    );

  const total = tally.all.Yes + tally.all.No;
  /* v8 ignore next -- w() is only called for parties that voted Yes or No, so total is never 0 */
  const w = (n: number) => `${total ? (n / total) * 100 : 0}%` as const;
  const parties = PARTIES.filter((p) => tally[p].Yes + tally[p].No);
  return (
    <View style={{ gap: 8 }}>
      {head}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <ResultPill result={data.result} strong />
        <Text token="small" tone="muted" style={{ flexShrink: 1 }}>
          {clip(data.question || v.label, 220)}
        </Text>
      </View>
      <View accessible accessibilityRole="image" accessibilityLabel={`${v.chamber}: ${tally.all.Yes} Yes, ${tally.all.No} No`} style={{ flexDirection: 'row', height: 14, overflow: 'hidden', borderRadius: t.radii.tag, backgroundColor: t.colors.surface2 }}>
        {parties.map((p) => (
          <View key={`y${p}`} style={{ width: w(tally[p].Yes), backgroundColor: t.colors[PARTY_BG[p]] }} />
        ))}
        {parties.map((p) => (
          <View key={`n${p}`} style={{ width: w(tally[p].No), backgroundColor: t.colors[PARTY_BG[p]], opacity: 0.35 }} />
        ))}
      </View>
      <Text token="small" tone="muted">
        {parties.map((p) => `${PARTY_NAME[p]} ${tally[p].Yes} Yes, ${tally[p].No} No`).join(' · ')}
        {' · '}
        <TextLink href={href} token="small">
          How each member voted
        </TextLink>
      </Text>
    </View>
  );
}
