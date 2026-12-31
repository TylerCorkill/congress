'use client';

import Link from 'next/link';
import type * as G from '@congress/api/generated';
import type { CalMeeting } from '@congress/core/charts/browse';
import { meetingLine, useMeetingsViz } from '@congress/core/browse/viz';
import { CalendarHeatmap } from '../../charts/viz';
import { Button, ErrorBox as ErrorMessage, Tooltip } from '@congress/ui';
import { Loading } from '../../ui';
import { MeetingStatusPill } from '../common';
import { KeyRequired } from '../../page';
import { ChartSection, type VizProps } from './shared';

// ---------- committee meetings: calendar heatmap ----------

type MeetingItem = NonNullable<G.GetCommitteeMeetingsByCongressApiResponse['committeeMeetings']>[number];
type MeetingDetail = G.GetCommitteeMeetingByCongressChamberAndEventIdApiResponse;
function MeetingLi({ m }: { m: CalMeeting }) {
  const l = meetingLine(m);
  return (
    <li className="grid items-baseline gap-x-4 gap-y-0.5 border-t border-line py-2.5 text-control first:border-t-0 md:grid-cols-[150px_minmax(0,1fr)_auto]">
      <span className="num text-small text-muted">{l.when}</span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <Link href={l.href} className="inline-flex min-h-11 items-center md:min-h-0">
          {l.title}
        </Link>
        <span className="text-small text-muted">{l.sub}</span>
      </span>
      <span>{l.status && <MeetingStatusPill s={l.status} />}</span>
    </li>
  );
}

export function MeetingsViz({ congress, sub, details }: VizProps<MeetingItem, MeetingDetail>) {
  const v = useMeetingsViz({ congress, sub, details });
  // No count before the first meeting arrives: "0 meetings loaded" would read as a result.
  return (
    <ChartSection hideable title={v.title} blurb={v.blurb} status={!v.demoKey && v.strips.length > 0 && v.count}>
      {v.demoKey ? (
        <KeyRequired />
      ) : (
        <>
          {v.fillError && (
            <ErrorMessage action={<Button onPress={v.fillIn}>Try again</Button>}>{v.fillError.message}</ErrorMessage>
          )}
          {v.canFill && !v.fillError && (
            <Tooltip content={v.fillHint}>
              <Button variant="primary" isDisabled={v.filling} onPress={v.fillIn} className="self-start">
                {v.fillLabel}
              </Button>
            </Tooltip>
          )}
          {v.upcoming.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="font-sans text-label tracking-caps text-muted uppercase">Coming up</h3>
              <ul className="m-0 list-none p-0">
                {v.upcoming.map((m) => (
                  <MeetingLi key={m.href} m={m} />
                ))}
              </ul>
            </div>
          )}
          {v.strips.length ? <CalendarHeatmap strips={v.strips} start={v.start} weeks={v.weeks} today={v.today} onPick={v.setPicked} /> : <Loading msg="Waiting for meeting details…" />}
          {v.picked && (
            <div className="flex flex-col gap-1">
              <h3 className="font-sans text-heading">{v.pickedTitle}</h3>
              <ul className="m-0 list-none p-0">
                {v.pickedList.map((m) => (
                  <MeetingLi key={m.href} m={m} />
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </ChartSection>
  );
}
