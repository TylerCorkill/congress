import { View } from 'react-native';
import { committeeSubList, useCommittee, useHearing, useMeeting, usePrint, useReport, type CommitteeTab } from '@congress/core/browse/committees';
import type { Chamber } from '@congress/core/browse/details';
import { useNavigator } from '@congress/core/nav';
import { Pill, Tab, TabList, TabPanel, Tabs } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { ExtLinks } from '~/components/common';
import { AsideCard, Breadcrumbs, DetailHeader, DetailLayout, FactList, LinkedRecords, LinkText, ListPanel, ListRow, Main, NothingPublished, OpenOn, Panel, PanelHead, SourceCard, StatTiles, Tags } from './kit';
import { TextPanel } from './parts';
import { SubList } from './rows';
import type { MeetingChamber } from '@congress/core/routeParams';

// The Committees section's detail screens (web: components/browse/details/committees.tsx).

// /committee/{chamber}/{code}?tab=&offset=
export function CommitteeScreen({ chamber, code, tab: tabParam, offset }: { chamber: Chamber; code: string; tab: string; offset: number }) {
  const t = useTheme();
  const nav = useNavigator();
  const v = useCommittee({ chamber, code, tab: tabParam });
  const pickTab = (k: string) => nav.push(v.hrefFor(k), { scroll: false });
  return (
    <Main q={{ ...v.q, data: v.m }} msg="Loading committee…" notFound="Committee not found." title={code.toUpperCase()} refreshing={v.refreshing} onRefresh={v.refresh}>
      {({ tabs, tab, about, ...m }) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader
            eyebrow={m.eyebrow}
            status={m.former && <Pill tone="bad">Former committee</Pill>}
            title={m.title}
            sub={
              m.parent && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 }}>
                  <Text tone="muted">Subcommittee of</Text>
                  <LinkText href={m.parent.href} token="body" inline>
                    {m.parent.label}
                  </LinkText>
                </View>
              )
            }
            actions={<OpenOn url={m.website} label="Committee website" />}
          />
          <DetailLayout
            aside={
              <>
                {m.subcommittees.length > 0 && (
                  <AsideCard title="Subcommittees">
                    {m.subcommittees.map((s) => (
                      <LinkText key={s.key} href={s.href}>
                        {s.label}
                      </LinkText>
                    ))}
                  </AsideCard>
                )}
                {(about.established || about.authority || about.formerNames.length > 0) && (
                  <AsideCard title="About">
                    {about.established ? (
                      <Text token="control">
                        <Text token="control" tone="muted">
                          Established{' '}
                        </Text>
                        {about.established}
                      </Text>
                    ) : null}
                    {about.authority ? (
                      <Text token="control">
                        <Text token="control" tone="muted">
                          Authority{' '}
                        </Text>
                        {about.authority}
                      </Text>
                    ) : null}
                    {about.formerNames.length > 0 && (
                      <>
                        <Text token="control" tone="muted">
                          Former names
                        </Text>
                        {about.formerNames.map((h, i) => (
                          <View key={i}>
                            <Text token="control">{h.name}</Text>
                            <Text token="small" tone="muted">
                              {h.dates}
                            </Text>
                          </View>
                        ))}
                      </>
                    )}
                  </AsideCard>
                )}
                <LinkedRecords groups={m.linked} />
                <SourceCard apiPath={m.apiPath} />
              </>
            }
          >
            {tabs.length > 0 && <StatTiles tiles={tabs.map((x) => ({ n: x.count.toLocaleString(), label: x.label, onPress: () => pickTab(x.key) }))} />}
            {tab ? (
              <Panel padded={false}>
                <Tabs selectedKey={tab} onSelectionChange={(k) => pickTab(String(k))}>
                  <TabList aria-label="Committee records">
                    {tabs.map((x) => (
                      <Tab key={x.key} id={x.key} count={x.count.toLocaleString()}>
                        {x.label}
                      </Tab>
                    ))}
                  </TabList>
                  {tabs.map((x) => (
                    <TabPanel key={x.key} id={x.key}>
                      {tab !== 'nominations' && (
                        <Text token="small" tone="muted" style={{ paddingHorizontal: t.spacing.card, paddingTop: 12 }}>
                          {v.oldestNote}
                        </Text>
                      )}
                      {tab === x.key && (
                        <View style={{ paddingHorizontal: t.spacing.group, paddingBottom: 12 }}>
                          <CommitteeSubList key={`${tab}-${v.n}`} tab={tab} chamber={chamber} code={code} offset={offset} n={v.n} hrefFor={v.hrefFor} />
                        </View>
                      )}
                    </TabPanel>
                  ))}
                </Tabs>
              </Panel>
            ) : (
              <NothingPublished what={v.empty} />
            )}
          </DetailLayout>
        </>
      )}
    </Main>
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
