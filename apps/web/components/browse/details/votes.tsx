'use client';

import Link from 'next/link';
import * as G from '@congress/api/generated';
import { useDemoKey } from '@congress/core/store';
import { dateTime, day, legLabel, ordinal, partyKey } from '@congress/core/format';
import { houseVoteHref, legHref, votesHref } from '@congress/core/routes';
import { Breadcrumbs, DetailHeader, OpenOn, Panel, PanelHead, SourceCard, StatTiles } from '../../page';
import { ErrorBox, Loading } from '../../ui';
import { VoteBreakdown, useRollCall } from '../../votes';
import { PartyTable, ResultPill, RollNav, totalsTiles, type PartyTotals } from '../../views/votes/parts';

// Votes section detail pages: House roll calls (Senate roll calls: components/views/SenateVoteView.tsx).
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export function HouseVoteView({ congress, session, roll }: { congress: number; session: 1 | 2; roll: number }) {
  const demoKey = useDemoKey();
  const q = G.useGetHouseVoteByCongressSessionAndVoteNumberQuery({ congress, session, voteNumber: roll });
  const members = useRollCall({ chamber: 'House', congress, session, roll });
  // The session's roll-call count bounds the "next vote" link (one request; not in demo mode).
  const count = G.useGetHouseVotesByCongressAndSessionQuery({ congress, session, limit: 1 }, { skip: demoKey });
  const last = count.data?.pagination?.count;
  const v = q.data?.houseRollCallVote;

  const crumbs = (
    <Breadcrumbs
      items={[
        ['Votes', votesHref()],
        ['House', votesHref({ chamber: 'house' })],
        [`${ordinal(congress)}, ${ordinal(session)} session`, votesHref({ chamber: 'house', congress, session })],
        [`Roll ${roll}`, null],
      ]}
    />
  );
  if (q.isLoading)
    return (
      <>
        {crumbs}
        <Loading msg={`Loading roll call ${roll}…`} />
      </>
    );
  if (q.error || !v)
    return (
      <>
        {crumbs}
        <ErrorBox error={q.error || 'Roll call not found.'} />
      </>
    );

  const leg = v.legislationType ? legHref(congress, v.legislationType, v.legislationNumber) : null;
  const amdtLink = v.amendmentType ? legHref(congress, v.amendmentType, v.amendmentNumber) : null;
  const parties: PartyTotals[] = (v.votePartyTotal || [])
    .map((p) => ({
      party: partyKey(p.party?.type || p.voteParty),
      yes: p.yeaTotal || 0,
      no: p.nayTotal || 0,
      present: p.presentTotal || 0,
      nv: p.notVotingTotal || 0,
    }))
    .sort((a, b) => 'DIR'.indexOf(a.party) - 'DIR'.indexOf(b.party));

  return (
    <>
      {crumbs}
      <DetailHeader
        size="md"
        eyebrow={`House roll call ${roll}${v.startDate ? ` · ${day(v.startDate)}` : ''}`}
        status={v.result && <ResultPill result={v.result} strong />}
        title={v.voteQuestion || 'Roll-call vote'}
        sub={
          <span className="flex flex-wrap gap-x-2">
            {v.legislationType &&
              (leg ? (
                <Link href={leg} className="font-medium">
                  {legLabel(v.legislationType, v.legislationNumber)}
                </Link>
              ) : (
                <span>{legLabel(v.legislationType, v.legislationNumber)}</span>
              ))}
            {amdtLink && (
              <>
                <span aria-hidden="true">·</span>
                <Link href={amdtLink}>{legLabel(v.amendmentType, v.amendmentNumber)}</Link>
                {v.amendmentAuthor && <span>({v.amendmentAuthor})</span>}
              </>
            )}
            {v.voteType && (
              <>
                {v.legislationType && <span aria-hidden="true">·</span>}
                <span>{v.voteType}</span>
              </>
            )}
            {v.startDate && (
              <>
                <span aria-hidden="true">·</span>
                <span>{dateTime(v.startDate)}</span>
              </>
            )}
          </span>
        }
        actions={
          <>
            <RollNav roll={roll} last={last} href={(r) => houseVoteHref(congress, session, r)} />
            <OpenOn url={v.sourceDataURL} label="Clerk XML" />
          </>
        }
      />
      {parties.length > 0 && (
        <>
          <StatTiles tiles={totalsTiles(parties)} />
          <div className="flex flex-wrap items-start gap-6">
            <PartyTable rows={parties} />
          </div>
        </>
      )}
      <Panel className="flex flex-col gap-3.5">
        <PanelHead title="How representatives voted" />
        {members.isLoading ? (
          <Loading msg="Loading how members voted…" />
        ) : members.data ? (
          <VoteBreakdown data={members.data} summary={false} />
        ) : (
          <ErrorBox error={members.error || 'Member votes unavailable.'} />
        )}
      </Panel>
      <SourceCard apiPath={`house-vote/${congress}/${session}/${roll}`} />
    </>
  );
}
