import { View } from 'react-native';
import { join } from '@congress/core/format';
import { useHouseVote } from '@congress/core/views/houseVote';
import { useSenateVote } from '@congress/core/views/senateVote';
import { totalsTiles } from '@congress/core/votes';
import { Loading, RecordSection } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { ErrorBox } from '~/components/common';
import { Breadcrumbs, DetailHeader, LegendItems, OpenOn, Panel, PanelHead, ScreenScroll, SourceCard, StatTiles, TextLink } from '../kit';
import { MemberVoteList, PartyTable, ResultPill, RollNav, SeatGrid } from './parts';

// The roll-call screens: a Senate vote (/vote/senate/{c}/{s}/{roll}, useSenateVote; the
// web's SenateVoteView) and a House vote (/house-vote/{c}/{s}/{roll}, useHouseVote; the
// web's HouseVoteView). Pull to refresh refetches past the proxy's cache.

export function SenateVoteScreen(props: { congress: number; session: number; roll: number }) {
  const t = useTheme();
  const v = useSenateVote(props);
  const { roll, data, measure, date, demoKey } = v;
  return (
    <ScreenScroll title={`Senate vote ${roll}`} onRefresh={() => void v.q.refetch()} refreshing={v.q.isFetching && !!v.q.data} testID="senate-vote-screen">
      <Breadcrumbs items={v.crumbs} />
      {v.status === 'loading' ? (
        <Loading msg={`Loading Senate roll call ${roll}…`} />
      ) : !data ? (
        <ErrorBox error={v.error} />
      ) : (
        <>
          <DetailHeader
            size="md"
            eyebrow={`Senate record vote ${roll}${date ? ` · ${date}` : ''}`}
            status={data.result ? <ResultPill result={data.result} strong /> : undefined}
            title={data.question || `Roll call ${roll}`}
            sub={
              <Text tone="muted">
                {measure ? (
                  measure.href ? (
                    <TextLink href={measure.href} testID="measure-link">
                      {measure.label}
                    </TextLink>
                  ) : (
                    measure.label
                  )
                ) : data.document ? (
                  join(data.document, data.documentTitle)
                ) : (
                  data.description
                )}
                {data.majority ? ` · Majority required: ${data.majority}` : ''}
              </Text>
            }
            actions={
              <>
                <RollNav roll={roll} last={v.last} href={v.rollHref} />
                <OpenOn url={data.source} label="Open on senate.gov" />
              </>
            }
          />
          <StatTiles tiles={totalsTiles(v.parties)} />
          <View style={{ flexDirection: t.wide ? 'row' : 'column', gap: 24, alignItems: 'flex-start' }}>
            <View style={{ flex: t.wide ? 1 : undefined, alignSelf: 'stretch' }}>
              <Panel>
                <PanelHead title="The chamber" />
                <SeatGrid members={data.members} />
                <LegendItems
                  items={[
                    { label: 'Yea', color: 'var(--mark)' },
                    { label: 'Nay', color: 'var(--mark)', shape: 'ring' },
                    { label: 'Not voting', color: 'var(--border)' },
                  ]}
                />
                <Text token="small" tone="muted">
                  Dot color is the senator’s party: Democrat, Republican or Independent.
                </Text>
              </Panel>
            </View>
            <View style={{ flex: t.wide ? 1 : undefined, alignSelf: 'stretch' }}>
              <PartyTable rows={v.parties} />
            </View>
          </View>
          <RecordSection title="How each member voted">
            <MemberVoteList members={data.members} note={demoKey ? 'Senators link to their member pages with an API key (matching them needs the member list).' : undefined} />
          </RecordSection>
          <SourceCard apiPath={v.apiPath} senate />
        </>
      )}
    </ScreenScroll>
  );
}

export function HouseVoteScreen(props: { congress: number; session: 1 | 2; roll: number }) {
  const h = useHouseVote(props);
  const { roll, vote: v, members, measure, amendment, parties } = h;
  return (
    <ScreenScroll title={`House roll ${roll}`} onRefresh={() => void h.q.refetch()} refreshing={h.q.isFetching && !!h.q.data} testID="house-vote-screen">
      <Breadcrumbs items={h.crumbs} />
      {h.status === 'loading' ? (
        <Loading msg={`Loading roll call ${roll}…`} />
      ) : !v ? (
        <ErrorBox error={h.error} />
      ) : (
        <>
          <DetailHeader
            size="md"
            eyebrow={h.eyebrow}
            status={v.result ? <ResultPill result={v.result} strong /> : undefined}
            title={v.voteQuestion || 'Roll-call vote'}
            sub={
              <>
                {measure ? (
                  measure.href ? (
                    <TextLink href={measure.href} testID="measure-link">
                      {measure.label}
                    </TextLink>
                  ) : (
                    <Text tone="muted">{measure.label}</Text>
                  )
                ) : null}
                {amendment?.href ? (
                  <>
                    <TextLink href={amendment.href} weight={400}>
                      {amendment.label}
                    </TextLink>
                    {amendment.author ? <Text tone="muted">({amendment.author})</Text> : null}
                  </>
                ) : null}
                {v.voteType ? (
<Text tone="muted">{v.voteType}</Text>
                ) : null}
                {v.startDate ? (
<Text tone="muted">{h.when}</Text>
                ) : null}
              </>
            }
            actions={
              <>
                <RollNav roll={roll} last={h.last} href={h.rollHref} />
                <OpenOn url={v.sourceDataURL} label="Clerk XML" />
              </>
            }
          />
          {parties.length > 0 && (
            <>
              <StatTiles tiles={totalsTiles(parties)} />
              <PartyTable rows={parties} />
            </>
          )}
          <RecordSection title="How each member voted">
            {members.isLoading ? <Loading msg="Loading how members voted…" /> : members.data ? <MemberVoteList members={members.data.members} /> : <ErrorBox error={members.error || 'Member votes unavailable.'} />}
          </RecordSection>
          <SourceCard apiPath={h.apiPath} />
        </>
      )}
    </ScreenScroll>
  );
}
