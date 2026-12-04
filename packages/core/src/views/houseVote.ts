'use client';

import { useGetHouseVoteByCongressSessionAndVoteNumberQuery, useGetHouseVotesByCongressAndSessionQuery } from '@congress/api/generated';
import { dateTime, day, legLabel, ordinal, partyKey } from '../format';
import { houseVoteHref, legHref, votesHref } from '../routes';
import { useDemoKey } from '../store';
import type { Crumb } from '../ui';
import type { PartyTotals } from '../votes';
import { useRollCall } from './rollCall';

// A House roll call (/house-vote/{congress}/{session}/{roll}, params from
// parseHouseVoteRoute): the vote from congress.gov's house-vote endpoint, how each member
// voted, the party totals, the measure and amendment links, and the session's roll-call
// count (one request, skipped on the DEMO_KEY), which bounds the "next vote" link. The web
// view is HouseVoteView in apps/web/components/browse/details/votes.tsx.

export function useHouseVote({ congress, session, roll }: { congress: number; session: 1 | 2; roll: number }) {
  const demoKey = useDemoKey();
  const q = useGetHouseVoteByCongressSessionAndVoteNumberQuery({ congress, session, voteNumber: roll });
  const members = useRollCall({ chamber: 'House', congress, session, roll });
  const count = useGetHouseVotesByCongressAndSessionQuery({ congress, session, limit: 1 }, { skip: demoKey });
  const v = q.data?.houseRollCallVote;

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

  return {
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
    measure: v?.legislationType ? { label: legLabel(v.legislationType, v.legislationNumber), href: legHref(congress, v.legislationType, v.legislationNumber) } : null,
    amendment: v?.amendmentType ? { label: legLabel(v.amendmentType, v.amendmentNumber), href: legHref(congress, v.amendmentType, v.amendmentNumber), author: v.amendmentAuthor } : null,
    when: v?.startDate ? dateTime(v.startDate) : '',
    parties,
    /** The session's last roll call (bounds the "next" link). */
    last: count.data?.pagination?.count,
    rollHref: (r: number) => houseVoteHref(congress, session, r),
    apiPath: `house-vote/${congress}/${session}/${roll}`,
  };
}
