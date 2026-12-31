'use client';

import Link from 'next/link';
import { join } from '@congress/core/format';
import { totalsTiles } from '@congress/core/votes';
import { useSenateVote } from '@congress/core/views/senateVote';
import { Breadcrumbs, DetailHeader, LegendItems, OpenOn, Panel, PanelHead, SourceCard, StatTiles } from '../page';
import { ErrorBox, Loading } from '../ui';
import { MemberVotes, PartyTable, ResultPill, RollNav, SeatGrid } from './votes/parts';

// A Senate roll call (/vote/senate/{congress}/{session}/{roll}). The vote, the measure and
// the senators' Bioguide IDs come from useSenateVote (@congress/core/views/senateVote).
export function SenateVoteView(props: { congress: number; session: number; roll: number }) {
  const v = useSenateVote(props);
  const { roll, data, measure, date, demoKey } = v;

  const crumbs = <Breadcrumbs items={v.crumbs} />;
  if (v.status === 'loading')
    return (
      <>
        {crumbs}
        <Loading msg={`Loading Senate roll call ${roll}…`} />
      </>
    );
  if (!data)
    return (
      <>
        {crumbs}
        <ErrorBox error={v.error} />
      </>
    );

  const parties = v.parties;
  return (
    <>
      {crumbs}
      <DetailHeader
        size="md"
        eyebrow={`Senate record vote ${roll}${date ? ` · ${date}` : ''}`}
        status={data.result && <ResultPill result={data.result} strong />}
        title={data.question || `Roll call ${roll}`}
        sub={
          <>
            {measure ? (
              measure.href ? (
                <Link href={measure.href} className="font-medium">
                  {measure.label}
                </Link>
              ) : (
                measure.label
              )
            ) : data.document ? (
              join(data.document, data.documentTitle)
            ) : (
              data.description
            )}
            {data.majority && ` · Majority required: ${data.majority}`}
          </>
        }
        actions={
          <>
            <RollNav roll={roll} last={v.last} href={v.rollHref} />
            <OpenOn url={data.source} label="Open on senate.gov" />
          </>
        }
      />
      <StatTiles tiles={totalsTiles(parties)} />
      <div className="flex flex-wrap items-start gap-6">
        <Panel className="flex flex-[1_1_420px] flex-col gap-3.5">
          <PanelHead title="The chamber" />
          <SeatGrid members={data.members} />
          <LegendItems
            items={[
              { label: 'Yea', color: 'var(--mark)' },
              { label: 'Nay', color: 'var(--mark)', shape: 'ring' },
              { label: 'Not voting', color: 'var(--border)' },
            ]}
          />
          <p className="m-0 text-small text-muted">Dot color is the senator’s party: Democrat, Republican or Independent.</p>
        </Panel>
        <PartyTable rows={parties} />
      </div>
      <MemberVotes
        data={data}
        title="How senators voted"
        note={demoKey ? 'Senators link to their member pages with an API key (matching them needs the member list).' : undefined}
      />
      <SourceCard apiPath={v.apiPath} senate />
    </>
  );
}
