'use client';

import { useCommunication } from '@congress/core/browse/communication';
import { Pill } from '../../ui';
import { Breadcrumbs, CopyLink, DetailHeader, DetailLayout, FactList, LinkedRecords, Panel, PanelHead, SourceCard } from '../../page';
import { Main } from './shared';
import { factItems, linkedGroups } from './recordParts';

// House and Senate communications (one view, two routes); data from
// @congress/core/browse/communication.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export function CommunicationView({ prefix, congress, type, number }: { prefix: 'house-communication' | 'senate-communication'; congress: number; type: string; number: number }) {
  const { q, m } = useCommunication({ prefix, congress, type, number });
  return (
    <Main q={{ ...q, data: m }} msg="Loading communication…" notFound="Communication not found.">
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader size="md" eyebrow={m.eyebrow} status={m.rulemaking && <Pill>Rulemaking</Pill>} title={m.title} actions={<CopyLink />} />
          <FactList facts={factItems(m.facts)} />
          <DetailLayout
            aside={
              <>
                <LinkedRecords groups={linkedGroups(m.linked)} />
                <SourceCard apiPath={m.apiPath} />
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
                <p className="m-0 text-control text-muted">{m.noAbstract}</p>
              </Panel>
            )}
          </DetailLayout>
        </>
      )}
    </Main>
  );
}
