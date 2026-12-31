import { View } from 'react-native';
import { useCommunication } from '@congress/core/browse/communication';
import { useBoundRecord, useCrsReport, useDailyRecord, useRequirement, type RecordSectionCard, type RecordSectionKey } from '@congress/core/browse/records';
import { Button, Empty, LinkButton, Loading, Pill, SearchField, SegmentedControl } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { ErrorBox, ExtLinks, openExternal } from '~/components/common';
import { SafeHtml } from '~/components/SafeHtml';
import { Breadcrumbs, CitedText, DetailHeader, DetailLayout, FactList, LinkedRecords, LinkText, ListPanel, Main, NothingPublished, OpenOn, Panel, PanelHead, SourceCard, TagWrap } from './kit';
import { SubList } from './rows';

// Communications and the Record section's detail screens (web:
// components/browse/details/communications.tsx and record.tsx).

// /house-communication/... and /senate-communication/...
export function CommunicationScreen({ prefix, congress, type, number }: { prefix: 'house-communication' | 'senate-communication'; congress: number; type: string; number: number }) {
  const v = useCommunication({ prefix, congress, type, number });
  return (
    <Main q={{ ...v.q, data: v.m }} msg="Loading communication…" notFound="Communication not found." title={`${type.toUpperCase()} ${number}`} refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader eyebrow={m.eyebrow} status={m.rulemaking && <Pill>Rulemaking</Pill>} title={m.title} />
          <FactList facts={m.facts} />
          <DetailLayout
            aside={
              <>
                <LinkedRecords groups={m.linked} />
                <SourceCard apiPath={m.apiPath} />
              </>
            }
          >
            {m.abstract ? (
              <Panel>
                <PanelHead title="Abstract" />
                <Text token="bodyLg" family="serif" selectable>
                  {m.abstract}
                </Text>
              </Panel>
            ) : (
              <Panel>
                <Text token="control" tone="muted">
                  {m.noAbstract}
                </Text>
              </Panel>
            )}
          </DetailLayout>
        </>
      )}
    </Main>
  );
}

// /house-requirement/{number}?offset=
export function RequirementScreen({ number, offset }: { number: number; offset: number }) {
  const v = useRequirement({ number });
  const c = v.comms;
  return (
    <Main q={{ ...v.q, data: v.m }} msg="Loading requirement…" notFound="Requirement not found." title={`Requirement ${number}`} refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader eyebrow={m.eyebrow} status={m.active ? <Pill tone="law">Active</Pill> : <Pill>Inactive</Pill>} title={m.title} />
          <FactList facts={m.facts} />
          <DetailLayout aside={<SourceCard apiPath={m.apiPath} />}>
            <ListPanel title="Matching communications" blurb="Newest first">
              <SubList oldestFirst={c.oldestFirst} cfg={c.cfg} offset={offset} hrefFor={c.hrefFor} deps={c.deps} refresh={c.refresh} empty={c.empty} fetchPage={c.fetchPage} />
            </ListPanel>
          </DetailLayout>
        </>
      )}
    </Main>
  );
}

// /crsreport/{id}
export function CrsScreen({ id }: { id: string }) {
  const v = useCrsReport({ id });
  return (
    <Main q={{ ...v.q, data: v.m }} msg={`Loading ${id}…`} notFound="Report not found." title={id} refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader eyebrow={m.eyebrow} status={m.status && <Pill>{m.status}</Pill>} title={m.title} />
          <FactList facts={m.facts} />
          <DetailLayout
            aside={
              <>
                <LinkedRecords groups={m.linked} />
                <SourceCard apiPath={m.apiPath} />
              </>
            }
          >
            {m.formats.length > 0 && (
              <Panel>
                <PanelHead title="Read" />
                <ExtLinks list={m.formats} />
              </Panel>
            )}
            {m.summary && (
              <Panel>
                <PanelHead title="Summary" />
                {m.summaryHtml ? <SafeHtml html={m.summary} /> : <Text selectable>{m.summary}</Text>}
              </Panel>
            )}
            {m.topics.length > 0 && (
              <Panel>
                <PanelHead title="Topics" />
                <TagWrap list={m.topics} />
              </Panel>
            )}
            {m.nothing && <NothingPublished />}
          </DetailLayout>
        </>
      )}
    </Main>
  );
}

// ---------- Congressional Record ----------

function SectionCards({ cards, present = [], onArticles }: { cards: RecordSectionCard[]; present?: RecordSectionKey[]; onArticles?: (k: RecordSectionKey) => void }) {
  const t = useTheme();
  if (!cards.length) return null;
  return (
    <View accessibilityLabel="Sections" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {cards.map((g) => (
        <View
          key={g.name}
          style={[{ flexGrow: 1, flexBasis: 240, backgroundColor: t.colors.surface, borderColor: t.colors.border, borderWidth: 1, borderRadius: t.radii.card, padding: 16, gap: 10 }, t.shadow.card]}
        >
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: 8 }}>
            <Text token="heading" accessibilityRole="header">
              {g.name}
            </Text>
            <Text token="small" tone="muted" num style={{ marginLeft: 'auto' }}>
              {g.range}
              {g.pages > 0 && ` · ${g.pages.toLocaleString()} page${g.pages === 1 ? '' : 's'}`}
            </Text>
          </View>
          <View style={{ height: 8, borderRadius: t.radii.tag, backgroundColor: t.colors.surface2 }}>
            <View style={{ height: 8, borderRadius: t.radii.tag, width: `${g.share * 100}%`, backgroundColor: t.color(g.color) }} />
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 }}>
            {g.key && onArticles && present.includes(g.key) ? (
              <Button variant="quiet" onPress={() => onArticles(g.key!)}>
                Articles
              </Button>
            ) : null}
            {[...g.pdf, ...g.text].map((x) => (
              <LinkText key={x.url} href={x.url} token="small">
                {x.label}
              </LinkText>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

// /daily-congressional-record/{volume}/{issue}
export function DailyRecordScreen({ volume, issue }: { volume: number; issue: number }) {
  const t = useTheme();
  const v = useDailyRecord({ volume, issue });
  const { articles } = v;
  return (
    <Main q={{ ...v.q, data: v.m }} msg="Loading Congressional Record…" notFound="Issue not found." title={`Vol. ${volume}, No. ${issue}`} refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader
            eyebrow={m.eyebrow}
            title={m.title}
            sub={m.sub}
            actions={
              <>
                {m.prevHref && <LinkButton href={m.prevHref}>Previous issue</LinkButton>}
                {m.nextHref && <LinkButton href={m.nextHref}>Next issue</LinkButton>}
                <OpenOn url={m.fullPdf} label="Full issue PDF" />
                {m.entire.map((x) => (
                  <Button key={x.url} onPress={() => openExternal(x.url)}>{`${x.label} \u2197\uFE0E`}</Button>
                ))}
              </>
            }
          />
          <SectionCards cards={m.sections} present={v.present} onArticles={v.setSection} />
          <Panel padded={false}>
            <View style={{ borderBottomWidth: 1, borderColor: t.colors.border, padding: t.spacing.card, gap: 12 }}>
              <PanelHead title="Articles" blurb={v.count} />
              {v.present.length > 1 && <SegmentedControl aria-label="Section" value={v.section} onChange={v.setSection} options={v.sectionOptions} />}
              {v.hasArticles && <SearchField label="Filter" value={v.filter} onChange={v.setFilter} placeholder="Words in a title" />}
            </View>
            {articles.loading ? (
              <Loading />
            ) : articles.error ? (
              <ErrorBox error={articles.error} />
            ) : v.groups.length ? (
              v.groups.map((g, gi) => (
                <View key={gi} style={{ paddingBottom: 8 }}>
                  <Text token="label" tone="gold" caps accessibilityRole="header" style={{ paddingHorizontal: t.spacing.card, paddingTop: 12, paddingBottom: 6 }}>
                    {g.name}
                  </Text>
                  {g.rows.map((a, i) => (
                    <View key={i} style={{ borderTopWidth: 1, borderColor: t.colors.border, paddingHorizontal: t.spacing.card, paddingVertical: 10, gap: 2 }}>
                      <CitedText text={a.title} congress={m.congress} date={m.r.issueDate} />
                      <View style={{ flexDirection: 'row', alignItems: 'center', columnGap: 14 }}>
                        <Text token="small" tone="muted" num>
                          {a.pages}
                        </Text>
                        {a.links.map((x) => (
                          <LinkText key={x.url} href={x.url} token="small">
                            {x.label}
                          </LinkText>
                        ))}
                      </View>
                    </View>
                  ))}
                </View>
              ))
            ) : (
              <Empty>{v.empty}</Empty>
            )}
          </Panel>
          <SourceCard apiPath={m.apiPath} />
        </>
      )}
    </Main>
  );
}

// /bound-congressional-record/{year}/{month}/{day}
export function BoundRecordScreen({ year, month, day }: { year: number; month: number; day: number }) {
  const v = useBoundRecord({ year, month, day });
  return (
    <Main q={{ ...v.q, data: v.m }} msg="Loading bound Record…" notFound="No bound Record for that date." title="Bound Record" refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <>
          <Breadcrumbs items={m.crumbs} />
          <DetailHeader eyebrow={m.eyebrow} title={m.title} sub={m.sub} />
          {m.sections.length ? <SectionCards cards={m.sections} /> : <NothingPublished what={m.empty} />}
          <SourceCard apiPath={m.apiPath} />
        </>
      )}
    </Main>
  );
}
