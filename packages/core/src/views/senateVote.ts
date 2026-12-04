'use client';

import { useMemo } from 'react';
import { day, ordinal } from '../format';
import { senateVoteHref, votesHref } from '../routes';
import { useDemoKey, useGetSenateVoteListQuery, useGetSenateVoteQuery } from '../store';
import type { Crumb } from '../ui';
import { measureHref, partyTotalsOf, senateVoteRow, withBioguide } from '../votes';
import { useSenateBioguide } from './rollCall';

// A Senate roll call (/vote/senate/{congress}/{session}/{roll}, params from
// parseSenateVoteRoute) from senate.gov's XML (the web app's /api/vote/senate). The
// measure's link comes from the session's vote menu (one cached request, which also bounds
// the "next vote" link); the vote's own document is the fallback. The web view is
// apps/web/components/views/SenateVoteView.tsx.

export function useSenateVote({ congress, session, roll }: { congress: number; session: number; roll: number }) {
  const demoKey = useDemoKey();
  const q = useGetSenateVoteQuery({ congress, session, roll });
  const list = useGetSenateVoteListQuery({ congress, session });
  const ids = useSenateBioguide(congress, !demoKey);
  const data = useMemo(() => (q.data ? withBioguide(q.data, ids) : undefined), [q.data, ids]);

  const item = list.data?.votes.find((v) => v.roll === roll);
  const row = item ? senateVoteRow(congress, session, item) : undefined;
  const last = list.data?.votes.length ? Math.max(...list.data.votes.map((v) => v.roll)) : undefined;
  // Menu titles often repeat the number ("H.R. 3684, As Amended; ..."): show it once.
  const measure = row?.issue ? { label: row.title && !row.title.startsWith(row.issue) ? `${row.issue} · ${row.title}` : row.title || row.issue, href: measureHref(row) } : null;
  // XML dates read "August 10, 2021,  12:00 PM"; the menu has the ISO day.
  const date = row?.date ? day(row.date) : String(data?.date || '').match(/^[A-Za-z]+ \d+, \d{4}/)?.[0] || '';
  const crumbs: Crumb[] = [
    ['Votes', votesHref()],
    ['Senate', votesHref({ chamber: 'senate' })],
    [`${ordinal(congress)}, ${ordinal(session)} session`, votesHref({ chamber: 'senate', congress, session })],
    [`Vote ${roll}`, null],
  ];
  const parties = useMemo(() => (data ? partyTotalsOf(data.members) : []), [data]);

  return {
    congress,
    session,
    roll,
    demoKey,
    q,
    status: (q.isLoading ? 'loading' : q.error || !data ? 'error' : 'ready') as 'loading' | 'error' | 'ready',
    error: q.error || 'Roll call not found.',
    data,
    measure,
    date,
    /** The session's last roll call (bounds the "next" link). */
    last,
    rollHref: (r: number) => senateVoteHref(congress, session, r),
    crumbs,
    parties,
    apiPath: `vote/senate/${congress}/${session}/${roll}`,
  };
}
