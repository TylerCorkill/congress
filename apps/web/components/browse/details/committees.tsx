'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
  type Witness,
} from '@congress/core/browse/committees';
import { useTrack } from '@congress/core/analytics';
import { committeePast } from '@congress/core/browse/details';
import type { ReadLink } from '@congress/core/browse/committeeSentences';
import type { Chamber, RecordLink } from '@congress/core/browse/details';
import type { MeetingChamber } from '@congress/core/routeParams';
import { toError } from '@congress/core/fetching';
import { CopyLink, SourceCard } from '../../page';
import {
  Button,
  DetailLayout,
  LinkButton,
  Notice,
  RecordHero,
  RecordList,
  Section,
  StatTiles,
  Tab,
  TabList,
  TabPanel,
  Tabs,
} from '@congress/ui';
import { VoteBody } from '../../views/votes/parts';
import { Held } from '../../keepFocus';
import { Part } from '../../refreshFailed';
import { Main, SubList } from './shared';
import { GlanceFrame, linkGroups, LinksFrame } from './pageParts';

// Committees section detail pages: committees, reports, prints, meetings, hearings. Their
// data is @congress/core/browse/committees.
// Routes mirror the congress.gov API path (app/nomination/[congress]/[id], ...), so apiHref() links straight here.

const underlined = 'underline underline-offset-4';

export function CommitteeView({ chamber, code, tab: tabParam, offset }: { chamber: Chamber; code: string; tab: string; offset: number }) {
  const router = useRouter();
  const track = useTrack();
  const { q, m, hrefFor, empty } = useCommittee({ chamber, code, tab: tabParam });
  return (
    <Main q={{ ...q, data: m }} msg="Loading committee…" notFound="Committee not found.">
      {(m) => (
        <>
          <RecordHero
            number={m.bandLabel}
            title={m.title}
            status={m.sentence || undefined}
            actions={
              <>
                {m.parent && (
                  <Link href={m.parent.href} className={`inline-flex min-h-11 items-center text-on-masthead wrap-anywhere ${underlined}`}>
                    Parent committee: {m.parent.label}
                  </Link>
                )}
                <CopyLink />
              </>
            }
          />
          <VoteBody>
            <StatTiles items={m.counts.map((c) => ({ label: c.label, value: c.count, href: `${hrefFor(c.key)}#activity` }))} />
            <DetailLayout
              aside={
                <>
                  <GlanceFrame
                    facts={m.glance.map((f) => {
                      // The committee's own site is another host: a new tab, not the app's router.
                      const site = f.label === 'Website' ? f.links?.[0] : undefined;
                      return site
                        ? {
                            label: f.label,
                            value: (
                              <a href={site.href!} target="_blank" rel="noopener" className={`wrap-anywhere ${underlined} max-tablet:inline-flex max-tablet:min-h-11 max-tablet:items-center`}>
                                {site.label}
                              </a>
                            ),
                          }
                        : f;
                    })}
                  />
                  <LinksFrame title="Related" groups={[{ items: m.linked.filter((g) => g.section !== 'Parent committee').flatMap((g) => g.items) }]} />
                </>
              }
            >
              {m.tab ? (
                <div id="activity" className="scroll-mt-4">
                  <Section title="Before the committee">
                    <Tabs
                      selectedKey={m.tab}
                      onSelectionChange={(k) => {
                        const picked = m.tabs.find((t) => t.key === k)?.key;
                        if (picked && picked !== m.tab) track('tab', { page: 'committee', tab: picked });
                        router.push(hrefFor(String(k)), { scroll: false });
                      }}
                    >
                      <TabList aria-label="Committee records" className="px-0!">
                        {m.tabs.map((t) => (
                          <Tab key={t.key} id={t.key} count={t.count.toLocaleString()}>
                            {t.label}
                          </Tab>
                        ))}
                      </TabList>
                      {m.tabs.map((t) => (
                        <TabPanel key={t.key} id={t.key}>
                          {t.key !== 'nominations' && <p className="m-0 pt-3 text-small text-muted">{m.newestNote}</p>}
                          {m.tab === t.key && <CommitteeSubList key={t.key} tab={t.key} chamber={chamber} code={code} offset={offset} hrefFor={hrefFor} />}
                        </TabPanel>
                      ))}
                    </Tabs>
                  </Section>
                </div>
              ) : (
                <p className="m-0 text-muted">{empty}</p>
              )}
            </DetailLayout>
            {m.subcommittees.length > 0 && (
              <Section title="Subcommittees" note={m.subcommitteesNote}>
                <ul className="m-0 list-none columns-1 gap-x-12 p-0 tablet:columns-2 desktop:columns-3">
                  {m.subcommittees.map((s) => (
                    <li key={s.key} className="break-inside-avoid border-b border-line py-2.5 wrap-anywhere">
                      {s.href ? (
                        <Link href={s.href} className="block max-tablet:flex max-tablet:min-h-11 max-tablet:items-center">
                          {s.label}
                        </Link>
                      ) : (
                        s.label
                      )}
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            {m.formerNames.length > 0 && (
              <Section title="Former names">
                <ul className="m-0 list-none border-b border-line p-0">
                  {m.formerNames.map((n, i) => (
                    <li key={i} className="border-t border-line py-3 wrap-anywhere">
                      <span className="block font-serif text-item">{n.name}</span>
                      {n.dates && <span className="block text-muted">{n.dates}</span>}
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            <SourceCard apiPath={m.apiPath} />
          </VoteBody>
        </>
      )}
    </Main>
  );
}

function CommitteeSubList({ tab, chamber, code, offset, hrefFor }: { tab: CommitteeTab; chamber: Chamber; code: string; offset: number; hrefFor: (t: string, o?: number) => string }) {
  const s = committeeSubList(tab, chamber, code);
  return <SubList oldestFirst={s.oldestFirst} cfg={s.cfg} offset={offset} hrefFor={(o) => hrefFor(tab, o)} deps={s.deps} refresh={s.refresh} empty="Nothing here." past={committeePast(tab)} fetchPage={s.fetchPage} />;
}

// ---------- the redrawn record pages ----------
// The title band (a direct child of <main>), sections beside their frames, the source last.

// "Read it": nothing while loading; a failed request is not "none published".
function ReadIt({ title = 'Read it', links, text }: { title?: string; links: ReadLink[]; text?: { isLoading: boolean; error?: unknown; refetch: () => unknown } }) {
  return (
    <Held>
      {(keep) =>
        text?.isLoading ? null : (
          <Section title={title}>
            <Part state={{ loading: false, error: text?.error, data: links.length ? links : undefined }} title="The text can’t be shown" keep={keep} onRetry={text && (() => void text.refetch())}>
              {() =>
                links.length ? (
                  <div className="flex flex-wrap gap-3">
                    {links.map((l, i) => (
                      <LinkButton key={`${l.label}-${l.url}`} variant={i ? 'secondary' : 'primary'} href={l.url} target="_blank" rel="noopener">
                        {l.label}
                      </LinkButton>
                    ))}
                  </div>
                ) : (
                  <p className="m-0 text-muted">{NO_RECORD_TEXT}</p>
                )
              }
            </Part>
          </Section>
        )
      }
    </Held>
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
            <DetailLayout
              aside={
                <>
                  <GlanceFrame facts={m.glance} />
                  <LinksFrame title="What it covers" groups={[{ items: covers.map((c) => ({ key: c.key, label: c.label, href: c.href, sub: c.title })) }]} />
                </>
              }
            >
              <ReadIt links={readLinks} text={text} />
              {m.parts.length > 0 && (
                <Section title="Parts">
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
                </Section>
              )}
            </DetailLayout>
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
    <Section title="Other prints">
      <RecordList records={prints.map((p) => ({ key: p.key, href: p.href, number: p.number, title: p.title || 'Committee print', meta: p.meta, status: p.status }))} />
    </Section>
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
            <DetailLayout
              aside={
                <>
                  <GlanceFrame facts={m.glance} />
                  <LinksFrame title="Related" groups={linkGroups(m.linked)} />
                </>
              }
            >
              <ReadIt links={readLinks} text={text} />
              <OtherPrints congress={congress} jacket={jacket} />
            </DetailLayout>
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
    <Section title="Witnesses">
      <ul className="m-0 list-none border-b border-line p-0">
        {list.map((w, i) => (
          <li key={i} className="border-t border-line py-4 wrap-anywhere">
            <span className="block font-serif text-item">{w.name}</span>
            {w.role && <span className="block text-muted">{w.role}</span>}
          </li>
        ))}
      </ul>
    </Section>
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
            <DetailLayout
              aside={
                <>
                  <GlanceFrame facts={m.glance} />
                  <LinksFrame title="Related" groups={[...linkGroups(m.linked), { items: plainLinks(m.moreLinks) }]} />
                </>
              }
            >
              <Witnesses list={m.witnesses} />
              <Section title="Documents">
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
              </Section>
              <Section title="Video">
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
              </Section>
            </DetailLayout>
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
            <DetailLayout
              aside={
                <>
                  <GlanceFrame facts={m.glance} />
                  <LinksFrame title="Related" groups={[...linkGroups(m.linked.filter((g) => g.section === 'Meeting')), { items: plainLinks(m.moreLinks) }]} />
                </>
              }
            >
              <ReadIt title="Read the transcript" links={m.readLinks} />
              <Held>
                {(keep) =>
                  witnessesFailed && !witnessesFailed.kept ? (
                    <Section title="Witnesses">
                      <Notice urgent title="The witnesses can’t be shown" action={<Button onPress={keep(witnessesFailed.retry)}>Try again</Button>}>
                        {toError(witnessesFailed.error).message}
                      </Notice>
                    </Section>
                  ) : (
                    <Part state={{ loading: false, error: witnessesFailed?.error, data: m.witnesses }} keep={keep} onRetry={witnessesFailed?.retry}>
                      {() => <Witnesses list={m.witnesses} />}
                    </Part>
                  )
                }
              </Held>
            </DetailLayout>
            <SourceCard apiPath={m.apiPath} />
          </VoteBody>
        </>
      )}
    </Main>
  );
}
