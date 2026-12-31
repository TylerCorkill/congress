import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { meetingCalendarTable } from '@congress/core/charts/browse';
import { NOMINATION_PIPELINE, useHouseVotesViz, useMeetingsViz, useNominationMargins, useNominationPipeline, useRecordViz, type VizProps } from '@congress/core/browse/viz';
import { useNavigator } from '@congress/core/nav';
import { useDemoKey } from '@congress/core/store';
import { toError } from '@congress/core/fetching';
import { BarList, Button, ErrorBox as ErrorMessage, Loading, MeetingCalendar, RecordSection, SegmentedControl, Select, type ListRecord } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { MarginsChart, PartyMap, RecordChart, TableToggle } from '~/charts';
import { KeyRequired, NeedsKey } from '../kit';
import { Panel, PanelHead } from './kit';
import { MeetingRow } from './layouts';

// The charts above a Browse collection's list (the web's components/browse/viz), keyed
// by collection in COLLECTION_VIZ. Data: @congress/core/browse/viz; drawing: ~/charts.

type Viz = ComponentType<VizProps<unknown, unknown>>;
const viz = <T, D>(c: ComponentType<VizProps<T, D>>) => c as unknown as Viz;

// A quiet button's padding and border: pulled left by it, its words start where the heading does.
const QUIET_INSET = 9;

// A collection chart on the page background: heading and note, then one row with the status
// text and "Hide chart", then the chart.
function ChartSection({ title, blurb, status, hideable = false, children }: { title: string; blurb: string; status?: string | false; hideable?: boolean; children: ReactNode }) {
  const [hidden, setHidden] = useState(false);
  return (
    <RecordSection title={title} note={blurb}>
      {status || hideable ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: 4 }}>
          {!hidden && status ? (
            <Text token="small" tone="muted" num>
              {status}
            </Text>
          ) : null}
          {hideable && (
            <Button variant="quiet" onPress={() => setHidden((h) => !h)} style={{ marginLeft: -QUIET_INSET }}>
              {hidden ? 'Show chart' : 'Hide chart'}
            </Button>
          )}
        </View>
      ) : null}
      {hidden ? null : <View style={{ gap: 12 }}>{children}</View>}
    </RecordSection>
  );
}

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
  const demoKey = useDemoKey();
  return (
    <>
      {/* The stages read every nomination, which the demo key can't: they don't load at all. */}
      {demoKey ? (
        <ChartSection {...NOMINATION_PIPELINE}>
          <KeyRequired />
        </ChartSection>
      ) : (
        <NominationPipeline congress={congress} total={total} showItems={showItems} clearSignal={clearSignal} />
      )}
      <NominationMargins congress={congress} />
    </>
  );
}

function NominationPipeline({ congress, total, showItems, clearSignal }: Pick<VizProps<unknown, unknown>, 'congress' | 'total' | 'showItems' | 'clearSignal'>) {
  const v = useNominationPipeline({ congress, total, showItems, clearSignal });
  const { q, picked } = v;
  return (
    <ChartSection title={v.title} blurb={v.blurb} status={!q.error && !v.empty && v.legend} hideable={!v.empty}>
      {q.loading ? (
        <Loading msg={v.loadingMsg} />
      ) : q.error ? (
        <ErrorMessage action={<Button onPress={v.retry}>Try again</Button>}>{toError(q.error).message}</ErrorMessage>
      ) : v.empty ? (
        <Text tone="muted">{v.empty}</Text>
      ) : (
        <>
          {v.splits.length > 3 ? (
            <Select label="Group nominations by" options={v.splits.map(([id, label]) => ({ id, label }))} value={v.split} onChange={v.setSplit} />
          ) : (
            <SegmentedControl aria-label="Group nominations by" options={v.splits} value={v.split} onChange={v.setSplit} />
          )}
          {/* Choosing a stage lists its nominations below; choosing it again puts the page back. */}
          <BarList label="Nominations by stage" style={{ maxWidth: 720 }} items={v.bars} selected={picked} onSelect={(id) => v.pick(id ?? picked!)} />
          <TableToggle table={v.table} />
        </>
      )}
    </ChartSection>
  );
}

function NominationMargins({ congress }: { congress: number }) {
  const nav = useNavigator();
  const v = useNominationMargins({ congress });
  const { votes } = v;
  const again = (
    <Button onPress={v.retry} isDisabled={v.retrying}>
      Try again
    </Button>
  );
  return (
    <ChartSection title={v.title} blurb={v.blurb} status={!v.loading && votes.length > 0 && v.count} hideable={votes.length > 0}>
      {v.loading ? (
        <Loading msg="Loading Senate votes…" />
      ) : v.error ? (
        <ErrorMessage action={again}>{toError(v.error).message}</ErrorMessage>
      ) : (
        <>
          {v.missing ? <ErrorMessage action={again}>{v.missing}</ErrorMessage> : null}
          {votes.length ? (
            <>
              {v.summary ? <Text token="control">{v.summary}</Text> : null}
              <MarginsChart votes={votes} start={v.start} end={v.end} onSelect={(i) => nav.push(votes[i].href)} />
            </>
          ) : v.missing ? null : (
            <Text token="control" tone="muted" style={{ textAlign: 'center', paddingVertical: 24 }}>
              {v.empty}
            </Text>
          )}
        </>
      )}
    </ChartSection>
  );
}

// ---------- committee meetings ----------

// Read out when it changes (nothing for '').
function useAnnounce(text: string) {
  useEffect(() => {
    if (text) AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
}

function Meetings({ heading, records, empty }: { heading: string; records: ListRecord[]; empty?: string }) {
  return (
    <View style={{ gap: 8 }}>
      <Text token="panel" family="serif" accessibilityRole="header">
        {heading}
      </Text>
      {records.length ? (
        <View role="list">
          {records.map((r) => (
            <MeetingRow key={r.key} record={r} />
          ))}
        </View>
      ) : (
        <Text tone="muted">{empty}</Text>
      )}
    </View>
  );
}

function MeetingsViz({ congress, sub, items, details }: VizProps<never, never>) {
  const v = useMeetingsViz({ congress, sub, items, details });
  const cal = { strips: v.strips, start: v.start, weeks: v.weeks, today: v.today };
  useAnnounce(v.announce);
  useAnnounce(v.pickedAnnounce);
  // No count before the first meeting arrives: "0 meetings loaded" would read as a result.
  return (
    <ChartSection hideable title={v.title} blurb={v.blurb} status={!v.demoKey && v.strips.length > 0 && v.count}>
      {v.demoKey ? (
        <KeyRequired />
      ) : (
        // the section's own gap between the button, "Coming up" and the calendar
        <View style={{ gap: 20 }}>
            {v.fillError && <ErrorMessage action={<Button onPress={() => void v.fillIn()}>Try again</Button>}>{v.fillError.message}</ErrorMessage>}
            {v.canFill && !v.fillError && (
              <Button variant="primary" isDisabled={v.filling} onPress={() => void v.fillIn()} accessibilityHint={v.fillHint} style={{ alignSelf: 'flex-start' }}>
                {v.fillLabel}
              </Button>
            )}
            {v.waiting ? (
              <Loading msg="Waiting for meeting details…" />
            ) : !v.strips.length ? (
              <Text tone="muted">{v.none}</Text>
            ) : (
              <>
                <Meetings heading="Coming up" records={v.upcoming} empty={v.noneUpcoming} />
                <View>
                  <MeetingCalendar {...cal} selected={v.picked} onSelect={v.setPicked} />
                  <TableToggle table={() => meetingCalendarTable(cal)} />
                </View>
                {v.picked && <Meetings heading={v.pickedTitle} records={v.pickedList} />}
              </>
            )}
        </View>
      )}
    </ChartSection>
  );
}

// ---------- Congressional Record ----------

function RecordViz({ details, offset }: VizProps<unknown, never>) {
  const nav = useNavigator();
  const v = useRecordViz({ details, offset });
  return (
    <ChartSection hideable title={v.title} blurb={v.blurb}>
      <NeedsKey>{v.list.length ? <RecordChart issues={v.bars} onSelect={(i) => nav.push(v.list[i].href)} /> : <Loading msg="Loading issues…" />}</NeedsKey>
    </ChartSection>
  );
}

/** Charts above a collection's list, by collection key. */
export const COLLECTION_VIZ: Record<string, Viz> = {
  'house-votes': viz(HouseVotesViz),
  nominations: viz(NominationsViz),
  meetings: viz(MeetingsViz),
  'daily-record': viz(RecordViz),
};
