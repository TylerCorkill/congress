import type { ComponentType } from 'react';
import { Pressable, View } from 'react-native';
import type { CalMeeting } from '@congress/core/charts/browse';
import { meetingLine, useHouseVotesViz, useMeetingsViz, useNominationMargins, useNominationPipeline, useRecordViz, type VizProps } from '@congress/core/browse/viz';
import { meetingStatusTag } from '@congress/core/browse/rows';
import { useNavigator } from '@congress/core/nav';
import { Button, Loading, SegmentedControl, Select } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { CalendarHeatmap, MarginsChart, PartyMap, RecordChart } from '~/charts';
import { ErrorBox } from '~/components/common';
import { ChartCard, KeyRequired, LinkText, NeedsKey, Panel, PanelHead, Tags } from './kit';

// The charts above a Browse collection's list (the web's components/browse/viz), keyed
// by collection in COLLECTION_VIZ. Data: @congress/core/browse/viz; drawing: ~/charts.

type Viz = ComponentType<VizProps<unknown, unknown>>;
const viz = <T, D>(c: ComponentType<VizProps<T, D>>) => c as unknown as Viz;

// ---------- House roll calls ----------

function HouseVotesViz({ congress, sub, total, details }: VizProps<unknown, never>) {
  const nav = useNavigator();
  const v = useHouseVotesViz({ congress, sub, total, details });
  return (
    <Panel>
      <PanelHead title={v.title} blurb={v.blurb} />
      {v.status ? (
        <Text token="small" tone="muted" num>
          {v.status}
        </Text>
      ) : null}
      {v.canMapAll && (
        <Button variant="primary" isDisabled={v.mapping} onPress={() => void v.mapAll()} style={{ alignSelf: 'flex-start' }}>
          {v.mapLabel}
        </Button>
      )}
      {v.demoKey ? <KeyRequired /> : <PartyMap points={v.points} label={v.label} onSelect={(i) => nav.push(v.points[i].href)} />}
    </Panel>
  );
}

// ---------- nominations ----------

function NominationsViz({ congress, total, showItems, clearSignal }: VizProps<unknown, unknown>) {
  return (
    <>
      <NeedsKey what="This chart">
        <NominationPipeline congress={congress} total={total} showItems={showItems} clearSignal={clearSignal} />
      </NeedsKey>
      <NominationMargins congress={congress} />
    </>
  );
}

function NominationPipeline({ congress, total, showItems, clearSignal }: Pick<VizProps<unknown, unknown>, 'congress' | 'total' | 'showItems' | 'clearSignal'>) {
  const t = useTheme();
  const v = useNominationPipeline({ congress, total, showItems, clearSignal });
  const { q, stages, picked } = v;
  return (
    <ChartCard
      title={v.title}
      blurb={v.blurb}
      legend={
        <Text token="small" tone="muted" num>
          {v.legend}
        </Text>
      }
      hideable
    >
      {q.loading ? (
        <Loading msg={v.loadingMsg} />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : (
        <>
          {v.splits.length > 3 ? (
            <Select label="Group nominations by" options={v.splits.map(([id, label]) => ({ id, label }))} value={v.split} onChange={v.setSplit} />
          ) : (
            <SegmentedControl aria-label="Group nominations by" options={v.splits} value={v.split} onChange={v.setSplit} />
          )}
          <View accessibilityLabel="Nominations by stage" style={{ flexDirection: 'row', height: 36, gap: 2, borderRadius: t.radii.control, overflow: 'hidden' }}>
            {stages
              .filter((r) => r.n)
              .map((r) => (
                <Pressable
                  key={r.key}
                  accessibilityRole="button"
                  accessibilityLabel={`${r.label}: ${r.n.toLocaleString()}`}
                  accessibilityState={{ selected: picked === r.key }}
                  onPress={() => v.pick(r.key)}
                  style={{ width: `${r.share * 100}%`, minWidth: 4, backgroundColor: t.color(r.color), opacity: picked && picked !== r.key ? 0.35 : 1 }}
                />
              ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 4 }}>
            {stages.map((r) => (
              <Pressable
                key={r.key}
                accessibilityRole="button"
                accessibilityState={{ selected: picked === r.key, disabled: !r.n }}
                disabled={!r.n}
                onPress={() => v.pick(r.key)}
                style={({ pressed }) => ({
                  minHeight: 44,
                  justifyContent: 'center',
                  paddingHorizontal: 6,
                  paddingVertical: 4,
                  borderRadius: t.radii.control,
                  backgroundColor: picked === r.key ? t.colors.accentSoft : pressed ? t.colors.surface2 : 'transparent',
                })}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: t.color(r.color) }} />
                  <Text token="small" weight={picked === r.key ? 600 : 400}>
                    {r.label}
                  </Text>
                  <Text token="small" tone="muted" num>
                    {r.n.toLocaleString()}
                  </Text>
                </View>
                {r.note ? (
                  <Text token="small" tone="muted" style={{ paddingLeft: 16 }}>
                    {r.note}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        </>
      )}
    </ChartCard>
  );
}

function NominationMargins({ congress }: { congress: number }) {
  const nav = useNavigator();
  const v = useNominationMargins({ congress });
  const { votes, median: m } = v;
  return (
    <ChartCard
      title={v.title}
      blurb={v.blurb}
      legend={
        !v.loading && votes.length > 0 ? (
          <Text token="small" tone="muted" num>
            {`${votes.length.toLocaleString()} votes`}
          </Text>
        ) : null
      }
      hideable={votes.length > 0}
    >
      {v.loading ? (
        <Loading msg="Loading Senate votes…" />
      ) : !votes.length ? (
        v.error ? (
          <ErrorBox error={v.error} />
        ) : (
          <Text token="control" tone="muted" style={{ textAlign: 'center', paddingVertical: 24 }}>
            {v.empty}
          </Text>
        )
      ) : (
        <>
          {v.confirmations > 0 && m != null && (
            <Text token="control">
              {`${v.confirmations.toLocaleString()} confirmation votes · median margin `}
              <Text token="control" weight={700} num>
                {`${m > 0 ? '+' : ''}${m}`}
              </Text>
              {' · '}
              <Text token="control" weight={700} num>
                {v.close.toLocaleString()}
              </Text>
              {' decided by 10 votes or fewer'}
            </Text>
          )}
          <MarginsChart votes={votes} start={v.start} end={v.end} onSelect={(i) => nav.push(votes[i].href)} />
        </>
      )}
    </ChartCard>
  );
}

// ---------- committee meetings ----------

function MeetingLine({ m, first }: { m: CalMeeting; first: boolean }) {
  const t = useTheme();
  const l = meetingLine(m);
  return (
    <View style={{ borderTopWidth: first ? 0 : 1, borderColor: t.colors.border, paddingVertical: 8, gap: 2 }}>
      <Text token="small" tone="muted" num>
        {l.when}
      </Text>
      <LinkText href={l.href} sub={l.sub}>
        {l.title}
      </LinkText>
      {l.status ? (
        <View style={{ flexDirection: 'row' }}>
          <Tags tags={[meetingStatusTag(l.status)]} />
        </View>
      ) : null}
    </View>
  );
}

function MeetingsViz({ congress, sub, details }: VizProps<unknown, never>) {
  const v = useMeetingsViz({ congress, sub, details });
  return (
    <ChartCard hideable title={v.title} blurb={v.blurb}>
      {v.demoKey ? (
        <KeyRequired />
      ) : (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
            <Text token="small" tone="muted" num>
              {v.count}
            </Text>
            {v.canFill && (
              <Button variant="primary" isDisabled={v.filling} onPress={() => void v.fillIn()} accessibilityHint={v.fillHint} style={{ marginLeft: 'auto' }}>
                {v.fillLabel}
              </Button>
            )}
          </View>
          {v.upcoming.length > 0 && (
            <View>
              <Text token="label" tone="muted" caps accessibilityRole="header">
                Coming up
              </Text>
              {v.upcoming.map((m, i) => (
                <MeetingLine key={m.href} m={m} first={i === 0} />
              ))}
            </View>
          )}
          {v.strips.length ? <CalendarHeatmap strips={v.strips} start={v.start} weeks={v.weeks} today={v.today} onPick={v.setPicked} /> : <Loading msg="Waiting for meeting details…" />}
          {v.picked && (
            <View>
              <Text token="heading" accessibilityRole="header">
                {v.pickedTitle}
              </Text>
              {v.pickedList.map((m, i) => (
                <MeetingLine key={m.href} m={m} first={i === 0} />
              ))}
            </View>
          )}
        </>
      )}
    </ChartCard>
  );
}

// ---------- Congressional Record ----------

function RecordViz({ details }: VizProps<unknown, never>) {
  const nav = useNavigator();
  const v = useRecordViz({ details });
  return (
    <ChartCard hideable title={v.title} blurb={v.blurb}>
      <NeedsKey>{v.list.length ? <RecordChart issues={v.bars} onSelect={(i) => nav.push(v.list[i].href)} /> : <Loading msg="Loading issues…" />}</NeedsKey>
    </ChartCard>
  );
}

/** Charts above a collection's list, by collection key. */
export const COLLECTION_VIZ: Record<string, Viz> = {
  'house-votes': viz(HouseVotesViz),
  nominations: viz(NominationsViz),
  meetings: viz(MeetingsViz),
  'daily-record': viz(RecordViz),
};
