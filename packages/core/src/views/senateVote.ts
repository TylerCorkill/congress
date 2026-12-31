'use client';

import { useMemo } from 'react';
import { useGetBillQuery } from '@congress/api/generated';
import { useNow } from '../fetching';
import { day, ordinal } from '../format';
import { citationHref } from '../citations';
import { senateVoteHref, votesHref } from '../routes';
import { useDemoKey, useGetSenateVoteListQuery, useGetSenateVoteQuery } from '../store';
import type { Crumb } from '../ui';
import { splitSentence, statusSentence } from '../voteSentences';
import { citedBill, measureHref, partyTotalsOf, senateVoteRow, senateVoteTime, voteFacts, voteQuestionText, voteTitle, withBioguide } from '../votes';
import { useSenateBioguide } from './rollCall';

// A Senate roll call (/vote/senate/{congress}/{session}/{roll}, params from
// parseSenateVoteRoute) from senate.gov's XML (the web app's /api/vote/senate). The
// measure's link comes from the session's vote menu (one cached request, which also bounds
// the "next vote" link); the vote's own document is the fallback. The web view is
// apps/web/components/views/SenateVoteView.tsx.
//
// The vote page's words (number, title, statusSentence, splitSentence, facts) match
// useHouseVote's. A bill's title comes from one bill request (skipped on the DEMO_KEY), never
// from senate.gov's text; nothing waits for it.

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

  const now = useNow();
  // The measure voted on; for an amendment vote, what it amends.
  const cite = data?.amendmentTo || data?.document || row?.issue || '';
  const bill = citedBill(cite);
  const billQ = useGetBillQuery({ congress, billType: bill?.type ?? 'hr', billNumber: bill?.number ?? 0 }, { skip: demoKey || !bill });
  const amendment = data?.amendment ? { label: data.amendment, href: citationHref('leg', data.amendment.replace(/\s*\d+$/, ''), data.amendment.match(/\d+$/)?.[0] ?? '', congress) } : null;
  const questionShort = data?.questionShort || data?.question || '';
  const question = voteQuestionText(questionShort, data?.amendment);
  const result = data?.resultShort || data?.result || '';
  const when = senateVoteTime(data?.date, row?.date);
  const number = `Senate vote ${roll}`;

  return {
    number,
    title: data
      ? voteTitle({
          measure: cite || data.amendment || '',
          bill,
          billTitle: billQ.currentData?.bill?.title,
          question,
          menuTitle: row?.title,
          documentTitle: data.documentTitle,
          description: data.description,
        }) || number
      : '',
    statusSentence: data ? statusSentence({ chamber: 'Senate', question: questionShort, result, totals: parties, date: when.day }, new Date(now)) : '',
    splitSentence: splitSentence(parties, { impeachment: /^(not )?guilty$/i.test(data?.resultShort || '') }),
    /** "At a glance". */
    facts: data
      ? voteFacts({ chamber: 'Senate', congress, session, measure: cite, bill, amendment, question, result: row?.result || result, majority: data.majority, date: when.date, time: when.time })
      : [],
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
