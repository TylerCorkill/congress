'use client';

import { useMemo } from 'react';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { useAppDispatch } from '@/store/hooks';
import { allPages, useAsync } from '@/lib/fetching';
import { day, join, ordinal } from '@/lib/format';
import { apiHref } from '@/lib/routes';
import { senateVoteRefs } from '@/lib/senateRefs';
import { ActionsList, AsyncSection, DetailHead, ExtLink, Fact, Grid, Latest, LinkCard, Loading, Pill, SafeHtml, Section, Stack, Tracker } from '../../ui';
import { VoteList } from '../../votes';
import { CommitteeCards, nominationStatus } from '../common';
import { sub0, run, BrowseCrumbs, Main, useAll } from './shared';

// Senate section detail pages: nominations and treaties.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

const NOMINATION_STAGES: [string, (t: string) => boolean][] = [
  ['Received', () => true],
  ['In committee', (t) => /referred/i.test(t)],
  ['Hearing', (t) => /hearings? held/i.test(t)],
  ['Reported', (t) => /reported|placed on .*calendar|discharged/i.test(t)],
  ['Confirmed', (t) => /confirmed/i.test(t)],
];

export function NominationView({ congress, id }: { congress: number; id: string }) {
  const arg = { congress, nominationNumber: id };
  const q = G.useGetNominationByCongressAndNumberQuery(arg);
  const n = q.data?.nomination;
  const actions = useAll(
    (d, offset, limit) => run<G.GetNominationActionsApiResponse>(d, api.endpoints.getNominationActions.initiate({ ...arg, offset, limit }, sub0)),
    (r) => r.actions,
    [congress, id],
    !!n?.actions?.count,
  );
  const committees = G.useGetNominationCommitteesQuery(arg, { skip: !n?.committees?.count });
  const hearings = G.useGetNominationHearingsQuery(arg, { skip: !n });
  const dispatch = useAppDispatch();
  const positions = useAsync(
    () =>
      Promise.all(
        (n?.nominees || []).map((p) =>
          allPages(
            (offset, limit) => run<G.GetNomineesForNominationPositionApiResponse>(dispatch, api.endpoints.getNomineesForNominationPosition.initiate({ ...arg, ordinal: Number(p.ordinal), offset, limit }, sub0)),
            (r) => r.nominees,
            { maxPages: 4 },
          ).then(
            (list) => ({ ...p, list }),
            () => ({ ...p, list: [] }),
          ),
        ),
      ),
    [congress, id, n?.nominees?.length],
    !!n?.nominees?.length,
  );
  const refs = useMemo(() => senateVoteRefs(actions.data || [], congress), [actions.data, congress]);

  return (
    <Main q={{ ...q, data: n }} msg={`Loading PN${id}…`} notFound="Nomination not found.">
      {(n) => {
        const [status, cls] = nominationStatus(n);
        const texts = (actions.data || []).map((a) => a.text || '').concat(n.latestAction?.text || []);
        const reached = NOMINATION_STAGES.map(([, test]) => texts.some(test));
        const last = reached.lastIndexOf(true);
        const halted = /withdraw|returned to the president|rejected|failed/i.test(n.latestAction?.text || '') ? status : null;
        return (
          <>
            <BrowseCrumbs col="nominations" congress={congress} tail={n.citation} />
            <Stack>
              <DetailHead
                kicker={`${n.citation} · ${ordinal(congress)} Congress`}
                title={n.description || n.citation}
                facts={
                  <>
                    <span>
                      Status <Pill tone={cls}>{status}</Pill>
                    </span>
                    <Fact name="Organization">{n.nominees?.[0]?.organization}</Fact>
                    <Fact name="Received">{day(n.receivedDate)}</Fact>
                    <Fact name="Type">{n.nominationType?.isMilitary ? 'Military' : 'Civilian'}</Fact>
                    {n.isPrivileged && (
                      <span>
                        <Pill>Privileged</Pill>
                      </span>
                    )}
                  </>
                }
                links={<ExtLink url={`https://www.congress.gov/nomination/${ordinal(congress)}-congress/${n.number}`} />}
              />
              <section className="card px-[18px] py-4">
                {actions.loading ? (
                  <Loading />
                ) : (
                  <Tracker
                    steps={NOMINATION_STAGES.map(([name], i) => {
                      const stop = !!halted && i === last + 1;
                      return { name: stop ? halted! : name, done: i <= last, current: i === last, law: name === 'Confirmed', halted: stop };
                    })}
                  />
                )}
                {n.latestAction && <Latest date={n.latestAction.actionDate} text={n.latestAction.text} />}
              </section>
              {!!n.nominees?.length && (
                <AsyncSection title="Nominees" state={positions}>
                  {(list) =>
                    list.map((p, i) => (
                      <div key={i} className="mb-3.5">
                        <div className="mb-2 flex flex-wrap items-center gap-3 text-small">
                          <b>{p.positionTitle || 'Position'}</b>
                          <span className="text-muted">{join(p.organization, Number(p.nomineeCount) > 1 && `${p.nomineeCount} nominees`)}</span>
                        </div>
                        {p.list.length ? (
                          <Grid>
                            {p.list.map((x, j) => (
                              <LinkCard
                                key={j}
                                name={[x.prefix, x.firstName, x.middleName, x.lastName, x.suffix].filter(Boolean).join(' ')}
                                sub={join(x.state, x.effectiveDate && `effective ${day(x.effectiveDate)}`, x.predecessorName && `succeeding ${x.predecessorName}`)}
                              />
                            ))}
                          </Grid>
                        ) : (
                          <span className="text-small text-muted">Named in the description above.</span>
                        )}
                      </div>
                    ))
                  }
                </AsyncSection>
              )}
              {actions.loading ? (
                <Section title="Confirmation votes">
                  <Loading />
                </Section>
              ) : (
                refs.length > 0 && (
                  <Section title="Confirmation votes">
                    <VoteList refs={refs} />
                  </Section>
                )
              )}
              {!!n.committees?.count && (
                <AsyncSection title="Committees" state={{ data: committees.data?.committees, error: committees.error, loading: committees.isLoading }}>
                  {(list) => <CommitteeCards list={list} />}
                </AsyncSection>
              )}
              {!!hearings.data?.hearings?.length && (
                <Section title="Hearings">
                  <Grid>
                    {hearings.data.hearings.map((h, i) => (
                      <LinkCard
                        key={i}
                        href={(h as { url?: string }).url ? apiHref((h as { url?: string }).url) : h.jacketNumber ? `/hearing/${congress}/senate/${h.jacketNumber}` : null}
                        name={h.citation || `Hearing ${h.number || h.jacketNumber || ''}`}
                        sub={join(day(h.date), h.partNumber && `part ${h.partNumber}`)}
                      />
                    ))}
                  </Grid>
                </Section>
              )}
              {!!n.actions?.count && (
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

// ---------- treaty ----------

export function TreatyView({ congress, number, suffix }: { congress: number; number: number; suffix?: string }) {
  const main = G.useGetTreatyByCongressAndNumberQuery({ congress, treatyNumber: number }, { skip: !!suffix });
  const part = G.useGetTreatyPartitionQuery({ congress, treatyNumber: number, treatySuffix: suffix || '' }, { skip: !suffix });
  const q = suffix ? part : main;
  const t = q.data?.treaty?.[0];
  const actions = useAll(
    (d, offset, limit) =>
      suffix
        ? run<G.GetTreatyPartitionActionsApiResponse>(d, api.endpoints.getTreatyPartitionActions.initiate({ congress, treatyNumber: number, treatySuffix: suffix, offset, limit }, sub0))
        : run<G.GetTreatyActionsApiResponse>(d, api.endpoints.getTreatyActions.initiate({ congress, treatyNumber: number, offset, limit }, sub0)),
    (r) => r.actions,
    [congress, number, suffix],
    !!t?.actions?.count,
  );
  const committees = G.useGetTreatyCommitteesQuery({ congress, treatyNumber: number }, { skip: !t });
  const refs = useMemo(() => senateVoteRefs(actions.data || [], t?.congressConsidered || congress), [actions.data, t?.congressConsidered, congress]);
  const name = `Treaty Doc. ${congress}-${number}${suffix || ''}`;

  return (
    <Main q={{ ...q, data: t }} msg={`Loading ${name}…`} notFound="Treaty not found.">
      {(t) => {
        const short = t.titles?.find((x) => /short/i.test(String(x.titleType)))?.title;
        const formal = t.titles?.find((x) => /formal/i.test(String(x.titleType)))?.title;
        return (
          <>
            <BrowseCrumbs col="treaties" congress={congress} tail={name} />
            <Stack>
              <DetailHead
                kicker={`${name} · ${ordinal(congress)} Congress`}
                title={short || formal || t.topic || name}
                facts={
                  <>
                    {t.inForceDate && (
                      <span>
                        Status <Pill tone="law">In force</Pill>
                      </span>
                    )}
                    <Fact name="Topic">{t.topic}</Fact>
                    <Fact name="Transmitted">{day(t.transmittedDate)}</Fact>
                    <Fact name="Countries">{(t.countriesParties || []).map((x) => x.name).join(', ')}</Fact>
                    <Fact name="In force">{day(t.inForceDate)}</Fact>
                    {t.congressConsidered && <Fact name="Considered in">{`${ordinal(t.congressConsidered)} Congress`}</Fact>}
                    <Fact name="Former number">{t.oldNumberDisplayName}</Fact>
                  </>
                }
                links={<ExtLink url={`https://www.congress.gov/treaty-document/${ordinal(congress)}-congress/${number}`} />}
              />
              {formal && formal !== short && (
                <Section title="Formal title">
                  <p className="summary">{formal}</p>
                </Section>
              )}
              {t.resolutionText && (
                <Section title="Resolution of ratification">
                  <SafeHtml html={t.resolutionText} />
                </Section>
              )}
              {!!t.indexTerms?.length && (
                <Section title="Index terms">
                  <div className="flex flex-wrap gap-1.5">
                    {t.indexTerms.map((x, i) => (
                      <Pill key={i}>{x.name}</Pill>
                    ))}
                  </div>
                </Section>
              )}
              {!!t.relatedDocs?.length && (
                <Section title="Related documents">
                  <Grid>
                    {t.relatedDocs.map((d, i) => (
                      <LinkCard key={i} href={apiHref(d.url)} name={d.citation || d.name || 'Document'} sub={(d as { title?: string }).title} />
                    ))}
                  </Grid>
                </Section>
              )}
              {actions.loading ? (
                <Section title="Votes">
                  <Loading />
                </Section>
              ) : (
                refs.length > 0 && (
                  <Section title="Votes">
                    <VoteList refs={refs} />
                  </Section>
                )
              )}
              {!!committees.data?.treatyCommittees?.length && (
                <Section title="Committees">
                  <CommitteeCards list={committees.data.treatyCommittees} />
                </Section>
              )}
              {!!t.actions?.count && (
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

// ---------- committee ----------

// One page of a congress.gov sub-list with a pager. Some of these come oldest
// first with no sort option, so for those ask for the size, then page back from
// the end: newest first.
