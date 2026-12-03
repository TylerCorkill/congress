'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { congressApi as api } from '@congress/api/generated';
import type * as G from '@congress/api/generated';
import { useAppDispatch, useDemoKey } from '@congress/core/store';
import { allPages, pool, useNow, useThrottled } from '@congress/core/fetching';
import { dateTime, fmtDay, join, lc, todayIso } from '@congress/core/format';
import { calMeetings, meetingCalendar, type CalMeeting } from '@congress/core/charts/browse';
import { CalendarHeatmap } from '../../charts/viz';
import { Button, Tooltip } from '@congress/ui';
import { Loading } from '../../ui';
import { MeetingStatusPill } from '../common';
import { ChartCard, KeyRequired } from '../../page';
import { type VizProps, sub0, run } from './shared';

// ---------- committee meetings: calendar heatmap ----------

type MeetingItem = NonNullable<G.GetCommitteeMeetingsByCongressApiResponse['committeeMeetings']>[number];
type MeetingDetail = G.GetCommitteeMeetingByCongressChamberAndEventIdApiResponse;
function MeetingLi({ m }: { m: CalMeeting }) {
  return (
    <li className="grid items-baseline gap-x-4 gap-y-0.5 border-t border-line py-2.5 text-control first:border-t-0 md:grid-cols-[150px_minmax(0,1fr)_auto]">
      <span className="num text-small text-muted">{dateTime(m.date)}</span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <Link href={m.href} className="inline-flex min-h-11 items-center md:min-h-0">
          {m.title || 'Untitled meeting'}
        </Link>
        <span className="text-small text-muted">{join(m.chamber, m.committees)}</span>
      </span>
      <span>{m.status && m.status !== 'Scheduled' && <MeetingStatusPill s={m.status} />}</span>
    </li>
  );
}

export function MeetingsViz({ congress, sub, details }: VizProps<MeetingItem, MeetingDetail>) {
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const now = useNow();
  const [extra, setExtra] = useState<Map<string, MeetingDetail>>(new Map());
  const [fill, setFill] = useState<'idle' | 'loading' | 'done'>('idle');
  const [picked, setPicked] = useState<{ t: number; list: CalMeeting[]; strip: string } | null>(null);
  const all = useThrottled(useMemo(() => [...details.values(), ...extra.values()], [details, extra]));

  const meetings = useMemo(() => calMeetings(all), [all]);
  const { today, start, weeks, strips, upcoming } = meetingCalendar(meetings.values(), todayIso(), now);

  const fillIn = async () => {
    setFill('loading');
    const list = await allPages(
      (offset, limit) =>
        run<G.GetCommitteeMeetingsByCongressApiResponse>(
          dispatch,
          sub
            ? api.endpoints.getCommitteeMeetingsByCongressAndChamber.initiate({ congress, chamber: sub as 'house', offset, limit }, sub0)
            : api.endpoints.getCommitteeMeetingsByCongress.initiate({ congress, offset, limit }, sub0),
        ),
      (r) => r.committeeMeetings,
      { maxPages: 2 },
    );
    await pool(
      list.filter((m) => !meetings.has(String(m.eventId))),
      6,
      async (m) => {
        const d = await run<MeetingDetail>(
          dispatch,
          api.endpoints.getCommitteeMeetingByCongressChamberAndEventId.initiate({ congress: Number(m.congress), chamber: lc(m.chamber) as 'house', eventId: String(m.eventId) }, sub0),
        );
        setExtra((x) => new Map(x).set(String(m.eventId), d));
      },
    );
    setFill('done');
  };

  return (
    <ChartCard
      hideable
      title="Committee calendar"
      blurb="Meetings per day for each chamber (canceled and postponed ones left out), built from the meetings loaded so far, most recently updated first. Click a day to list its meetings."
    >
      {demoKey ? (
        <KeyRequired />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <span className="num text-small text-muted">{meetings.size.toLocaleString()} meetings loaded</span>
            {fill !== 'done' && (
              <Tooltip content="Loads the 500 most recently updated meetings (one request each the first time)">
                <Button variant="primary" isDisabled={fill === 'loading'} onPress={fillIn} className="ml-auto">
                  {fill === 'loading' ? 'Loading…' : 'Fill in the calendar'}
                </Button>
              </Tooltip>
            )}
          </div>
          {upcoming.length > 0 && (
            <div className="flex flex-col gap-1">
              <h3 className="font-sans text-label tracking-caps text-muted uppercase">Coming up</h3>
              <ul className="m-0 list-none p-0">
                {upcoming.map((m) => (
                  <MeetingLi key={m.href} m={m} />
                ))}
              </ul>
            </div>
          )}
          {strips.length ? (
            <CalendarHeatmap strips={strips} start={start} weeks={weeks} today={today} onPick={setPicked} />
          ) : (
            <Loading msg="Waiting for meeting details…" />
          )}
          {picked && (
            <div className="flex flex-col gap-1">
              <h3 className="font-sans text-heading">
                {picked.strip} · {fmtDay(picked.t)}
              </h3>
              <ul className="m-0 list-none p-0">
                {[...picked.list]
                  .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
                  .map((m) => (
                    <MeetingLi key={m.href} m={m} />
                  ))}
              </ul>
            </div>
          )}
        </>
      )}
    </ChartCard>
  );
}
