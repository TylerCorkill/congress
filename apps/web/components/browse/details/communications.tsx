'use client';

import * as G from '@congress/api/generated';
import { clip, day, join } from '@congress/core/format';
import { apiHref } from '@congress/core/routes';
import { Pill } from '../../ui';
import { Breadcrumbs, CopyLink, DetailHeader, DetailLayout, FactList, LinkedRecords, Panel, PanelHead, SourceCard } from '../../page';
import { collectionCrumbs, Main } from './shared';

// House and Senate communications (one view, two routes). Senate ones sit under Senate /
// Communications, House ones under Record / House comms.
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
        const rulemaking = String(m.isRulemaking) === 'True' || m.isRulemaking === true;
        return (
          <>
            <Breadcrumbs items={collectionCrumbs(isHouse ? 'house-communications' : 'senate-communications', congress, `${code} ${number}`)} />
            <DetailHeader
              size="md"
              eyebrow={join(`${code} ${number}`, m.communicationType?.name, m.chamber)}
              status={rulemaking && <Pill>Rulemaking</Pill>}
              title={m.reportNature || clip(m.abstract, 180) || `${code} ${number}`}
              actions={<CopyLink />}
            />
            <FactList
              facts={[
                { k: 'From', v: join(m.submittingOfficial, m.submittingAgency) },
                { k: 'Received', v: day(m.congressionalRecordDate) },
                { k: 'Referred', v: day(m.committees?.find((c) => c.referralDate)?.referralDate) },
                { k: 'Legal authority', v: m.legalAuthority },
              ]}
            />
            <DetailLayout
              aside={
                <>
                  <LinkedRecords
                    groups={[
                      {
                        section: 'Referred to',
                        items: (m.committees || []).map((c) => ({ label: join(c.name || String(c.systemCode || '').toUpperCase(), c.chamber, c.referralDate && day(c.referralDate)), href: apiHref(c.url) })),
                      },
                      { section: 'Reporting requirement', items: (m.matchingRequirements || []).map((r) => ({ label: `Requirement ${r.number}`, href: `/house-requirement/${r.number}` })) },
                      { section: 'House documents', items: (m.houseDocument || []).map((d) => ({ label: join(d.citation, d.title) })) },
                    ]}
                  />
                  <SourceCard apiPath={`${prefix}/${congress}/${type}/${number}`} />
                </>
              }
            >
              {m.abstract ? (
                <Panel className="flex flex-col gap-2.5">
                  <PanelHead title="Abstract" />
                  <p className="m-0 font-serif text-body-lg">{m.abstract}</p>
                </Panel>
              ) : (
                <Panel>
                  <p className="m-0 text-control text-muted">congress.gov has no abstract for this communication.</p>
                </Panel>
              )}
            </DetailLayout>
          </>
        );
      }}
    </Main>
  );
}
