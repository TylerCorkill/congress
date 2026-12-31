'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment } from 'react';
import {
  committeeSubList,
  NO_DOCUMENTS,
  NO_RECORD_TEXT,
  NO_VIDEO,
  useCommittee,
  useHearing,
  useMeeting,
  useOtherPrints,
  usePrint,
  useReport,
  type CommitteeTab,
  type GlanceFact,
  type Witness,
} from '@congress/core/browse/committees';
import type { ReadLink } from '@congress/core/browse/committeeSentences';
import type { Chamber, RecordGroup, RecordLink } from '@congress/core/browse/details';
import type { MeetingChamber } from '@congress/core/routeParams';
import { toError } from '@congress/core/fetching';
import { Pill } from '../../ui';
import { AsideCard, Breadcrumbs, CopyLink, DetailHeader, DetailLayout, LinkedRecords, OpenOn, Panel, SourceCard, StatTiles } from '../../page';
import {
  Button,
  DetailLayout as RecordLayout,
  FactList as RecordFacts,
  Frame,
  LinkButton,
  Notice,
  RecordHero,
  RecordList,
  RecordSection,
  Tab,
  TabList,
  TabPanel,
  Tabs,
} from '@congress/ui';
import { VoteBody } from '../../views/votes/parts';
import { Main, SubList } from './shared';
import { linkedGroups, NothingPublished } from './recordParts';

// Committees section detail pages: committees, reports, prints, meetings, hearings. Their
// data is @congress/core/browse/committees.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

export function CommitteeView({ chamber, code, tab: tabParam, offset }: { chamber: Chamber; code: string; tab: string; offset: number }) {
  const router = useRouter();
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
                <Tabs selectedKey={tab} onSelectionChange={(k) => router.push(hrefFor(String(k)), { scroll: false })}>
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
  return <SubList oldestFirst={s.oldestFirst} cfg={s.cfg} offset={offset} hrefFor={(o) => hrefFor(tab, o)} deps={s.deps} refresh={s.refresh} empty="Nothing here." fetchPage={s.fetchPage} />;
}

// ---------- the redrawn record pages ----------
// The title band (a direct child of <main>), sections beside their frames, the source last.

const underlined = 'underline underline-offset-4';

/** "At a glance", from a page hook's `glance`. */
function GlanceFrame({ facts }: { facts: GlanceFact[] }) {
  if (!facts.length) return null;
  return (
    <Frame title="At a glance">
      <RecordFacts
        facts={facts.map((f) => ({
          label: f.label,
          value: f.links
            ? f.links.map((l, i) => (
                <Fragment key={i}>
                  {i > 0 && ', '}
                  {l.href ? (
                    <Link href={l.href} className={underlined}>
                      {l.label}
                    </Link>
                  ) : (
                    l.label
                  )}
                </Fragment>
              ))
            : f.value,
        }))}
      />
    </Frame>
  );
}

/** A frame of links: each with its own words under it, or a heading over each group. */
function LinksFrame({ title, groups }: { title: string; groups: { heading?: string; items: { key: string; label: string; href?: string | null; sub?: string | null }[] }[] }) {
  const shown = groups.filter((g) => g.items.length);
  if (!shown.length) return null;
  return (
    <Frame title={title}>
      {shown.map((g, i) => (
        <div key={g.heading ?? i} className="border-t border-line py-3">
          {g.heading && <h3 className="m-0 pb-1 font-sans text-small font-normal text-muted">{g.heading}</h3>}
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0 text-body wrap-anywhere">
            {g.items.map((it) => (
              <li key={it.key}>
                {it.href ? (
                  <Link href={it.href} className={underlined}>
                    {it.label}
                  </Link>
                ) : (
                  it.label
                )}
                {it.sub && <span className="block text-muted">{it.sub}</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Frame>
  );
}

const linkGroups = (groups: RecordGroup[]) =>
  groups.map((g) => ({ heading: g.section, items: g.items.map((x, i) => ({ key: `${i}-${x.label}`, label: x.label, href: x.href, sub: x.sub })) }));

// "Read it": nothing while loading; a failed request is not "none published".
function ReadIt({ title = 'Read it', links, text }: { title?: string; links: ReadLink[]; text?: { isLoading: boolean; error?: unknown; refetch: () => unknown } }) {
  if (text?.isLoading) return null;
  return (
    <RecordSection title={title}>
      {text?.error ? (
        <Notice urgent title="The text can’t be shown" action={<Button onPress={() => void text.refetch()}>Try again</Button>}>
          {toError(text.error).message}
        </Notice>
      ) : links.length ? (
        <div className="flex flex-wrap gap-3">
          {links.map((l, i) => (
            <LinkButton key={`${l.label}-${l.url}`} variant={i ? 'secondary' : 'primary'} href={l.url} target="_blank" rel="noopener">
              {l.label}
            </LinkButton>
          ))}
        </div>
      ) : (
        <p className="m-0 text-muted">{NO_RECORD_TEXT}</p>
      )}
    </RecordSection>
  );
}

const SiteLink = ({ url }: { url: string }) => (
  <LinkButton href={url} target="_blank" rel="noopener">
    Open on congress.gov
  </LinkButton>
);

export function ReportView({ congress, type, number }: { congress: number; type: 'hrpt' | 'srpt' | 'erpt'; number: number }) {
  const { q, m, covers, text, readLinks } = useReport({ congress, type, number });
  return (
    <Main q={{ ...q, data: m }} msg="Loading report…" notFound="Report not found.">
      {(m) => (
        <>
          <RecordHero
            number={m.bandLabel}
            title={m.heading}
            status={m.sentence || undefined}
            actions={
              <>
                <CopyLink />
                <SiteLink url={m.site} />
              </>
            }
          />
          <VoteBody>
            <RecordLayout
              aside={
                <>
                  <GlanceFrame facts={m.glance} />
                  <LinksFrame title="What it covers" groups={[{ items: covers.map((c) => ({ key: c.key, label: c.label, href: c.href, sub: c.title })) }]} />
                </>
              }
            >
              <ReadIt links={readLinks} text={text} />
              {m.parts.length > 0 && (
                <RecordSection title="Parts">
                  <ul className="m-0 list-none border-b border-line p-0">
                    {m.parts.map((p) => (
                      <li key={p.key} className="flex flex-col gap-0.5 border-t border-line py-4 wrap-anywhere">
                        <span className="font-serif text-item">{p.label}</span>
                        {p.committees.map((c) =>
                          c.href ? (
                            <Link key={c.label} href={c.href} className={`${underlined} self-start`}>
                              {c.label}
                            </Link>
                          ) : (
                            <span key={c.label}>{c.label}</span>
                          ),
                        )}
                        {p.date && <span className="text-muted">{p.date}</span>}
                      </li>
                    ))}
                  </ul>
                </RecordSection>
              )}
            </RecordLayout>
            <SourceCard apiPath={m.apiPath} />
          </VoteBody>
        </>
      )}
    </Main>
  );
}

// Up to six other prints of this Congress; left out until all are in.
function OtherPrints({ congress, jacket }: { congress: number; jacket: number }) {
  const prints = useOtherPrints({ congress, jacket });
  if (!prints.length) return null;
  return (
    <RecordSection title="Other prints">
      <RecordList records={prints.map((p) => ({ key: p.key, href: p.href, number: p.number, title: p.title || 'Committee print', meta: p.meta }))} />
    </RecordSection>
  );
}

export function PrintView({ congress, chamber, jacket }: { congress: number; chamber: Chamber; jacket: number }) {
  const { q, m, text, readLinks } = usePrint({ congress, chamber, jacket });
  return (
    <Main q={{ ...q, data: m }} msg="Loading committee print…" notFound="Committee print not found.">
      {(m) => (
        <>
          <RecordHero number={m.bandLabel} title={m.heading} status={m.sentence || undefined} actions={<CopyLink />} />
          <VoteBody>
            <RecordLayout
              aside={
                <>
                  <GlanceFrame facts={m.glance} />
                  <LinksFrame title="Related" groups={linkGroups(m.linked)} />
                </>
              }
            >
              <ReadIt links={readLinks} text={text} />
              <OtherPrints congress={congress} jacket={jacket} />
            </RecordLayout>
            <SourceCard apiPath={m.apiPath} />
          </VoteBody>
        </>
      )}
    </Main>
  );
}

// ---------- committee meeting & hearing ----------

function Witnesses({ list }: { list: Witness[] }) {
  if (!list.length) return null;
  return (
    <RecordSection title="Witnesses">
      <ul className="m-0 list-none border-b border-line p-0">
        {list.map((w, i) => (
          <li key={i} className="border-t border-line py-4 wrap-anywhere">
            <span className="block font-serif text-item">{w.name}</span>
            {w.role && <span className="block text-muted">{w.role}</span>}
          </li>
        ))}
      </ul>
    </RecordSection>
  );
}

const plainLinks = (links: RecordLink[]) => links.map((l) => ({ key: l.label, label: l.label, href: l.href }));

export function MeetingView({ congress, chamber, id }: { congress: number; chamber: MeetingChamber; id: string }) {
  const { q, m } = useMeeting({ congress, chamber, id });
  return (
    <Main q={{ ...q, data: m }} msg="Loading meeting…" notFound="Meeting not found.">
      {(m) => (
        <>
          <RecordHero
            number={m.bandLabel}
            title={m.heading}
            status={m.sentence || undefined}
            actions={
              <>
                <CopyLink />
                <SiteLink url={m.site} />
              </>
            }
          />
          <VoteBody>
            <RecordLayout
              aside={
                <>
                  <GlanceFrame facts={m.glance} />
                  <LinksFrame title="Related" groups={[...linkGroups(m.linked), { items: plainLinks(m.moreLinks) }]} />
                </>
              }
            >
              <Witnesses list={m.witnesses} />
              <RecordSection title="Documents">
                {m.docs.length ? (
                  <ul className="m-0 list-none border-b border-line p-0">
                    {m.docs.map((d, i) => (
                      <li key={i} className="border-t border-line py-3 wrap-anywhere">
                        <a href={d.url} target="_blank" rel="noopener" className={`${underlined} inline-flex min-h-11 items-center font-serif text-item`}>
                          {d.label || 'Document'}
                        </a>
                        {d.sub && <span className="block text-muted">{d.sub}</span>}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="m-0 text-muted">{NO_DOCUMENTS}</p>
                )}
              </RecordSection>
              <RecordSection title="Video">
                {m.videos.length ? (
                  <div className="flex flex-wrap gap-3">
                    {m.videos.map((v, i) => (
                      <LinkButton key={i} href={v.url} target="_blank" rel="noopener">
                        {v.label}
                      </LinkButton>
                    ))}
                  </div>
                ) : (
                  <p className="m-0 text-muted">{NO_VIDEO}</p>
                )}
              </RecordSection>
            </RecordLayout>
            <SourceCard apiPath={m.apiPath} />
          </VoteBody>
        </>
      )}
    </Main>
  );
}

export function HearingView({ congress, chamber, jacket }: { congress: number; chamber: Chamber; jacket: number }) {
  const { q, m, witnessesFailed } = useHearing({ congress, chamber, jacket });
  return (
    <Main q={{ ...q, data: m }} msg="Loading hearing…" notFound="Hearing not found.">
      {(m) => (
        <>
          <RecordHero number={m.bandLabel} title={m.heading} status={m.sentence || undefined} actions={<CopyLink />} />
          <VoteBody>
            <RecordLayout
              aside={
                <>
                  <GlanceFrame facts={m.glance} />
                  <LinksFrame title="Related" groups={[...linkGroups(m.linked.filter((g) => g.section === 'Meeting')), { items: plainLinks(m.moreLinks) }]} />
                </>
              }
            >
              <ReadIt title="Read the transcript" links={m.readLinks} />
              {witnessesFailed ? (
                <RecordSection title="Witnesses">
                  <Notice urgent title="The witnesses can’t be shown" action={<Button onPress={witnessesFailed.retry}>Try again</Button>}>
                    {toError(witnessesFailed.error).message}
                  </Notice>
                </RecordSection>
              ) : (
                <Witnesses list={m.witnesses} />
              )}
            </RecordLayout>
            <SourceCard apiPath={m.apiPath} />
          </VoteBody>
        </>
      )}
    </Main>
  );
}
