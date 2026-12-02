'use client';

import * as G from '@congress/api/generated';
import { clip, day, join, ordinal } from '@/lib/format';
import { DetailHead, Fact, Grid, LinkCard, Pill, Section, Stack } from '../../ui';
import { CommitteeCards } from '../common';
import { BrowseCrumbs, Main } from './shared';

// House and Senate communications (one view, two routes).
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

type CommDetailShape = {
  communicationType?: { code?: string; name?: string };
  chamber?: string;
  reportNature?: string;
  abstract?: string;
  submittingOfficial?: string;
  submittingAgency?: string;
  congressionalRecordDate?: string;
  legalAuthority?: string;
  isRulemaking?: string | boolean;
  committees?: { name?: string; url?: string; systemCode?: string; referralDate?: string; chamber?: string }[];
  matchingRequirements?: { number?: number | string }[];
  houseDocument?: { citation?: string; title?: string }[];
};

export function CommunicationView({ prefix, congress, type, number }: { prefix: 'house-communication' | 'senate-communication'; congress: number; type: string; number: number }) {
  const isHouse = prefix === 'house-communication';
  const hq = G.useGetHouseCommunicationsByCongressTypeAndNumberQuery({ congress, communicationType: type as 'ec', communicationNumber: number }, { skip: !isHouse });
  const sq = G.useGetSenateCommunicationByCongressTypeAndNumberQuery({ congress, communicationType: type as 'ec', communicationNumber: number }, { skip: isHouse });
  const q = isHouse ? hq : sq;
  const m = (isHouse ? hq.data?.houseCommunication : sq.data?.senateCommunication) as CommDetailShape | undefined;
  return (
    <Main q={{ ...q, data: m }} msg="Loading communication…" notFound="Communication not found.">
      {(m) => {
        const code = m.communicationType?.code || type.toUpperCase();
        return (
          <>
            <BrowseCrumbs col={isHouse ? 'house-communications' : 'senate-communications'} congress={congress} tail={`${code} ${number}`} />
            <Stack>
              <DetailHead
                kicker={`${code} ${number} · ${m.communicationType?.name || ''} · ${m.chamber} · ${ordinal(congress)} Congress`}
                title={m.reportNature || clip(m.abstract, 180) || `${code} ${number}`}
                facts={
                  <>
                    <Fact name="From">{join(m.submittingOfficial, m.submittingAgency)}</Fact>
                    <Fact name="Received">{day(m.congressionalRecordDate)}</Fact>
                    <Fact name="Legal authority">{m.legalAuthority}</Fact>
                    {String(m.isRulemaking) === 'True' && (
                      <span>
                        <Pill>Rulemaking</Pill>
                      </span>
                    )}
                  </>
                }
              />
              {m.abstract && (
                <Section title="Abstract">
                  <p className="summary">{m.abstract}</p>
                </Section>
              )}
              {!!m.committees?.length && (
                <Section title="Referred to">
                  <CommitteeCards list={m.committees} />
                </Section>
              )}
              {!!m.matchingRequirements?.length && (
                <Section title="Reporting requirement">
                  <Grid>
                    {m.matchingRequirements.map((r) => (
                      <LinkCard key={String(r.number)} href={`/house-requirement/${r.number}`} name={`Requirement ${r.number}`} />
                    ))}
                  </Grid>
                </Section>
              )}
              {!!m.houseDocument?.length && (
                <Section title="House documents">
                  <Grid>
                    {m.houseDocument.map((d, i) => (
                      <LinkCard key={i} name={d.citation} sub={d.title} />
                    ))}
                  </Grid>
                </Section>
              )}
            </Stack>
          </>
        );
      }}
    </Main>
  );
}
