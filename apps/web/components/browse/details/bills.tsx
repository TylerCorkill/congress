'use client';

import Link from 'next/link';
import { day } from '@congress/core/format';
import { useAmendment } from '@congress/core/browse/amendment';
import { useCitedRollCall } from '@congress/core/browse/details';
import type { VoteRef } from '@congress/core/votes';
import { DetailLayout, LoadingRows, RecordHero, RecordSection, VoteTotals } from '@congress/ui';
import { ExtLinks } from '../../ui';
import { VoteBody } from '../../views/votes/parts';
import { MemberCards } from '../common';
import { Main, PanelState, RollCallsPanel } from './shared';
import { GlanceFrame, HeroActions, History, PageEnd } from './pageParts';

// Bills section detail pages: amendments, a record page like a bill's, over `page` of useAmendment.
// Routes mirror the congress.gov API path (app/amendment/[congress]/[type]/[number]), so apiHref() links straight here.

export function AmendmentView({ congress, type, number }: { congress: number; type: string; number: string }) {
  const { q, name, m, page, actions, cosponsors, amendments, amendmentItems, text, refresh } = useAmendment({ congress, type, number });
  return (
    <Main q={{ ...q, data: page && m && { page, m } }} title={name} msg="Loading the amendment…" notFound="Amendment not found.">
      {({ page, m }) => (
        <>
          <RecordHero number={page.number} title={page.title} status={page.status} actions={<HeroActions site={m.site} />} />
          <VoteBody>
            <DetailLayout aside={<GlanceFrame facts={page.facts} />}>
              {page.would.length > 0 && (
                <RecordSection title="What it would do">
                  {page.would.map((x) => (
                    <p key={x} className="m-0 max-w-[38em] font-serif text-reading wrap-anywhere">
                      {x}
                    </p>
                  ))}
                </RecordSection>
              )}
              {page.vote && (
                <RecordSection title="The vote">
                  <DecidingVote vref={page.vote} note={page.voteNote} />
                </RecordSection>
              )}
              {/* Every other recorded vote; while the actions load, the only sign one may be coming. */}
              <RollCallsPanel title={page.vote ? 'Other recorded votes' : 'The vote'} refs={page.otherVotes} loading={actions.loading} />
              <History title="How it got here" state={actions} history={page.history} congress={congress} onRetry={refresh} />
              {!!m.a.cosponsors?.count && (
                <RecordSection title="Cosponsors">
                  <PanelState state={cosponsors} onRetry={refresh}>
                    {() => <MemberCards list={cosponsors.data} />}
                  </PanelState>
                </RecordSection>
              )}
              {!!m.a.amendmentsToAmendment?.count && (
                <RecordSection title="Amendments to this amendment">
                  <PanelState state={amendments} onRetry={refresh}>
                    {() => (
                      <ul className="m-0 list-none p-0">
                        {amendmentItems.map((x) => (
                          <li key={x.key} className="flex flex-col gap-0.5 border-t border-line py-3 wrap-anywhere">
                            <Link href={x.href} className="self-start font-serif text-item underline underline-offset-4">
                              {x.label}
                            </Link>
                            {x.text && <span>{x.text}</span>}
                            {x.latest && <span className="text-small text-muted">{x.latest}</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </PanelState>
                </RecordSection>
              )}
              {!!m.a.textVersions?.count && (
                <RecordSection title="Text versions">
                  <PanelState state={{ loading: text.isLoading, error: text.error, data: text.data, retry: () => void text.refetch() }}>
                    {() => (
                      <ul className="m-0 list-none p-0">
                        {(text.data?.textVersions || []).map((v, i) => (
                          <li key={i} className="flex flex-wrap items-center gap-3 border-t border-line py-3">
                            <b>{v.type || 'Text'}</b>
                            <span className="num text-muted">{day(v.date)}</span>
                            <ExtLinks list={v.formats || []} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </PanelState>
                </RecordSection>
              )}
            </DetailLayout>
            <PageEnd more={page.more} apiPath={m.apiPath} />
          </VoteBody>
        </>
      )}
    </Main>
  );
}

// The vote that decided it: its totals and the way to its page. Totals that can't be had
// (no key, a failure, before the API's House votes) leave the link alone.
function DecidingVote({ vref, note }: { vref: VoteRef; note?: string }) {
  const { skip, isLoading, tally, href } = useCitedRollCall(vref);
  const label = `${vref.chamber} vote ${vref.roll}`;
  const link = 'inline-flex min-h-11 items-center self-start underline underline-offset-4';
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {!skip && isLoading && <LoadingRows label="Loading the roll call…" />}
      {tally && (tally.all.Yes > 0 || tally.all.No > 0) && (
        <>
          <VoteTotals yes={tally.all.Yes} no={tally.all.No} />
          {note && <p className="m-0 text-small text-muted">{note}</p>}
        </>
      )}
      {href.startsWith('/') ? (
        <Link href={href} className={link}>
          {label}
        </Link>
      ) : (
        <a href={href} target="_blank" rel="noopener" className={link}>
          {label} ↗
        </a>
      )}
    </div>
  );
}
