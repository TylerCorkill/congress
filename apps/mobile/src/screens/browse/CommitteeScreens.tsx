import { Pressable, View } from 'react-native';
import { committeeSubList, useCommittee, useHearing, useMeeting, usePrint, useReport, type CommitteeTab } from '@congress/core/browse/committees';
import type { Chamber } from '@congress/core/browse/details';
import { splitColumns } from '@congress/core/memberList';
import { useNavigator } from '@congress/core/nav';
import { DetailLayout as RecordLayout, Pill, RecordHero, RecordSection, StatTiles as Counts, Tab, TabList, TabPanel, Tabs } from '@congress/ui';
import { MIN_TOUCH, Text, useFocusRing, useLargeText, useTheme } from '@congress/ui/native';
import { ExtLinks, openExternal } from '~/components/common';
import { Breadcrumbs, DetailHeader, DetailLayout, FactList, LinkedRecords, LinkText, ListPanel, ListRow, Main, NothingPublished, OpenOn, Panel, PanelHead, SourceCard, Tags } from './kit';
import { FrameLink } from '../bill/frames';
import { ScreenScroll, SourceCard as Source, useOpen } from '../kit';
import { VoteBody } from '../votes/RollCallScreens';
import { GlanceFrame, LinksFrame, Main as RecordMain } from './pageParts';
import { TextPanel } from './parts';
import { SubList } from './rows';
import type { MeetingChamber } from '@congress/core/routeParams';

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
            <Counts items={m.counts.map((c) => ({ label: c.label, value: c.count, href: v.hrefFor(c.key) }))} routerOptions={{ scroll: false }} />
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
                            <CommitteeSubList key={`${x.key}-${v.n}`} tab={x.key} chamber={chamber} code={code} offset={offset} n={v.n} hrefFor={v.hrefFor} />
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
  return <SubList oldestFirst={s.oldestFirst} cfg={s.cfg} offset={offset} hrefFor={(o) => hrefFor(tab, o)} deps={s.deps} refresh={s.refresh} empty="Nothing here." fetchPage={s.fetchPage} />;
}

// /committee-report/{congress}/{type}/{number}
export function ReportScreen({ congress, type, number }: { congress: number; type: 'hrpt' | 'srpt' | 'erpt'; number: number }) {
  const v = useReport({ congress, type, number });
  return (
    <Main q={{ ...v.q, data: v.m }} msg="Loading report…" notFound="Report not found." title="Report" refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader eyebrow={m.eyebrow} status={m.conference && <Pill tone="passed">Conference report</Pill>} title={m.title} actions={<OpenOn url={m.site} />} />
          <FactList facts={m.facts} />
          <DetailLayout
            aside={
              <>
                <LinkedRecords groups={m.linked} />
                <SourceCard apiPath={m.apiPath} />
              </>
            }
          >
            <TextPanel loading={v.text.isLoading} error={v.text.error} onRetry={v.refresh} list={v.textList} />
          </DetailLayout>
        </>
      )}
    </Main>
  );
}

// /committee-print/{congress}/{chamber}/{jacket}
export function PrintScreen({ congress, chamber, jacket }: { congress: number; chamber: Chamber; jacket: number }) {
  const v = usePrint({ congress, chamber, jacket });
  return (
    <Main q={{ ...v.q, data: v.m }} msg="Loading committee print…" notFound="Committee print not found." title="Committee print" refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader eyebrow={m.eyebrow} title={m.title} />
          <FactList facts={m.facts} />
          <DetailLayout
            aside={
              <>
                <LinkedRecords groups={m.linked} />
                <SourceCard apiPath={m.apiPath} />
              </>
            }
          >
            <TextPanel loading={v.text.isLoading} error={v.text.error} onRetry={v.refresh} list={v.textList} />
          </DetailLayout>
        </>
      )}
    </Main>
  );
}

// /committee-meeting/{congress}/{chamber}/{id}
export function MeetingScreen({ congress, chamber, id }: { congress: number; chamber: MeetingChamber; id: string }) {
  const v = useMeeting({ congress, chamber, id });
  return (
    <Main q={{ ...v.q, data: v.m }} msg="Loading meeting…" notFound="Meeting not found." title="Meeting" refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader eyebrow={m.eyebrow} status={<Tags tags={[m.status]} />} title={m.title} actions={<OpenOn url={m.site} />} />
          <FactList facts={m.facts} />
          <DetailLayout
            aside={
              <>
                <LinkedRecords groups={m.linked} />
                <SourceCard apiPath={m.apiPath} />
              </>
            }
          >
            {m.videos.length > 0 && (
              <Panel>
                <PanelHead title="Video" />
                <ExtLinks list={m.videos} />
              </Panel>
            )}
            {m.witnesses.length > 0 && (
              <ListPanel title="Witnesses" blurb={m.witnesses.length.toLocaleString()}>
                {m.witnesses.map((w, i) => (
                  <ListRow key={i} first={i === 0}>
                    <Text token="control" weight={600}>
                      {w.name}
                    </Text>
                    {w.role ? (
                      <Text token="control" tone="muted">
                        {w.role}
                      </Text>
                    ) : null}
                  </ListRow>
                ))}
              </ListPanel>
            )}
            {m.docs.length > 0 && (
              <ListPanel title="Documents" blurb={m.docs.length.toLocaleString()}>
                {m.docs.map((d, i) => (
                  <ListRow key={i} first={i === 0}>
                    <LinkText href={d.url}>{d.label || 'Document'}</LinkText>
                    {d.sub ? (
                      <Text token="small" tone="muted">
                        {d.sub}
                      </Text>
                    ) : null}
                  </ListRow>
                ))}
              </ListPanel>
            )}
            {!m.hasMain && <NothingPublished />}
          </DetailLayout>
        </>
      )}
    </Main>
  );
}

// /hearing/{congress}/{chamber}/{jacket}
export function HearingScreen({ congress, chamber, jacket }: { congress: number; chamber: Chamber; jacket: number }) {
  const v = useHearing({ congress, chamber, jacket });
  return (
    <Main q={{ ...v.q, data: v.m }} msg="Loading hearing…" notFound="Hearing not found." title="Hearing" refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader eyebrow={m.eyebrow} title={m.title} />
          <FactList facts={m.facts} />
          <DetailLayout
            aside={
              <>
                <LinkedRecords groups={m.linked} />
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
