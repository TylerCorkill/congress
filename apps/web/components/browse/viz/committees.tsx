'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { congressApi as api } from '@congress/api/generated';
import type * as G from '@congress/api/generated';
import { useAppDispatch, useDemoKey } from '@/store/hooks';
import { allPages, pool, useNow, useThrottled } from '@/lib/fetching';
import { DAY_MS, dateTime, fmtDay, join, lc, toT, todayIso } from '@/lib/format';
import { CalendarHeatmap, type CalendarStrip } from '../../charts/viz';
import { Button, Tooltip } from '@congress/ui';
import { Loading } from '../../ui';
import { MeetingStatusPill } from '../common';
import { type VizProps, sub0, run, VizCard, NeedKey } from './shared';

// ---------- committee meetings: calendar heatmap ----------

type MeetingItem = NonNullable<G.GetCommitteeMeetingsByCongressApiResponse['committeeMeetings']>[number];
type MeetingDetail = G.GetCommitteeMeetingByCongressChamberAndEventIdApiResponse;
type CalMeeting = { date: string; title?: string; chamber: string; status?: string; committees: string; href: string };

const etDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

function MeetingLi({ m }: { m: CalMeeting }) {
  return (
    <li>
      <span className="min-w-[150px] text-small text-muted">{dateTime(m.date)}</span>
      <Link href={m.href} className="min-w-[220px] flex-1">
        {m.title || 'Untitled meeting'}
      </Link>
      <span className="text-small text-muted">{join(m.chamber, m.committees)}</span>
      {m.status && m.status !== 'Scheduled' && <MeetingStatusPill s={m.status} />}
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

  const meetings = useMemo(() => {
    const map = new Map<string, CalMeeting>();
    for (const d of all) {
      const m = d?.committeeMeeting;
      if (!m?.eventId || map.has(String(m.eventId))) continue;
      map.set(String(m.eventId), {
        date: String(m.date || ''),
        title: m.title,
        chamber: String(m.chamber || ''),
        status: m.meetingStatus,
        committees: (m.committees || []).map((c) => c.name).filter(Boolean).join(', '),
        href: `/committee-meeting/${m.congress}/${lc(m.chamber)}/${m.eventId}`,
      });
    }
    return map;
  }, [all]);

  const today = toT(todayIso());
  const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * DAY_MS;
  const weeks = 16;
  const start = monday - 13 * 7 * DAY_MS;
  const live = [...meetings.values()].filter((m) => m.date && !/cancel|postpone/i.test(m.status || ''));
  const chambers = [...new Set(live.map((m) => m.chamber))].sort((a, b) => (a === 'House' ? -1 : b === 'House' ? 1 : a.localeCompare(b)));
  const strips: CalendarStrip<CalMeeting>[] = chambers.map((name) => {
    const days = new Map<number, CalMeeting[]>();
    for (const m of live.filter((x) => x.chamber === name)) {
      const t = toT(etDay(m.date));
      if (!days.has(t)) days.set(t, []);
      days.get(t)!.push(m);
    }
    return { name, days };
  });
  const upcoming = live
    .filter((m) => Date.parse(m.date) >= now - 3 * 3600e3)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
    .slice(0, 6);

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
    <VizCard
      title="Committee calendar"
      blurb="Meetings per day for each chamber (canceled and postponed ones left out), built from the meetings loaded so far, most recently updated first. Click a day to list its meetings."
      status={!demoKey && `${meetings.size.toLocaleString()} meetings loaded`}
      actions={
        !demoKey &&
        fill !== 'done' && (
          <Tooltip content="Loads the 500 most recently updated meetings (one request each the first time)">
            <Button variant="primary" isDisabled={fill === 'loading'} onPress={fillIn}>
              {fill === 'loading' ? 'Loading…' : 'Fill in the calendar'}
            </Button>
          </Tooltip>
        )
      }
    >
      {demoKey ? (
        <NeedKey />
      ) : (
        <>
          {upcoming.length > 0 && (
            <>
              <h3 className="mt-1 mb-2">Coming up</h3>
              <ul className="doc-list mb-3.5">
                {upcoming.map((m) => (
                  <MeetingLi key={m.href} m={m} />
                ))}
              </ul>
            </>
          )}
          {strips.length ? (
            <CalendarHeatmap strips={strips} start={start} weeks={weeks} today={today} onPick={setPicked} />
          ) : (
            <Loading msg="Waiting for meeting details…" />
          )}
          {picked && (
            <>
              <h3 className="mt-3 mb-1.5">
                {picked.strip} · {fmtDay(picked.t)}
              </h3>
              <ul className="doc-list">
                {[...picked.list]
                  .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
                  .map((m) => (
                    <MeetingLi key={m.href} m={m} />
                  ))}
              </ul>
            </>
          )}
        </>
      )}
    </VizCard>
  );
}
