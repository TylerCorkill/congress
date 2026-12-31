'use client';

import { useGetBillQuery, useGetHouseVoteByCongressSessionAndVoteNumberQuery, useGetHouseVotesByCongressAndSessionQuery } from '@congress/api/generated';
import { useNow } from '../fetching';
import { dateTime, day, legLabel, ordinal, partyKey } from '../format';
import { houseVoteHref, legHref, votesHref } from '../routes';
import { useDemoKey } from '../store';
import type { Crumb } from '../ui';
import { splitSentence, statusSentence } from '../voteSentences';
import { billRef, houseVoteTime, voteFacts, voteQuestionText, voteTitle, type PartyTotals } from '../votes';
import { useRollCall } from './rollCall';

// A House roll call (/house-vote/{congress}/{session}/{roll}, params from
// parseHouseVoteRoute): the vote from congress.gov's house-vote endpoint, how each member
// voted, the party totals, the measure and amendment links, and the session's roll-call
// count (one request, skipped on the DEMO_KEY), which bounds the "next vote" link. The web
// view is HouseVoteView in apps/web/components/browse/details/votes.tsx.
//
// The vote page's words (number, title, statusSentence, splitSentence, facts) match
// useSenateVote's. The house-vote endpoint has no title, so a bill's comes from one bill request
// (skipped on the DEMO_KEY); nothing waits for it.

export function useHouseVote({ congress, session, roll }: { congress: number; session: 1 | 2; roll: number }) {
  const demoKey = useDemoKey();
  const q = useGetHouseVoteByCongressSessionAndVoteNumberQuery({ congress, session, voteNumber: roll });
  const members = useRollCall({ chamber: 'House', congress, session, roll });
  const count = useGetHouseVotesByCongressAndSessionQuery({ congress, session, limit: 1 }, { skip: demoKey });
  const v = q.data?.houseRollCallVote;
  const now = useNow();
  const bill = billRef(v?.legislationType, v?.legislationNumber);
  const billQ = useGetBillQuery({ congress, billType: bill?.type ?? 'hr', billNumber: bill?.number ?? 0 }, { skip: demoKey || !bill });

  const crumbs: Crumb[] = [
    ['Votes', votesHref()],
    ['House', votesHref({ chamber: 'house' })],
    [`${ordinal(congress)}, ${ordinal(session)} session`, votesHref({ chamber: 'house', congress, session })],
    [`Roll ${roll}`, null],
  ];
  const parties: PartyTotals[] = (v?.votePartyTotal || [])
    .map((p) => ({
      party: partyKey(p.party?.type || p.voteParty),
      yes: p.yeaTotal || 0,
      no: p.nayTotal || 0,
      present: p.presentTotal || 0,
      nv: p.notVotingTotal || 0,
    }))
    .sort((a, b) => 'DIR'.indexOf(a.party) - 'DIR'.indexOf(b.party));

  const number = `House vote ${roll}`;
  const measureLabel = v?.legislationType ? legLabel(v.legislationType, v.legislationNumber) : '';
  const amendment = v?.amendmentType ? { label: legLabel(v.amendmentType, v.amendmentNumber), href: legHref(congress, v.amendmentType, v.amendmentNumber), author: v.amendmentAuthor } : null;
  const question = voteQuestionText(v?.voteQuestion || '', amendment?.label);
  const { day: ymd, date, time } = houseVoteTime(v?.startDate);

  return {
    number,
    title: v ? voteTitle({ measure: measureLabel, bill, billTitle: billQ.currentData?.bill?.title, question }) || number : '',
    statusSentence: v ? statusSentence({ chamber: 'House', question: v.voteQuestion || '', result: v.result || '', totals: parties, date: ymd }, new Date(now)) : '',
    splitSentence: splitSentence(parties),
    /** "At a glance". */
    facts: v ? voteFacts({ chamber: 'House', congress, session, measure: measureLabel, bill, amendment, question, result: v.result || '', voteType: v.voteType, date, time }) : [],
    congress,
    session,
    roll,
    demoKey,
    q,
    status: (q.isLoading ? 'loading' : q.error || !v ? 'error' : 'ready') as 'loading' | 'error' | 'ready',
    error: q.error || 'Roll call not found.',
    vote: v,
    /** How each member voted (a RollCall), loading on its own. */
    members,
    crumbs,
    eyebrow: `House roll call ${roll}${v?.startDate ? ` · ${day(v.startDate)}` : ''}`,
    /** The measure voted on, and the amendment if it was one. */
    measure: v?.legislationType ? { label: measureLabel, href: legHref(congress, v.legislationType, v.legislationNumber) } : null,
    amendment,
    when: v?.startDate ? dateTime(v.startDate) : '',
    parties,
    /** The session's last roll call (bounds the "next" link). */
    last: count.data?.pagination?.count,
    rollHref: (r: number) => houseVoteHref(congress, session, r),
    apiPath: `house-vote/${congress}/${session}/${roll}`,
  };
}
