'use client';

import Link from 'next/link';
import * as G from '@congress/api/generated';
import { dateTime, legLabel, ordinal } from '@/lib/format';
import { legHref } from '@/lib/routes';
import { DetailHead, ErrorBox, ExtLink, Fact, Loading, Pill, Section, Stack } from '../../ui';
import { VoteBreakdown, useRollCall } from '../../votes';
import { voteResultCls } from '../common';
import { BrowseCrumbs, Main } from './shared';

// Votes section detail pages: House roll calls (Senate roll calls: components/views/SenateVoteView.tsx).
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export function HouseVoteView({ congress, session, roll }: { congress: number; session: 1 | 2; roll: number }) {
  const q = G.useGetHouseVoteByCongressSessionAndVoteNumberQuery({ congress, session, voteNumber: roll });
  const members = useRollCall({ chamber: 'House', congress, session, roll });
  const v = q.data?.houseRollCallVote;
  return (
    <Main q={{ ...q, data: v }} msg={`Loading roll call ${roll}…`} notFound="Roll call not found.">
      {(v) => {
        const leg = v.legislationType && legHref(congress, v.legislationType, v.legislationNumber);
        const amdt = (v as { amendmentType?: string; amendmentNumber?: string }).amendmentType;
        const amdtNumber = (v as { amendmentNumber?: string }).amendmentNumber;
        const amdtLink = amdt && legHref(congress, amdt, amdtNumber);
        return (
          <>
            <BrowseCrumbs col="house-votes" congress={congress} tail={`Roll ${roll}`} />
            <Stack>
              <DetailHead
                kicker={`House roll call ${roll} · ${ordinal(congress)} Congress, session ${session}`}
                title={[v.voteQuestion || 'Roll-call vote', v.legislationType && legLabel(v.legislationType, v.legislationNumber)].filter(Boolean).join(': ')}
                facts={
                  <>
                    <span>
                      Result <Pill tone={voteResultCls(v.result)}>{v.result}</Pill>
                    </span>
                    <Fact name="When">{dateTime(v.startDate)}</Fact>
                    <Fact name="Type">{v.voteType}</Fact>
                    {leg && (
                      <Fact name="Measure">
                        <Link href={leg}>{legLabel(v.legislationType, v.legislationNumber)}</Link>
                      </Fact>
                    )}
                    {amdtLink && (
                      <Fact name="Amendment">
                        <Link href={amdtLink}>{legLabel(amdt, amdtNumber)}</Link>
                      </Fact>
                    )}
                  </>
                }
                links={
                  <>
                    <ExtLink url={v.sourceDataURL} text="Clerk XML" />
                    <ExtLink url={v.legislationUrl} />
                  </>
                }
              />
              <Section title="How members voted">
                {members.isLoading ? (
                  <Loading msg="Loading how members voted…" />
                ) : members.data ? (
                  <VoteBreakdown data={members.data} />
                ) : (
                  // Fall back to the party totals congress.gov reports.
                  <>
                    <ErrorBox error={members.error || 'Member votes unavailable.'} />
                    <table className="tally plain">
                      <thead>
                        <tr>
                          <th>Party</th>
                          <th>Yes</th>
                          <th>No</th>
                          <th>Present</th>
                          <th>Not voting</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(v.votePartyTotal || []).map((p, i) => (
                          <tr key={i}>
                            <td>{p.party?.name || p.voteParty}</td>
                            <td className="text-yes">{p.yeaTotal}</td>
                            <td className="text-no">{p.nayTotal}</td>
                            <td>{p.presentTotal}</td>
                            <td>{p.notVotingTotal}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </>
                )}
              </Section>
            </Stack>
          </>
        );
      }}
    </Main>
  );
}
