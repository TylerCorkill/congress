'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { amdtLabel, clip, day, lc, legLabel, ordinal, uniqBy } from '@/lib/format';
import { amendmentHref, apiHref, legHref, memberHref } from '@/lib/routes';
import { ActionsList, AsyncSection, DetailHead, ExtLink, ExtLinks, Fact, Grid, Latest, LinkCard, Loading, Pill, Section, Stack } from '../../ui';
import { VoteList, type VoteRef } from '../../votes';
import { amendmentOutcome, MemberCards } from '../common';
import { sub0, run, BrowseCrumbs, Main, useAll } from './shared';

// Bills section detail pages: amendments.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export function AmendmentView({ congress, type, number }: { congress: number; type: string; number: string }) {
  const arg = { congress, amendmentType: lc(type), amendmentNumber: number };
  const q = G.useGetAmendmentQuery(arg);
  const a = q.data?.amendment;
  const actions = useAll(
    (d, offset, limit) => run<G.GetAmendmentActionsApiResponse>(d, api.endpoints.getAmendmentActions.initiate({ ...arg, offset, limit }, sub0)),
    (r) => r.actions,
    [congress, type, number],
    !!a?.actions?.count,
  );
  const cosponsors = useAll(
    (d, offset, limit) => run<G.GetAmendmentCosponsorsApiResponse>(d, api.endpoints.getAmendmentCosponsors.initiate({ ...arg, offset, limit }, sub0)),
    (r) => r.cosponsors,
    [congress, type, number],
    !!a?.cosponsors?.count,
  );
  const amendments = useAll(
    (d, offset, limit) => run<G.GetAmendmentAmendmentsApiResponse>(d, api.endpoints.getAmendmentAmendments.initiate({ ...arg, offset, limit }, sub0)),
    (r) => r.amendments,
    [congress, type, number],
    !!a?.amendmentsToAmendment?.count,
  );
  const text = G.useGeAmendmentTextsQuery(arg, { skip: !a?.textVersions?.count });
  const refs = useMemo(() => {
    const out: VoteRef[] = [];
    for (const x of actions.data || [])
      for (const v of x.recordedVotes || [])
        if (v.rollNumber && v.sessionNumber)
          out.push({ chamber: v.chamber === 'Senate' ? 'Senate' : 'House', congress: v.congress ?? congress, session: v.sessionNumber, roll: v.rollNumber, label: x.text, date: x.actionDate });
    return uniqBy(out, (r) => `${r.chamber}-${r.session}-${r.roll}`);
  }, [actions.data, congress]);

  const name = amdtLabel(type, number);
  return (
    <Main q={{ ...q, data: a }} msg={`Loading ${name}…`} notFound="Amendment not found.">
      {(a) => {
        const target = (a.amendedBill || a.amendedAmendment || a.amendedTreaty) as { url?: string; congress?: number; type?: string; number?: unknown; treatyNumber?: unknown; title?: string } | undefined;
        const targetHref = target && (apiHref(target.url) || legHref(target.congress, target.type, target.number));
        const targetLabel = target && (a.amendedTreaty ? `Treaty Doc. ${target.congress}-${target.treatyNumber || target.number}` : legLabel(target.type, target.number));
        const sponsor = a.sponsors?.[0];
        const outcome = amendmentOutcome(a.latestAction?.text);
        const chamberPath = lc(type) === 'hamdt' ? 'house-amendment' : lc(type) === 'samdt' ? 'senate-amendment' : null;
        return (
          <>
            <BrowseCrumbs col="amendments" congress={congress} tail={name} />
            <Stack>
              <DetailHead
                kicker={`${name} · ${ordinal(congress)} Congress`}
                title={a.purpose || a.description || (target ? `Amendment to ${targetLabel}` : name)}
                facts={
                  <>
                    {outcome && (
                      <span>
                        Status <Pill tone={outcome[1]}>{outcome[0]}</Pill>
                      </span>
                    )}
                    {sponsor && (
                      <Fact name="Sponsor">
                        <Link href={memberHref(sponsor.bioguideId)}>{sponsor.fullName}</Link>
                      </Fact>
                    )}
                    {target && (
                      <Fact name="Amends">
                        {targetHref ? <Link href={targetHref}>{targetLabel}</Link> : targetLabel}
                        {target.title ? ' · ' + clip(target.title, 90) : ''}
                      </Fact>
                    )}
                    <Fact name="Submitted">{day(a.submittedDate)}</Fact>
                    <Fact name="Proposed">{day(a.proposedDate)}</Fact>
                    <Fact name="Chamber">{a.chamber}</Fact>
                  </>
                }
                links={chamberPath && <ExtLink url={`https://www.congress.gov/amendment/${ordinal(congress)}-congress/${chamberPath}/${number}`} />}
              />
              {a.purpose && a.description && a.purpose !== a.description && (
                <Section title="Description">
                  <p className="summary">{a.description}</p>
                </Section>
              )}
              {a.latestAction && (
                <Section title="Latest action">
                  <Latest bare date={a.latestAction.actionDate} text={a.latestAction.text} />
                </Section>
              )}
              {actions.loading ? (
                <Section title="Roll-call votes">
                  <Loading />
                </Section>
              ) : (
                refs.length > 0 && (
                  <Section title="Roll-call votes">
                    <VoteList refs={refs} />
                  </Section>
                )
              )}
              {!!a.cosponsors?.count && (
                <AsyncSection title="Cosponsors" state={cosponsors} aside={<span className="text-small text-muted">{a.cosponsors.count}</span>}>
                  {(list) => <MemberCards list={list} />}
                </AsyncSection>
              )}
              {!!a.amendmentsToAmendment?.count && (
                <AsyncSection title="Amendments to this amendment" state={amendments}>
                  {(list) => (
                    <Grid>
                      {list.map((x) => (
                        <LinkCard
                          key={`${x.type}-${x.number}`}
                          href={amendmentHref(x.congress, x.type, x.number)}
                          name={amdtLabel(x.type, x.number)}
                          sub={[x.description || x.purpose, x.latestAction?.text && `${day(x.latestAction.actionDate)} · ${x.latestAction.text}`]}
                        />
                      ))}
                    </Grid>
                  )}
                </AsyncSection>
              )}
              {!!a.textVersions?.count && (
                <AsyncSection title="Text" state={{ data: text.data?.textVersions, error: text.error, loading: text.isLoading }}>
                  {(list) =>
                    list.map((v, i) => (
                      <div key={i} className="mb-2 flex flex-wrap items-center gap-3 text-small">
                        <b>{v.type || 'Text'}</b>
                        <span className="text-muted">{day(v.date)}</span>
                        <ExtLinks list={v.formats || []} />
                      </div>
                    ))
                  }
                </AsyncSection>
              )}
              {!!a.actions?.count && (
                <AsyncSection title="Actions" state={actions}>
                  {(list) => <ActionsList actions={list} />}
                </AsyncSection>
              )}
            </Stack>
          </>
        );
      }}
    </Main>
  );
}

// ---------- nomination ----------
