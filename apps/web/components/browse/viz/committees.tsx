'use client';

import type * as G from '@congress/api/generated';
import { useTrack } from '@congress/core/analytics';
import { useMeetingsViz } from '@congress/core/browse/viz';
import { meetingCalendarTable } from '@congress/core/charts/browse';
import { Button, ErrorBox as ErrorMessage, MeetingCalendar, Tooltip, type ListRecord } from '@congress/ui';
import { DataTableToggle } from '../../charts/core';
import { Loading } from '../../ui';
import { KeyRequired } from '../../page';
import { MeetingRow } from '../layouts';
import { Held } from '../../keepFocus';
import { ChartSection, type VizProps } from './shared';

// ---------- committee meetings: calendar ----------

type MeetingItem = NonNullable<G.GetCommitteeMeetingsByCongressApiResponse['committeeMeetings']>[number];
type MeetingDetail = G.GetCommitteeMeetingByCongressChamberAndEventIdApiResponse;

function Meetings({ heading, records, empty }: { heading: string; records: ListRecord[]; empty?: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="m-0 font-serif text-panel">{heading}</h3>
      {records.length ? (
        <ul className="m-0 list-none border-b border-line p-0">
          {records.map((r) => (
            <MeetingRow key={r.key} record={r} />
          ))}
        </ul>
      ) : (
        <p className="m-0 text-muted">{empty}</p>
      )}
    </div>
  );
}

export function MeetingsViz({ congress, sub, items, details }: VizProps<MeetingItem, MeetingDetail>) {
  const v = useMeetingsViz({ congress, sub, items, details });
  const track = useTrack();
  // Its days are buttons, not SceneSvg's marks, so this sends the chart event itself.
  const pick = (day: Parameters<typeof v.setPicked>[0]) => {
    track('chart', { chart: 'meeting-calendar', action: 'open' });
    v.setPicked(day);
  };
  const cal = { strips: v.strips, start: v.start, weeks: v.weeks, today: v.today };
  // No count before the first meeting arrives: "0 meetings loaded" would read as a result.
  return (
    <ChartSection hideable title={v.title} blurb={v.blurb} status={!v.demoKey && v.strips.length > 0 && v.count}>
      {v.demoKey ? (
        <KeyRequired />
      ) : (
        // the section's own gap between the button, "Coming up" and the calendar
        // The fill button and "Try again" go once the meetings are in.
        <Held className="gap-5">
          {(keep) => (
            <>
              {v.fillError && <ErrorMessage action={<Button onPress={keep(v.fillIn)}>Try again</Button>}>{v.fillError.message}</ErrorMessage>}
              {v.canFill && !v.fillError && (
                <Tooltip content={v.fillHint}>
                  <Button variant="primary" isDisabled={v.filling} onPress={keep(v.fillIn)} className="self-start">
                    {v.fillLabel}
                  </Button>
                </Tooltip>
              )}
              {/* always there, so what appears in them is read out */}
              <span role="status" className="sr-only">
                {v.announce}
              </span>
              <span role="status" className="sr-only">
                {v.pickedAnnounce}
              </span>
              {v.waiting ? (
                <Loading msg="Waiting for meeting details…" />
              ) : !v.strips.length ? (
                <p className="m-0 text-muted">{v.none}</p>
              ) : (
                <>
                  <Meetings heading="Coming up" records={v.upcoming} empty={v.noneUpcoming} />
                  <div>
                    <MeetingCalendar {...cal} selected={v.picked} onSelect={pick} />
                    <DataTableToggle name="meeting-calendar" table={() => meetingCalendarTable(cal)} />
                  </div>
                  {v.picked && <Meetings heading={v.pickedTitle} records={v.pickedList} />}
                </>
              )}
            </>
          )}
        </Held>
      )}
    </ChartSection>
  );
}
