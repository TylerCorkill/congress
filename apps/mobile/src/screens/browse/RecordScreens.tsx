import { memo, useEffect, useState } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { COMM_WORDS, useCommunication } from '@congress/core/browse/communication';
import { BOUND_DAY_WORDS, CRS_WORDS, DAILY_WORDS, REQUIREMENT_WORDS, useBoundRecord, useCrsReport, useDailyRecord, useRequirement, type BoundPart, type DailyArticle } from '@congress/core/browse/records';
import { Button, DetailLayout as Layout, Frame, LinkButton, LoadingRows, Notice, RadioGroup, RecordHero, RecordList, RecordSection, SearchField, StatTiles } from '@congress/ui';
import { MIN_TOUCH, Text, useLargeText, useTheme } from '@congress/ui/native';
import { openExternal } from '~/components/common';
import { SafeHtml } from '~/components/SafeHtml';
import { FrameLink } from '../bill/frames';
import { CitedText, ScreenScroll, SourceCard, useOpen } from '../kit';
import { VoteBody } from '../votes/RollCallScreens';
import { Failed } from './kit';
import { GlanceFrame, Main, PageEnd } from './pageParts';
import { SubList } from './rows';

// Communications and the Record section's detail screens (web:
// components/browse/details/communications.tsx and record.tsx).

// An underlined link on a line of its own, or the words when it goes nowhere.
function LineLink({ text, href }: { text: string; href?: string | null }) {
  const open = useOpen();
  return href ? <FrameLink text={text} onPress={() => open(href)} row /> : <Text style={{ paddingVertical: 10 }}>{text}</Text>;
}

// Lines of a section's list, a rule over each.
function Lines({ items }: { items: { label: string; href?: string | null; sub?: string | null }[] }) {
  const t = useTheme();
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: t.colors.border }}>
      {items.map((x, i) => (
        <View key={i} style={{ borderTopWidth: 1, borderTopColor: t.colors.border, paddingVertical: 4 }}>
          <LineLink text={x.label} href={x.href} />
          {x.sub ? <Text tone="muted">{x.sub}</Text> : null}
        </View>
      ))}
    </View>
  );
}

// /house-communication/... and /senate-communication/...
export function CommunicationScreen({ prefix, congress, type, number }: { prefix: 'house-communication' | 'senate-communication'; congress: number; type: string; number: number }) {
  const v = useCommunication({ prefix, congress, type, number });
  const open = useOpen();
  const title = `${type.toUpperCase()}-${number}`;
  return (
    <Main q={{ ...v.q, data: v.page && v.m && { page: v.page, m: v.m } }} msg="Loading communication…" notFound="Communication not found." header={title} refreshing={v.refreshing} onRefresh={v.refresh}>
      {({ page, m }) => (
        <ScreenScroll title={title} refreshing={v.refreshing} onRefresh={v.refresh} band={<RecordHero number={page.number} title={page.title} status={page.status} />}>
          <VoteBody>
            <Layout
              aside={
                <>
                  <GlanceFrame facts={page.facts} />
                  {v.record ? (
                    <Frame title={COMM_WORDS.record}>
                      <View style={{ alignItems: 'center' }}>
                        <FrameLink text={v.record.label} onPress={() => open(v.record!.href)} row />
                      </View>
                    </Frame>
                  ) : null}
                </>
              }
            >
              <RecordSection title={COMM_WORDS.text}>
                {page.text ? (
                  <Text token="reading" family="serif" selectable>
                    {page.text}
                  </Text>
                ) : (
                  <Text tone="muted">{page.noText}</Text>
                )}
              </RecordSection>
              {page.requirements.length > 0 && (
                <RecordSection title={COMM_WORDS.requirement}>
                  <Lines items={page.requirements} />
                </RecordSection>
              )}
              {page.documents.length > 0 && (
                <RecordSection title={COMM_WORDS.documents}>
                  <Lines items={page.documents.map((label) => ({ label }))} />
                </RecordSection>
              )}
              {v.sameDay.length > 0 && (
                <RecordSection title={COMM_WORDS.sameDay}>
                  <RecordList records={v.sameDay} />
                </RecordSection>
              )}
            </Layout>
            <PageEnd more={page.more} apiPath={m.apiPath} />
          </VoteBody>
        </ScreenScroll>
      )}
    </Main>
  );
}

// /house-requirement/{number}?offset=
export function RequirementScreen({ number, offset }: { number: number; offset: number }) {
  const v = useRequirement({ number });
  const c = v.comms;
  const title = `Requirement ${number}`;
  return (
    <Main q={{ ...v.q, data: v.m }} msg="Loading requirement…" notFound="Requirement not found." title={title} refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <ScreenScroll title={title} refreshing={v.refreshing} onRefresh={v.refresh} band={<RecordHero number={m.band.number} title={m.title} status={m.band.status} />}>
          <VoteBody>
            <Layout aside={<GlanceFrame facts={m.glance} />}>
              <RecordSection title={REQUIREMENT_WORDS.list}>
                {/* the API lists them oldest first, so the list is paged back from the end: newest first */}
                <SubList
                  oldestFirst={c.oldestFirst}
                  cfg={c.cfg}
                  offset={offset}
                  hrefFor={c.hrefFor}
                  deps={c.deps}
                  refresh={c.refresh}
                  empty={c.empty}
                  past={REQUIREMENT_WORDS.past}
                  fetchPage={c.fetchPage}
                />
                <LineLink text={REQUIREMENT_WORDS.all} href={v.allHref} />
              </RecordSection>
            </Layout>
            <SourceCard apiPath={m.apiPath} framed={false} />
          </VoteBody>
        </ScreenScroll>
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
        <ScreenScroll title={id} refreshing={v.refreshing} onRefresh={v.refresh} band={<RecordHero number={m.band.number} title={m.title} status={m.band.status} />}>
          <VoteBody>
            <Layout aside={<GlanceFrame facts={m.glance} />}>
              <RecordSection title={CRS_WORDS.read}>
                {m.read.length > 0 && (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
                    {m.read.map((f, i) => (
                      <Button key={f.url} variant={i ? 'secondary' : 'primary'} onPress={() => openExternal(f.url)} accessibilityHint="Opens outside the app">
                        {f.label}
                      </Button>
                    ))}
                  </View>
                )}
              </RecordSection>
              {m.nothing && <Text tone="muted">{CRS_WORDS.none}</Text>}
              {m.summary && (
                <RecordSection title={CRS_WORDS.summary}>{m.summaryHtml ? <SafeHtml html={m.summary} /> : <Text selectable>{m.summary}</Text>}</RecordSection>
              )}
              {m.topics.length > 0 && (
                <RecordSection title={CRS_WORDS.topics}>
                  <View style={{ gap: 8 }}>
                    {m.topics.map((topic, i) => (
                      <Text key={i}>{topic}</Text>
                    ))}
                  </View>
                </RecordSection>
              )}
              {m.linked.map(
                (g) =>
                  g.items.length > 0 && (
                    <RecordSection key={g.section} title={g.section}>
                      <Lines items={g.items} />
                    </RecordSection>
                  ),
              )}
              {v.others.length > 0 && (
                <RecordSection title={CRS_WORDS.others}>
                  <RecordList records={v.others.map((r) => ({ key: r.href, number: r.number, title: r.title, href: r.href, meta: r.type, status: r.status, date: r.date }))} />
                </RecordSection>
              )}
            </Layout>
            <PageEnd more={{ label: CRS_WORDS.all, href: v.allHref }} apiPath={m.apiPath} />
          </VoteBody>
        </ScreenScroll>
      )}
    </Main>
  );
}

// ---------- Congressional Record ----------

// As many articles as the list opens with, and how many more are drawn at a time after "Show all".
const FIRST_DRAWN = 24;
const BATCH = 50;

// A file or part that opens outside the app: underlined, at least 44 points each way.
function FileLink({ text, name, url, token }: { text: string; name?: string; url: string; token?: 'item' }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={name}
      accessibilityHint="Opens outside the app"
      onPress={() => openExternal(url)}
      style={({ pressed }) => [{ minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, justifyContent: 'center' }, pressed && { opacity: 0.6 }]}
    >
      <Text token={token} family={token && 'serif'} tone="accent" style={{ textDecorationLine: 'underline' }}>
        {text}
      </Text>
    </Pressable>
  );
}

function Files({ links, of }: { links: { url: string; label: string }[]; of: string }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 }}>
      {links.map((x) => (
        <FileLink key={x.url} text={x.label} name={`${x.label}, ${of}`} url={x.url} />
      ))}
    </View>
  );
}

// The columns a list's rows take: stacked on a phone and with large text, three from 700
// points, four from 1100.
function useColumns() {
  const t = useTheme();
  const large = useLargeText();
  return large || t.step === 'phone' ? 1 : t.step === 'tablet' ? 3 : 4;
}

// One article: its page, title (with its bill numbers linked), part and files. Memoized, so
// drawing more rows leaves the drawn ones alone.
const ArticleRow = memo(function ArticleRow({ article: a, congress, date }: { article: DailyArticle; congress: number; date?: string }) {
  const t = useTheme();
  const columns = useColumns();
  const row: ViewStyle = { flexDirection: columns > 1 ? 'row' : 'column', columnGap: 20, rowGap: 4, borderTopWidth: 1, borderTopColor: t.colors.border, paddingVertical: 12 };
  const part = <Text style={columns === 4 ? { width: 190 } : undefined}>{a.part}</Text>;
  const files = <View style={columns === 4 ? { width: 120 } : undefined}>{<Files links={a.links} of={a.title} />}</View>;
  return (
    <View testID="article-row" style={row}>
      <Text tone="muted" num style={columns > 1 && { width: columns === 4 ? 150 : 130 }}>
        {a.page}
      </Text>
      <View style={columns > 1 && { flex: 1, minWidth: 0 }}>
        <CitedText text={a.title} congress={congress} date={date} token="item" family="serif" />
      </View>
      {columns === 4 ? (
        <>
          {part}
          {files}
        </>
      ) : (
        <View style={columns === 3 && { width: 150 }}>
          {part}
          {files}
        </View>
      )}
    </View>
  );
});

// "Show all" can hand over 2,000 rows: they are drawn 50 at a time, a turn of the event loop
// apart, so the first show at once and the screen stays answering.
function ArticleList({ rows, congress, date }: { rows: DailyArticle[]; congress: number; date?: string }) {
  const t = useTheme();
  const [drawn, setDrawn] = useState(FIRST_DRAWN);
  useEffect(() => {
    if (drawn >= rows.length) return;
    const next = setTimeout(() => setDrawn((n) => n + BATCH), 0);
    return () => clearTimeout(next);
  }, [drawn, rows.length]);
  if (!rows.length) return null;
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: t.colors.border }}>
      {rows.slice(0, drawn).map((a, i) => (
        <ArticleRow key={i} article={a} congress={congress} date={date} />
      ))}
    </View>
  );
}

// /daily-congressional-record/{volume}/{issue}
export function DailyRecordScreen({ volume, issue }: { volume: number; issue: number }) {
  const v = useDailyRecord({ volume, issue });
  const columns = useColumns();
  const { articles } = v;
  const title = `Volume ${volume}, No. ${issue}`;
  return (
    <Main q={{ ...v.q, data: v.m }} msg="Loading Congressional Record…" notFound="Issue not found." title={title} refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <ScreenScroll
          title={title}
          refreshing={v.refreshing}
          onRefresh={v.refresh}
          band={
            <RecordHero
              number={m.volumeLine}
              title={m.title}
              status={m.sentence || undefined}
              actions={
                m.prevHref || m.nextHref ? (
                  <>
                    {m.prevHref && <LinkButton href={m.prevHref}>{DAILY_WORDS.prev}</LinkButton>}
                    {m.nextHref && <LinkButton href={m.nextHref}>{DAILY_WORDS.next}</LinkButton>}
                  </>
                ) : undefined
              }
            />
          }
        >
          <VoteBody>
            <StatTiles items={m.tiles} />
            {m.fullPdf ? (
              <View style={{ alignItems: 'flex-start' }}>
                <Button variant="primary" onPress={() => openExternal(m.fullPdf!)} accessibilityHint="Opens outside the app">
                  {DAILY_WORDS.open}
                </Button>
              </View>
            ) : null}
            <RecordSection title={DAILY_WORDS.articles}>
              {articles.loading ? (
                <LoadingRows label="Loading articles…" />
              ) : articles.error ? (
                <Failed error={articles.error} onRetry={v.retry} />
              ) : !v.hasArticles ? (
                <Notice>{DAILY_WORDS.none}</Notice>
              ) : (
                <View style={{ gap: 20 }}>
                  <View style={columns === 4 ? { flexDirection: 'row', alignItems: 'flex-end', columnGap: 48 } : { gap: 16 }}>
                    <View style={columns > 1 && { width: 300 }}>
                      <SearchField label={DAILY_WORDS.search} value={v.filter} onChange={v.setFilter} />
                    </View>
                    {v.present.length > 1 && <RadioGroup label={DAILY_WORDS.section} value={v.section} onChange={v.setSection} options={v.choices} />}
                  </View>
                  <View accessibilityLiveRegion="polite">
                    <Text tone="muted">{v.line}</Text>
                  </View>
                  {v.cutNote ? <Text tone="muted">{v.cutNote}</Text> : null}
                  {/* keyed: a new search or section starts drawing from the top again */}
                  <ArticleList key={`${v.section} ${v.filter}`} rows={v.rows} congress={m.congress} date={m.r.issueDate} />
                  {v.moreLabel ? (
                    <View style={{ alignItems: 'flex-start' }}>
                      <Button variant="primary" onPress={v.showAll}>
                        {v.moreLabel}
                      </Button>
                    </View>
                  ) : null}
                </View>
              )}
            </RecordSection>
            {m.files.length > 0 && (
              <RecordSection title={DAILY_WORDS.files}>
                <FileRows files={m.files} />
              </RecordSection>
            )}
            <SourceCard apiPath={m.apiPath} framed={false} />
          </VoteBody>
        </ScreenScroll>
      )}
    </Main>
  );
}

function FileRows({ files }: { files: { name: string; links: { url: string; label: string }[] }[] }) {
  const t = useTheme();
  const wide = useColumns() > 1;
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: t.colors.border }}>
      {files.map((f) => (
        <View key={f.name} style={{ flexDirection: wide ? 'row' : 'column', columnGap: 20, borderTopWidth: 1, borderTopColor: t.colors.border, paddingVertical: 12 }}>
          <Text token="item" family="serif" style={wide && { width: 288 }}>
            {f.name}
          </Text>
          <Files links={f.links} of={f.name} />
        </View>
      ))}
    </View>
  );
}

// A part of the day: its pages, name and page count, then its files. The name opens the PDF
// when there is one, and is plain text otherwise.
function BoundRow({ part }: { part: BoundPart }) {
  const t = useTheme();
  const wide = useColumns() > 1;
  return (
    <View style={{ flexDirection: wide ? 'row' : 'column', columnGap: 20, rowGap: 4, borderTopWidth: 1, borderTopColor: t.colors.border, paddingVertical: 16 }}>
      <Text tone="muted" num style={wide && { width: 130 }}>
        {part.range}
      </Text>
      <View style={wide && { flex: 1, minWidth: 0 }}>
        {part.href ? (
          <FileLink text={part.name} url={part.href} token="item" />
        ) : (
          <Text token="item" family="serif">
            {part.name}
          </Text>
        )}
        <Text tone="muted" num>
          {part.count}
        </Text>
      </View>
      <View style={[{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignSelf: 'flex-start', columnGap: 16 }, wide && { width: 150 }]}>
        {part.files.map((f) => (f.url ? <FileLink key={f.url} text={f.label} name={`${f.label}, ${part.name}`} url={f.url} /> : <Text key={f.label}>{f.label}</Text>))}
      </View>
    </View>
  );
}

// /bound-congressional-record/{year}/{month}/{day}
export function BoundRecordScreen({ year, month, day }: { year: number; month: number; day: number }) {
  const t = useTheme();
  const open = useOpen();
  const v = useBoundRecord({ year, month, day });
  return (
    <Main q={{ ...v.q, data: v.m }} msg="Loading bound Record…" notFound="No bound Record for that date." title="Bound Record" refreshing={v.refreshing} onRefresh={v.refresh}>
      {(m) => (
        <ScreenScroll title="Bound Record" refreshing={v.refreshing} onRefresh={v.refresh} band={<RecordHero number={m.band.number} title={m.title} status={m.band.status} />}>
          <VoteBody>
            <Layout
              aside={
                <>
                  <GlanceFrame facts={m.glance} />
                  <Frame title={BOUND_DAY_WORDS.nearby}>
                    {[...v.nearby, { label: BOUND_DAY_WORDS.all, href: v.allHref }].map((x) => (
                      <View key={x.href} style={{ borderTopWidth: 1, borderTopColor: t.colors.border }}>
                        <FrameLink text={x.label} onPress={() => open(x.href)} row />
                      </View>
                    ))}
                  </Frame>
                </>
              }
            >
              <RecordSection title={BOUND_DAY_WORDS.holds}>
                {m.parts.length ? (
                  <View style={{ borderBottomWidth: 1, borderBottomColor: t.colors.border }}>
                    {m.parts.map((p) => (
                      <BoundRow key={p.name} part={p} />
                    ))}
                  </View>
                ) : (
                  <Text tone="muted">{m.empty}</Text>
                )}
              </RecordSection>
            </Layout>
            <SourceCard apiPath={m.apiPath} framed={false} />
          </VoteBody>
        </ScreenScroll>
      )}
    </Main>
  );
}
