import { Pressable, View } from 'react-native';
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
import { committeePast } from '@congress/core/browse/details';
import type { ReadLink } from '@congress/core/browse/committeeSentences';
import type { Chamber, RecordLink } from '@congress/core/browse/details';
import { toError } from '@congress/core/fetching';
import { splitColumns } from '@congress/core/memberList';
import { useNavigator } from '@congress/core/nav';
import type { MeetingChamber } from '@congress/core/routeParams';
import { Button, DetailLayout as RecordLayout, LinkButton, Notice, RecordHero, RecordList, RecordSection, StatTiles, Tab, TabList, TabPanel, Tabs } from '@congress/ui';
import { MIN_TOUCH, Text, useFocusRing, useLargeText, useTheme } from '@congress/ui/native';
import { openExternal } from '~/components/common';
import { FrameLink } from '../bill/frames';
import { ScreenScroll, SourceCard as Source, useOpen } from '../kit';
import { VoteBody } from '../votes/RollCallScreens';
import { GlanceFrame, HeroActions, linkGroups, LinksFrame, Main as RecordMain } from './pageParts';
import { SubList } from './rows';
import { Part } from '../refreshFailed';

// The Committees section's detail screens (web: components/browse/details/committees.tsx).

// /committee/{chamber}/{code}?tab=&offset=
export function CommitteeScreen({ chamber, code, tab: tabParam, offset }: { chamber: Chamber; code: string; tab: string; offset: number }) {
  const v = useCommittee({ chamber, code, tab: tabParam });
  const nav = useNavigator();
  const title = code.toUpperCase();
  return (
    <RecordMain q={{ ...v.q, data: v.m }} msg="Loading committee…" notFound="Committee not found." header={title} refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <ScreenScroll
          title={title}
          refreshing={v.refreshing}
          onRefresh={v.refresh}
          band={<RecordHero number={m.bandLabel} title={m.title} status={m.sentence} actions={m.parent && <ParentLink {...m.parent} />} />}
        >
          <VoteBody>
            {/* A tile and a tab change the list in place: one Back leaves the committee. */}
            <StatTiles items={m.counts.map((c) => ({ label: c.label, value: c.count, href: v.hrefFor(c.key) }))} routerOptions={{ scroll: false }} />
            <RecordLayout
              aside={
                <>
                  <GlanceFrame
                    facts={m.glance.map((f) => {
                      // The committee's own site opens outside the app.
                      const site = f.label === 'Website' ? f.links?.[0] : undefined;
                      return site ? { label: f.label, value: <FrameLink text={site.label} onPress={() => openExternal(site.href!)} external /> } : f;
                    })}
                  />
                  <LinksFrame title="Related" groups={[{ items: m.linked.filter((g) => g.section !== 'Parent committee').flatMap((g) => g.items) }]} />
                </>
              }
            >
              {m.tab ? (
                <RecordSection title="Before the committee">
                  <Tabs selectedKey={m.tab} onSelectionChange={(k) => nav.push(v.hrefFor(String(k)), { scroll: false })}>
                    <TabList aria-label="Committee records" style={{ marginHorizontal: -8 }}>
                      {m.tabs.map((x) => (
                        <Tab key={x.key} id={x.key} count={x.count.toLocaleString()}>
                          {x.label}
                        </Tab>
                      ))}
                    </TabList>
                    {m.tabs.map((x) => (
                      <TabPanel key={x.key} id={x.key}>
                        {m.tab === x.key && (
                          <View style={{ gap: 8, paddingTop: 12 }}>
                            {x.key !== 'nominations' && (
                              <Text token="small" tone="muted">
                                {m.newestNote}
                              </Text>
                            )}
                            <CommitteeSubList key={x.key} tab={x.key} chamber={chamber} code={code} offset={offset} n={v.n} hrefFor={v.hrefFor} />
                          </View>
                        )}
                      </TabPanel>
                    ))}
                  </Tabs>
                </RecordSection>
              ) : (
                <Text tone="muted">{v.empty}</Text>
              )}
            </RecordLayout>
            {m.subcommittees.length > 0 && <Subcommittees list={m.subcommittees} note={m.subcommitteesNote} />}
            {m.formerNames.length > 0 && <FormerNames list={m.formerNames} />}
            <Source apiPath={m.apiPath} framed={false} />
          </VoteBody>
        </ScreenScroll>
      )}
    </RecordMain>
  );
}

// The parent committee, in the title band.
function ParentLink({ label, href }: { label: string; href: string }) {
  const open = useOpen();
  const focus = useFocusRing();
  return (
    <Pressable accessibilityRole="link" onPress={() => open(href)} {...focus.handlers} style={({ pressed }) => [{ minHeight: MIN_TOUCH, justifyContent: 'center' }, pressed && { opacity: 0.6 }, focus.ring]}>
      <Text tone="onMasthead" style={{ textDecorationLine: 'underline', textAlign: 'center' }}>
        Parent committee: {label}
      </Text>
    </Pressable>
  );
}

// One column on a phone and with large text, two from 700, three from 1100; read down.
function Subcommittees({ list, note }: { list: { key: string; label: string; href?: string | null }[]; note: string }) {
  const t = useTheme();
  const open = useOpen();
  const large = useLargeText();
  const columns = splitColumns(list, large || t.step === 'phone' ? 1 : t.step === 'tablet' ? 2 : 3);
  return (
    <RecordSection title="Subcommittees" note={note}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 48 }}>
        {columns.map((column, i) => (
          <View key={i} style={{ flex: 1 }}>
            {column.map((s) => (
              <View key={s.key} style={{ borderBottomWidth: 1, borderBottomColor: t.colors.border, paddingVertical: 2, justifyContent: 'center', minHeight: MIN_TOUCH }}>
                {s.href ? <FrameLink text={s.label} onPress={() => open(s.href!)} row /> : <Text>{s.label}</Text>}
              </View>
            ))}
          </View>
        ))}
      </View>
    </RecordSection>
  );
}

function FormerNames({ list }: { list: { name: string; dates: string }[] }) {
  const t = useTheme();
  return (
    <RecordSection title="Former names">
      <View style={{ borderBottomWidth: 1, borderBottomColor: t.colors.border }}>
        {list.map((n, i) => (
          <View key={i} style={{ borderTopWidth: 1, borderTopColor: t.colors.border, paddingVertical: 12 }}>
            <Text token="item" family="serif">
              {n.name}
            </Text>
            {n.dates ? <Text tone="muted">{n.dates}</Text> : null}
          </View>
        ))}
      </View>
    </RecordSection>
  );
}

function CommitteeSubList({ tab, chamber, code, offset, n, hrefFor }: { tab: CommitteeTab; chamber: Chamber; code: string; offset: number; n: number; hrefFor: (t: string, o?: number) => string }) {
  const s = committeeSubList(tab, chamber, code, n);
  return <SubList oldestFirst={s.oldestFirst} cfg={s.cfg} offset={offset} hrefFor={(o) => hrefFor(tab, o)} deps={s.deps} refresh={s.refresh} empty="Nothing here." past={committeePast(tab)} fetchPage={s.fetchPage} />;
}

// "Read it": the text, the PDF, then the other formats. Nothing while the list is loading.
function ReadIt({ title = 'Read it', links, text }: { title?: string; links: ReadLink[]; text?: { isLoading: boolean; error?: unknown; refetch: () => unknown } }) {
  if (text?.isLoading) return null;
  return (
    <RecordSection title={title}>
      <Part state={{ loading: false, error: text?.error, data: links.length ? links : undefined }} title="The text can’t be shown" onRetry={text && (() => void text.refetch())}>
        {() =>
          links.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {links.map((l, i) => (
                <LinkButton key={`${l.label}-${l.url}`} variant={i ? 'secondary' : 'primary'} href={l.url}>
                  {l.label}
                </LinkButton>
              ))}
            </View>
          ) : (
            <Text tone="muted">{NO_RECORD_TEXT}</Text>
          )
        }
      </Part>
    </RecordSection>
  );
}

// Ruled rows of a section.
function Rows({ children }: { children: React.ReactNode[] }) {
  const t = useTheme();
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: t.colors.border }}>
      {children.map((c, i) => (
        <View key={i} style={{ borderTopWidth: 1, borderTopColor: t.colors.border, paddingVertical: 12, gap: 2 }}>
          {c}
        </View>
      ))}
    </View>
  );
}

// A record page: the band, the sections with the frames under or beside them, the source.
function Page({ title, v, band, aside, children, apiPath }: { title: string; v: { refreshing: boolean; refresh: () => void }; band: React.ReactNode; aside: React.ReactNode; children: React.ReactNode; apiPath: string }) {
  return (
    <ScreenScroll title={title} refreshing={v.refreshing} onRefresh={v.refresh} band={band}>
      <VoteBody>
        <RecordLayout aside={aside}>{children}</RecordLayout>
        <Source apiPath={apiPath} framed={false} />
      </VoteBody>
    </ScreenScroll>
  );
}

// /committee-report/{congress}/{type}/{number}
export function ReportScreen({ congress, type, number }: { congress: number; type: 'hrpt' | 'srpt' | 'erpt'; number: number }) {
  const v = useReport({ congress, type, number });
  const open = useOpen();
  return (
    <RecordMain q={{ ...v.q, data: v.m }} msg="Loading report…" notFound="Report not found." refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <Page
          title="Report"
          v={v}
          apiPath={m.apiPath}
          band={<RecordHero number={m.bandLabel} title={m.heading} status={m.sentence} actions={<HeroActions site={m.site} />} />}
          aside={
            <>
              <GlanceFrame facts={m.glance} />
              <LinksFrame title="What it covers" groups={[{ items: v.covers.map((c) => ({ key: c.key, label: c.label, href: c.href, sub: c.title })) }]} />
            </>
          }
        >
          <ReadIt links={v.readLinks} text={v.text} />
          {m.parts.length > 0 && (
            <RecordSection title="Parts">
              <Rows>
                {m.parts.map((p) => (
                  <View key={p.key} style={{ alignItems: 'flex-start' }}>
                    <Text token="item" family="serif">
                      {p.label}
                    </Text>
                    {p.committees.map((c) => (c.href ? <FrameLink key={c.label} text={c.label} onPress={() => open(c.href!)} row /> : <Text key={c.label}>{c.label}</Text>))}
                    {p.date ? <Text tone="muted">{p.date}</Text> : null}
                  </View>
                ))}
              </Rows>
            </RecordSection>
          )}
        </Page>
      )}
    </RecordMain>
  );
}

// Up to six other prints of this Congress; left out until all are in.
function OtherPrints({ congress, jacket }: { congress: number; jacket: number }) {
  const prints = useOtherPrints({ congress, jacket });
  if (!prints.length) return null;
  return (
    <RecordSection title="Other prints">
      <RecordList records={prints.map((p) => ({ key: p.key, href: p.href, number: p.number, title: p.title || 'Committee print', meta: p.meta, status: p.status }))} />
    </RecordSection>
  );
}

// /committee-print/{congress}/{chamber}/{jacket}
export function PrintScreen({ congress, chamber, jacket }: { congress: number; chamber: Chamber; jacket: number }) {
  const v = usePrint({ congress, chamber, jacket });
  return (
    <RecordMain q={{ ...v.q, data: v.m }} msg="Loading committee print…" notFound="Committee print not found." refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <Page
          title="Committee print"
          v={v}
          apiPath={m.apiPath}
          band={<RecordHero number={m.bandLabel} title={m.heading} status={m.sentence} />}
          aside={
            <>
              <GlanceFrame facts={m.glance} />
              <LinksFrame title="Related" groups={linkGroups(m.linked)} />
            </>
          }
        >
          <ReadIt links={v.readLinks} text={v.text} />
          <OtherPrints congress={congress} jacket={jacket} />
        </Page>
      )}
    </RecordMain>
  );
}

function Witnesses({ list }: { list: Witness[] }) {
  if (!list.length) return null;
  return (
    <RecordSection title="Witnesses">
      <Rows>
        {list.map((w, i) => (
          <View key={i}>
            <Text token="item" family="serif">
              {w.name}
            </Text>
            {w.role ? <Text tone="muted">{w.role}</Text> : null}
          </View>
        ))}
      </Rows>
    </RecordSection>
  );
}

const plainLinks = (links: RecordLink[]) => links.map((l) => ({ key: l.label, label: l.label, href: l.href }));

// A meeting's document: it opens outside the app, and says so.
function DocLink({ label, url }: { label: string; url: string }) {
  const focus = useFocusRing();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityHint="Opens outside the app"
      onPress={() => openExternal(url)}
      {...focus.handlers}
      style={({ pressed }) => [{ minHeight: MIN_TOUCH, justifyContent: 'center' }, pressed && { opacity: 0.6 }, focus.ring]}
    >
      <Text token="item" family="serif" tone="accent" style={{ textDecorationLine: 'underline' }}>
        {label}
      </Text>
    </Pressable>
  );
}

// /committee-meeting/{congress}/{chamber}/{id}
export function MeetingScreen({ congress, chamber, id }: { congress: number; chamber: MeetingChamber; id: string }) {
  const v = useMeeting({ congress, chamber, id });
  return (
    <RecordMain q={{ ...v.q, data: v.m }} msg="Loading meeting…" notFound="Meeting not found." refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <Page
          title="Meeting"
          v={v}
          apiPath={m.apiPath}
          band={<RecordHero number={m.bandLabel} title={m.heading} status={m.sentence} actions={<HeroActions site={m.site} />} />}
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
              <Rows>
                {m.docs.map((d, i) => (
                  <View key={i}>
                    <DocLink label={d.label || 'Document'} url={d.url!} />
                    {d.sub ? <Text tone="muted">{d.sub}</Text> : null}
                  </View>
                ))}
              </Rows>
            ) : (
              <Text tone="muted">{NO_DOCUMENTS}</Text>
            )}
          </RecordSection>
          <RecordSection title="Video">
            {m.videos.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                {m.videos.map((x, i) => (
                  <LinkButton key={i} href={x.url}>
                    {x.label}
                  </LinkButton>
                ))}
              </View>
            ) : (
              <Text tone="muted">{NO_VIDEO}</Text>
            )}
          </RecordSection>
        </Page>
      )}
    </RecordMain>
  );
}

// /hearing/{congress}/{chamber}/{jacket}
export function HearingScreen({ congress, chamber, jacket }: { congress: number; chamber: Chamber; jacket: number }) {
  const v = useHearing({ congress, chamber, jacket });
  const failed = v.witnessesFailed;
  return (
    <RecordMain q={{ ...v.q, data: v.m }} msg="Loading hearing…" notFound="Hearing not found." refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <Page
          title="Hearing"
          v={v}
          apiPath={m.apiPath}
          band={<RecordHero number={m.bandLabel} title={m.heading} status={m.sentence} />}
          aside={
            <>
              <GlanceFrame facts={m.glance} />
              <LinksFrame title="Related" groups={[...linkGroups(m.linked.filter((g) => g.section === 'Meeting')), { items: plainLinks(m.moreLinks) }]} />
            </>
          }
        >
          <ReadIt title="Read the transcript" links={m.readLinks} />
          {failed && !failed.kept ? (
            <RecordSection title="Witnesses">
              <Notice urgent title="The witnesses can’t be shown" action={<Button onPress={failed.retry}>Try again</Button>}>
                {toError(failed.error).message}
              </Notice>
            </RecordSection>
          ) : (
            <Part state={{ loading: false, error: failed?.error, data: m.witnesses }} onRetry={failed?.retry}>
              {() => <Witnesses list={m.witnesses} />}
            </Part>
          )}
        </Page>
      )}
    </RecordMain>
  );
}
