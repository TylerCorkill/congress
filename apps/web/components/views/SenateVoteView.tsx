'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useGetSenateVoteListQuery, useGetSenateVoteQuery } from '@congress/core/store';
import { useDemoKey } from '@congress/core/store';
import { day, join, ordinal } from '@congress/core/format';
import { senateVoteHref, votesHref } from '@congress/core/routes';
import { senateVoteRow } from '@congress/core/votes';
import { Breadcrumbs, DetailHeader, LegendItems, OpenOn, Panel, PanelHead, SourceCard, StatTiles } from '../page';
import { ErrorBox, Loading } from '../ui';
import { measureHref, MemberVotes, PartyTable, partyTotalsOf, ResultPill, RollNav, SeatGrid, totalsTiles, useSenateBioguide, withBioguide } from './votes/parts';

// A Senate roll call (/vote/senate/{congress}/{session}/{roll}) from senate.gov's XML
// (app/api/vote/senate). The measure's link comes from the session's vote menu (one cached
// request, which also bounds the "next vote" link); the vote's own document is the fallback.
export function SenateVoteView({ congress, session, roll }: { congress: number; session: number; roll: number }) {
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

  const crumbs = (
    <Breadcrumbs
      items={[
        ['Votes', votesHref()],
        ['Senate', votesHref({ chamber: 'senate' })],
        [`${ordinal(congress)}, ${ordinal(session)} session`, votesHref({ chamber: 'senate', congress, session })],
        [`Vote ${roll}`, null],
      ]}
    />
  );
  if (q.isLoading)
    return (
      <>
        {crumbs}
        <Loading msg={`Loading Senate roll call ${roll}…`} />
      </>
    );
  if (q.error || !data)
    return (
      <>
        {crumbs}
        <ErrorBox error={q.error || 'Roll call not found.'} />
      </>
    );

  const parties = partyTotalsOf(data.members);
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
            <RollNav roll={roll} last={last} href={(r) => senateVoteHref(congress, session, r)} />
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
              { label: 'Yea', color: 'var(--c-D)' },
              { label: 'Nay', color: 'var(--c-R)', shape: 'ring' },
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
      <SourceCard apiPath={`vote/senate/${congress}/${session}/${roll}`} senate />
    </>
  );
}
