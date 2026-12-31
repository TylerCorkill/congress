'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { committeeSubList, shownText, useCommittee, useHearing, useMeeting, usePrint, useReport, type CommitteeTab, type TextLink } from '@congress/core/browse/committees';
import { useTrack } from '@congress/core/analytics';
import type { Chamber } from '@congress/core/browse/details';
import { ExtLinks, Pill } from '../../ui';
import { AsideCard, Breadcrumbs, CopyLink, DetailHeader, DetailLayout, FactList, LinkedRecords, OpenOn, Panel, PanelHead, SourceCard, StatTiles } from '../../page';
import { Tab, TabList, TabPanel, Tabs } from '@congress/ui';
import { Main, SubList } from './shared';
import { factItems, linkedGroups, NothingPublished } from './recordParts';

// Committees section detail pages: committees, reports, prints, meetings, hearings. Their
// data is @congress/core/browse/committees.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export function CommitteeView({ chamber, code, tab: tabParam, offset }: { chamber: Chamber; code: string; tab: string; offset: number }) {
  const router = useRouter();
  const track = useTrack();
  const { q, m, hrefFor, oldestNote, empty } = useCommittee({ chamber, code, tab: tabParam });
  return (
    <Main q={{ ...q, data: m }} msg="Loading committee…" notFound="Committee not found.">
      {({ tabs, tab, about, ...m }) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader
            eyebrow={m.eyebrow}
            status={m.former && <Pill tone="bad">Former committee</Pill>}
            title={m.title}
            sub={
              m.parent && (
                <>
                  Subcommittee of <Link href={m.parent.href}>{m.parent.label}</Link>
                </>
              )
            }
            actions={
              <>
                <OpenOn url={m.website} label="Committee website" />
                <CopyLink />
              </>
            }
          />
          <DetailLayout
            aside={
              <>
                {m.subcommittees.length > 0 && (
                  <AsideCard title="Subcommittees">
                    {m.subcommittees.map((s) =>
                      s.href ? (
                        <Link key={s.key} href={s.href} className="flex min-h-11 items-center md:min-h-0 md:py-1">
                          {s.label}
                        </Link>
                      ) : (
                        <span key={s.key}>{s.label}</span>
                      ),
                    )}
                  </AsideCard>
                )}
                {(about.established || about.authority || about.formerNames.length > 0) && (
                  <AsideCard title="About">
                    {about.established && (
                      <span>
                        <span className="text-muted">Established</span> {about.established}
                      </span>
                    )}
                    {about.authority && (
                      <span>
                        <span className="text-muted">Authority</span> {about.authority}
                      </span>
                    )}
                    {about.formerNames.length > 0 && (
                      <>
                        <span className="text-muted">Former names</span>
                        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                          {about.formerNames.map((h, i) => (
                            <li key={i}>
                              {h.name}
                              <span className="block text-small text-muted">{h.dates}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </AsideCard>
                )}
                <LinkedRecords groups={linkedGroups(m.linked)} />
                <SourceCard apiPath={m.apiPath} />
              </>
            }
          >
            {tabs.length > 0 && <StatTiles tiles={tabs.map((t) => ({ n: t.count.toLocaleString(), label: t.label, href: `${hrefFor(t.key)}#activity` }))} />}
            {tab ? (
              <Panel padded={false} id="activity" className="overflow-hidden">
                <Tabs
                  selectedKey={tab}
                  onSelectionChange={(k) => {
                    const picked = tabs.find((t) => t.key === k)?.key;
                    if (picked && picked !== tab) track('tab', { page: 'committee', tab: picked });
                    router.push(hrefFor(String(k)), { scroll: false });
                  }}
                >
                  <TabList aria-label="Committee records">
                    {tabs.map((t) => (
                      <Tab key={t.key} id={t.key} count={t.count.toLocaleString()}>
                        {t.label}
                      </Tab>
                    ))}
                  </TabList>
                  {tabs.map((t) => (
                    <TabPanel key={t.key} id={t.key} className="px-1 pb-3 md:px-2">
                      {tab !== 'nominations' && <p className="m-0 px-4 pt-3 text-small text-muted">{oldestNote}</p>}
                      {tab === t.key && <CommitteeSubList key={tab} tab={tab} chamber={chamber} code={code} offset={offset} hrefFor={hrefFor} />}
                    </TabPanel>
                  ))}
                </Tabs>
              </Panel>
            ) : (
              <NothingPublished what={empty} />
            )}
          </DetailLayout>
        </>
      )}
    </Main>
  );
}

function CommitteeSubList({ tab, chamber, code, offset, hrefFor }: { tab: CommitteeTab; chamber: Chamber; code: string; offset: number; hrefFor: (t: string, o?: number) => string }) {
  const s = committeeSubList(tab, chamber, code);
  return <SubList oldestFirst={s.oldestFirst} cfg={s.cfg} offset={offset} hrefFor={(o) => hrefFor(tab, o)} deps={s.deps} empty="Nothing here." fetchPage={s.fetchPage} />;
}

// ---------- committee report & print ----------

function TextPanel({ title = 'Text', list, loading }: { title?: string; list: TextLink[]; loading?: boolean }) {
  const shown = shownText(list);
  if (loading) return null;
  if (!shown.length) return <NothingPublished what="No text has been published for this record yet." />;
  return (
    <Panel className="flex flex-col gap-3.5">
      <PanelHead title={title} blurb="Opens on govinfo or congress.gov" />
      <ExtLinks list={shown} />
    </Panel>
  );
}

export function ReportView({ congress, type, number }: { congress: number; type: 'hrpt' | 'srpt' | 'erpt'; number: number }) {
  const { q, m, text, textList } = useReport({ congress, type, number });
  return (
    <Main q={{ ...q, data: m }} msg="Loading report…" notFound="Report not found.">
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader
            eyebrow={m.eyebrow}
            status={m.conference && <Pill tone="passed">Conference report</Pill>}
            title={m.title}
            size="md"
            actions={
              <>
                <OpenOn url={m.site} />
                <CopyLink />
              </>
            }
          />
          <FactList facts={factItems(m.facts)} />
          <DetailLayout
            aside={
              <>
                <LinkedRecords groups={linkedGroups(m.linked)} />
                <SourceCard apiPath={m.apiPath} />
              </>
            }
          >
            <TextPanel loading={text.isLoading} list={textList} />
          </DetailLayout>
        </>
      )}
    </Main>
  );
}

export function PrintView({ congress, chamber, jacket }: { congress: number; chamber: Chamber; jacket: number }) {
  const { q, m, text, textList } = usePrint({ congress, chamber, jacket });
  return (
    <Main q={{ ...q, data: m }} msg="Loading committee print…" notFound="Committee print not found.">
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader eyebrow={m.eyebrow} title={m.title} size="md" actions={<CopyLink />} />
          <FactList facts={factItems(m.facts)} />
          <DetailLayout
            aside={
              <>
                <LinkedRecords groups={linkedGroups(m.linked)} />
                <SourceCard apiPath={m.apiPath} />
              </>
            }
          >
            <TextPanel loading={text.isLoading} list={textList} />
          </DetailLayout>
        </>
      )}
    </Main>
  );
}

// ---------- committee meeting & hearing ----------

export function MeetingView({ congress, chamber, id }: { congress: number; chamber: Chamber; id: string }) {
  const { q, m } = useMeeting({ congress, chamber, id });
  return (
    <Main q={{ ...q, data: m }} msg="Loading meeting…" notFound="Meeting not found.">
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader
            eyebrow={m.eyebrow}
            status={m.status && <Pill tone={m.status.tone}>{m.status.label}</Pill>}
            title={m.title}
            size="md"
            actions={
              <>
                <OpenOn url={m.site} />
                <CopyLink />
              </>
            }
          />
          <FactList facts={factItems(m.facts)} />
          <DetailLayout
            aside={
              <>
                <LinkedRecords groups={linkedGroups(m.linked)} />
                <SourceCard apiPath={m.apiPath} />
              </>
            }
          >
            {m.videos.length > 0 && (
              <Panel className="flex flex-col gap-3.5">
                <PanelHead title="Video" />
                <ExtLinks list={m.videos} />
              </Panel>
            )}
            {m.witnesses.length > 0 && (
              <Panel padded={false} className="overflow-hidden">
                <div className="border-b border-line px-5 py-3.5">
                  <PanelHead title="Witnesses" blurb={m.witnesses.length.toLocaleString()} />
                </div>
                <ul className="m-0 list-none p-0">
                  {m.witnesses.map((w, i) => (
                    <li key={i} className="grid gap-x-4 gap-y-0.5 border-t border-line px-5 py-3 text-control first:border-t-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                      <span className="font-semibold">{w.name}</span>
                      <span className="text-muted">{w.role}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
            {m.docs.length > 0 && (
              <Panel padded={false} className="overflow-hidden">
                <div className="border-b border-line px-5 py-3.5">
                  <PanelHead title="Documents" blurb={m.docs.length.toLocaleString()} />
                </div>
                <ul className="m-0 list-none p-0">
                  {m.docs.map((d, i) => (
                    <li key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-t border-line px-5 py-3 text-control first:border-t-0">
                      <a href={d.url} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center md:min-h-0">
                        {d.label || 'Document'} ↗
                      </a>
                      <span className="text-small text-muted">{d.sub}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
            {!m.hasMain && <NothingPublished />}
          </DetailLayout>
        </>
      )}
    </Main>
  );
}

export function HearingView({ congress, chamber, jacket }: { congress: number; chamber: Chamber; jacket: number }) {
  const { q, m } = useHearing({ congress, chamber, jacket });
  return (
    <Main q={{ ...q, data: m }} msg="Loading hearing…" notFound="Hearing not found.">
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader eyebrow={m.eyebrow} title={m.title} size="md" actions={<CopyLink />} />
          <FactList facts={factItems(m.facts)} />
          <DetailLayout
            aside={
              <>
                <LinkedRecords groups={linkedGroups(m.linked)} />
                <SourceCard apiPath={m.apiPath} />
              </>
            }
          >
            <TextPanel title="Transcript" list={m.transcript} />
          </DetailLayout>
        </>
      )}
    </Main>
  );
}
