'use client';

import Link from 'next/link';
import { COMM_WORDS, useCommunication } from '@congress/core/browse/communication';
import { DetailLayout, RecordHero, RecordList, RecordSection, Frame } from '@congress/ui';
import { VoteBody } from '../../views/votes/parts';
import { Main } from './shared';
import { GlanceFrame, HeroActions, PageEnd } from './pageParts';

// House and Senate communications (one view, two routes), a record page over `page`,
// `sameDay` and `record` of @congress/core/browse/communication.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

const link = 'underline underline-offset-4';

export function CommunicationView({ prefix, congress, type, number }: { prefix: 'house-communication' | 'senate-communication'; congress: number; type: string; number: number }) {
  const { q, m, page, sameDay, record } = useCommunication({ prefix, congress, type, number });
  return (
    <Main q={{ ...q, data: page && m && { page, m } }} msg="Loading communication…" notFound="Communication not found.">
      {({ page, m }) => (
        <>
          <RecordHero number={page.number} title={page.title} status={page.status} actions={<HeroActions />} />
          <VoteBody>
            <DetailLayout
              aside={
                <>
                  <GlanceFrame facts={page.facts} />
                  {record && (
                    <Frame title={COMM_WORDS.record}>
                      <p className="m-0 text-center">
                        <Link href={record.href} className={`inline-flex min-h-11 items-center ${link}`}>
                          {record.label}
                        </Link>
                      </p>
                    </Frame>
                  )}
                </>
              }
            >
              <RecordSection title={COMM_WORDS.text}>
                {page.text ? <p className="m-0 max-w-[38em] font-serif text-reading wrap-anywhere">{page.text}</p> : <p className="m-0 text-muted">{page.noText}</p>}
              </RecordSection>
              {page.requirements.length > 0 && (
                <RecordSection title={COMM_WORDS.requirement}>
                  <ul className="m-0 flex list-none flex-col gap-2 p-0">
                    {page.requirements.map((r) => (
                      <li key={r.href}>
                        <Link href={r.href} className={`inline-flex min-h-11 items-center ${link}`}>
                          {r.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </RecordSection>
              )}
              {page.documents.length > 0 && (
                <RecordSection title={COMM_WORDS.documents}>
                  <ul className="m-0 flex list-none flex-col gap-2 p-0 wrap-anywhere">
                    {page.documents.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </RecordSection>
              )}
              {sameDay.length > 0 && (
                <RecordSection title={COMM_WORDS.sameDay}>
                  <RecordList records={sameDay} />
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
