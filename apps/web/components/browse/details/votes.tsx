'use client';

import Link from 'next/link';
import { useHouseVote } from '@congress/core/views/houseVote';
import { Breadcrumbs, DetailHeader, OpenOn, Panel, PanelHead, SourceCard, StatTiles } from '../../page';
import { ErrorBox, Loading } from '../../ui';
import { VoteBreakdown } from '../../votes';
import { PartyTable, ResultPill, RollNav, totalsTiles } from '../../views/votes/parts';

// Votes section detail pages: House roll calls (Senate roll calls: components/views/SenateVoteView.tsx).
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export function HouseVoteView(props: { congress: number; session: 1 | 2; roll: number }) {
  const h = useHouseVote(props);
  const { roll, vote: v, members, measure, amendment, parties, last } = h;

  const crumbs = <Breadcrumbs items={h.crumbs} />;
  if (h.status === 'loading')
    return (
      <>
        {crumbs}
        <Loading msg={`Loading roll call ${roll}…`} />
      </>
    );
  if (!v)
    return (
      <>
        {crumbs}
        <ErrorBox error={h.error} />
      </>
    );

  return (
    <>
      {crumbs}
      <DetailHeader
        size="md"
        eyebrow={h.eyebrow}
        status={v.result && <ResultPill result={v.result} strong />}
        title={v.voteQuestion || 'Roll-call vote'}
        sub={
          <span className="flex flex-wrap gap-x-2">
            {measure &&
              (measure.href ? (
                <Link href={measure.href} className="font-medium">
                  {measure.label}
                </Link>
              ) : (
                <span>{measure.label}</span>
              ))}
            {amendment?.href && (
              <>
                <span aria-hidden="true">·</span>
                <Link href={amendment.href}>{amendment.label}</Link>
                {amendment.author && <span>({amendment.author})</span>}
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
                <span>{h.when}</span>
              </>
            )}
          </span>
        }
        actions={
          <>
            <RollNav roll={roll} last={last} href={h.rollHref} />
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
      <SourceCard apiPath={h.apiPath} />
    </>
  );
}
