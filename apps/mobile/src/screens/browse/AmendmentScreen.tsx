import { View } from 'react-native';
import { useAmendment } from '@congress/core/browse/amendment';
import { useCitedRollCall } from '@congress/core/browse/details';
import { day } from '@congress/core/format';
import type { VoteRef } from '@congress/core/votes';
import { DetailLayout, LoadingRows, RecordHero, RecordSection, VoteTotals } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { ExtLinks } from '~/components/common';
import { FrameLink } from '../bill/frames';
import { ScreenScroll, useOpen } from '../kit';
import { VoteBody } from '../votes/RollCallScreens';
import { PanelState } from './kit';
import { GlanceFrame, HeroActions, History, Main, PageEnd } from './pageParts';
import { MemberCards } from './parts';
import { RollCallsPanel } from './RollCalls';

// /amendment/{congress}/{type}/{number}: a record page over `page` of useAmendment (web:
// components/browse/details/bills.tsx).
export function AmendmentScreen({ congress, type, number }: { congress: number; type: string; number: string }) {
  const { q, name, m, page, actions, cosponsors, amendments, amendmentItems, text, refresh, refreshing } = useAmendment({ congress, type, number });
  const t = useTheme();
  const open = useOpen();
  const rule = { borderTopWidth: 1, borderTopColor: t.colors.border, paddingVertical: 12 };
  return (
    <Main q={{ ...q, data: page && m && { page, m } }} title={name} msg="Loading the amendment…" notFound="Amendment not found." refreshing={refreshing} onRefresh={refresh}>
      {({ page, m }) => {
        // the sections that will draw something; with none, the facts follow the band
        const sections = [
          page.would.length,
          page.vote,
          page.otherVotes.length,
          actions.loading,
          actions.error,
          page.history.length,
          m.a.cosponsors?.count,
          m.a.amendmentsToAmendment?.count,
          m.a.textVersions?.count,
        ].some(Boolean);
        return (
          <ScreenScroll
            title={name}
            band={<RecordHero number={page.number} title={page.title} status={page.status} actions={m.site ? <HeroActions site={m.site} /> : undefined} />}
            onRefresh={refresh}
            refreshing={refreshing}
          >
            <VoteBody>
              <DetailLayout aside={<GlanceFrame facts={page.facts} />}>
                {sections ? (
                  <>
                    {page.would.length > 0 && (
                      <RecordSection title="What it would do">
                        {page.would.map((x) => (
                          <Text key={x} token="reading" family="serif">
                            {x}
                          </Text>
                        ))}
                      </RecordSection>
                    )}
                    {page.vote ? (
                      <RecordSection title="The vote">
                        <DecidingVote vref={page.vote} note={page.voteNote} />
                      </RecordSection>
                    ) : null}
                    {/* Every other recorded vote; while the actions load, the only sign one may be coming. */}
                    <RollCallsPanel title={page.vote ? 'Other recorded votes' : 'The vote'} refs={page.otherVotes} loading={actions.loading} />
                    <History title="How it got here" state={actions} history={page.history} congress={congress} onRetry={refresh} />
                    {!!m.a.cosponsors?.count && (
                      <RecordSection title="Cosponsors">
                        <PanelState state={cosponsors} onRetry={refresh}>
                          {() => <MemberCards list={cosponsors.data} />}
                        </PanelState>
                      </RecordSection>
                    )}
                    {!!m.a.amendmentsToAmendment?.count && (
                      <RecordSection title="Amendments to this amendment">
                        <PanelState state={amendments} onRetry={refresh}>
                          {() => (
                            <View>
                              {amendmentItems.map((x) => (
                                <View key={x.key} style={[rule, { gap: 2 }]}>
                                  <FrameLink text={x.label} onPress={() => open(x.href)} row />
                                  {x.text ? <Text>{x.text}</Text> : null}
                                  {x.latest ? (
                                    <Text token="small" tone="muted">
                                      {x.latest}
                                    </Text>
                                  ) : null}
                                </View>
                              ))}
                            </View>
                          )}
                        </PanelState>
                      </RecordSection>
                    )}
                    {!!m.a.textVersions?.count && (
                      <RecordSection title="Text versions">
                        <PanelState state={{ loading: text.isLoading, error: text.error, data: text.data, retry: () => void text.refetch() }}>
                          {() => (
                            <View>
                              {(text.data?.textVersions || []).map((v, i) => (
                                <View key={i} style={[rule, { gap: 8, alignItems: 'flex-start' }]}>
                                  <Text>
                                    <Text weight={700}>{v.type || 'Text'}</Text>
                                    <Text tone="muted" num>{`  ${day(v.date)}`}</Text>
                                  </Text>
                                  <ExtLinks list={v.formats || []} />
                                </View>
                              ))}
                            </View>
                          )}
                        </PanelState>
                      </RecordSection>
                    )}
                  </>
                ) : null}
              </DetailLayout>
              <PageEnd more={page.more} apiPath={m.apiPath} />
            </VoteBody>
          </ScreenScroll>
        );
      }}
    </Main>
  );
}

// The vote that decided it: its totals and the way to its page. Totals that can't be had
// (no key, a failure, before the API's House votes) leave the link alone.
function DecidingVote({ vref, note }: { vref: VoteRef; note?: string }) {
  const { skip, isLoading, tally, href } = useCitedRollCall(vref);
  const open = useOpen();
  return (
    <View style={{ gap: 8, alignItems: 'stretch' }}>
      {!skip && isLoading && <LoadingRows rows={1} label="Loading the roll call…" />}
      {tally && (tally.all.Yes > 0 || tally.all.No > 0) && (
        <>
          <VoteTotals yes={tally.all.Yes} no={tally.all.No} />
          {note ? (
            <Text token="small" tone="muted">
              {note}
            </Text>
          ) : null}
        </>
      )}
      <View style={{ alignItems: 'flex-start' }}>
        <FrameLink text={`${vref.chamber} vote ${vref.roll}`} onPress={() => open(href)} row />
      </View>
    </View>
  );
}
