import { memo, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { REFRESH_FAILED } from '@congress/core/fetching';
import { useNomination, useTreaty } from '@congress/core/browse/senate';
import { splitColumns } from '@congress/core/memberList';
import { Button, DetailLayout, Frame, LoadingRows, Notice, ProgressSteps, RecordHero, RecordSection, type ProgressStep } from '@congress/ui';
import { MIN_TOUCH, Text, useLargeText, useTheme } from '@congress/ui/native';
import { SafeHtml } from '~/components/SafeHtml';
import { ScreenScroll, useOpen } from '../kit';
import { VoteBody } from '../votes/RollCallScreens';
import { PanelState } from './kit';
import { GlanceFrame, HeroActions, History, linkGroups, LinksFrame, Main, PageEnd } from './pageParts';
import { RollCallsPanel } from './RollCalls';

// The Senate section's record pages (web: components/browse/details/senate.tsx), over `page` of
// useNomination and useTreaty: the band with the sentence, the sections, then the frames.

// /nomination/{congress}/{id}
export function NominationScreen({ congress, id }: { congress: number; id: string }) {
  const { q, m, page, actions, positions, nominees, refs, failures, refresh, refreshing } = useNomination({ congress, id });
  return (
    <Main q={{ ...q, data: page && m && { page, m } }} header={`PN${id}`} title={`Nomination PN${id}`} msg="Loading the nomination…" notFound="Nomination not found." refreshing={refreshing} onRefresh={refresh}>
      {({ page, m }) => {
        const several = (m.n.nominees || []).reduce((n, p) => n + Number(p.nomineeCount ?? 1), 0) > 1;
        return (
          <ScreenScroll title={`PN${id}`} band={<RecordHero number={page.number} title={page.title} status={page.status} actions={<HeroActions site={m.site} />} />} onRefresh={refresh} refreshing={refreshing}>
            <VoteBody>
              <DetailLayout
                aside={
                  <>
                    <GlanceFrame facts={page.facts} />
                    <LinksFrame title="Committees and hearings" groups={linkGroups(m.linked)} />
                    <Failures list={failures} />
                  </>
                }
              >
                <Progress loading={actions.loading} steps={page.steps} label="Nomination progress" />
                {page.position ? (
                  <RecordSection title="The position">
                    <Text token="reading" family="serif">
                      {page.position}
                    </Text>
                  </RecordSection>
                ) : null}
                {(page.showNominees || several) && (
                  <RecordSection title="Nominees">
                    <PanelState state={positions} onRetry={refresh}>
                      {() => <Nominees positions={nominees} onRetry={positions.retry!} />}
                    </PanelState>
                  </RecordSection>
                )}
                <RollCallsPanel title="The vote" refs={refs} loading={actions.loading} />
                <History title="What the Senate did" state={actions} history={page.history} congress={congress} onRetry={refresh} />
              </DetailLayout>
              <PageEnd more={page.more} apiPath={m.apiPath} />
            </VoteBody>
          </ScreenScroll>
        );
      }}
    </Main>
  );
}

// The lists beside the page that did not load: the rest of the page stays.
function Failures({ list }: { list: ReturnType<typeof useNomination>['failures'] }) {
  return list.map((f) => (
    <Frame key={f.title} title={f.title}>
      {/* What was read before is listed elsewhere on the screen. */}
      <PanelState state={{ loading: false, error: f.error, data: f.kept || undefined }} onRetry={f.retry}>
        {() => null}
      </PanelState>
    </Frame>
  ));
}

function Progress({ loading, steps, label }: { loading: boolean; steps: ProgressStep[]; label: string }) {
  return <RecordSection title="Progress">{loading ? <LoadingRows label="Loading progress" /> : <ProgressSteps steps={steps} aria-label={label} />}</RecordSection>;
}

type Position = ReturnType<typeof useNomination>['nominees'][number];

// A military list can name a thousand people: drawing them in one go stalls the screen, so
// the first are drawn with the page and the rest a batch at a time until all are there.
export const FIRST_NOMINEES = 40;
export const NOMINEE_BATCH = 80;

function useDrawn(total: number) {
  const [drawn, setDrawn] = useState(FIRST_NOMINEES);
  useEffect(() => {
    if (drawn >= total) return;
    const next = setTimeout(() => setDrawn((n) => n + NOMINEE_BATCH), 16);
    return () => clearTimeout(next);
  }, [drawn, total]);
  return drawn;
}

// The names under each position, read down one column on a phone and two from a tablet up.
function Nominees({ positions, onRetry }: { positions: Position[]; onRetry: () => void }) {
  const t = useTheme();
  const large = useLargeText();
  const count = t.step === 'phone' || large ? 1 : 2;
  const drawn = useDrawn(positions.reduce((n, p) => n + 1 + p.people.length, 0));
  // Each position's heading counts as one of the rows drawn, so many positions come in batches too.
  const before = positions.map((_, i) => positions.slice(0, i).reduce((n, p) => n + 1 + p.people.length, 0));
  return (
    <View style={{ gap: 32 }}>
      {positions.map((p, i) => {
        const left = drawn - before[i]!;
        if (left <= 0) return null;
        const columns = splitColumns(p.people, count);
        const shown = Math.ceil((left - 1) / count);
        return (
          <View key={i} style={{ gap: 8 }}>
            <Text weight={700} accessibilityRole="header">
              {p.title}
            </Text>
            {p.sub ? (
              <Text token="small" tone="muted">
                {p.sub}
              </Text>
            ) : null}
            {p.cut ? (
              <Text token="small" tone="muted">
                Showing the first {p.people.length.toLocaleString('en-US')} names
              </Text>
            ) : null}
            {p.failed ? (
              <Notice urgent title={p.people.length ? REFRESH_FAILED : undefined} action={<Button onPress={onRetry}>Try again</Button>}>
                The names could not be loaded.
              </Notice>
            ) : null}
            {p.people.length ? (
              // Keyed: Android keeps the old widths when the number of columns changes with a rotation.
              <View key={count} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.unit * 6 }}>
                {columns.map((column, c) => (
                  <View key={c} testID="nominee-column" style={{ flex: 1, minWidth: 0 }}>
                    {column.slice(0, shown).map((x, j) => (
                      <Nominee key={j} name={x.name} note={[x.where, x.vice].filter(Boolean).join(' · ')} />
                    ))}
                  </View>
                ))}
              </View>
            ) : p.failed ? null : (
              <Text tone="muted">No names are listed.</Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

// Memoised, so each batch draws only its own rows.
const Nominee = memo(function Nominee({ name, note }: { name: string; note: string }) {
  const t = useTheme();
  return (
    <View accessible style={{ borderBottomWidth: 1, borderBottomColor: t.colors.border, paddingVertical: 8 }}>
      <Text token="item" family="serif">
        {name}
      </Text>
      {note ? (
        <Text token="small" tone="muted">
          {note}
        </Text>
      ) : null}
    </View>
  );
});

// /treaty/{congress}/{number}[/{suffix}]
export function TreatyScreen({ congress, number, suffix }: { congress: number; number: number; suffix?: string }) {
  const { q, name, m, page, actions, refs, failures, refresh, refreshing } = useTreaty({ congress, number, suffix });
  return (
    <Main q={{ ...q, data: page && m && { page, m } }} header={name} title={`Treaty Document ${congress}-${number}${suffix ?? ''}`} msg="Loading the treaty…" notFound="Treaty not found." refreshing={refreshing} onRefresh={refresh}>
      {({ page, m }) => {
        const terms = m.indexTerms.filter(Boolean);
        return (
          <ScreenScroll title={name} band={<RecordHero number={page.number} title={page.title} status={page.status} actions={<HeroActions site={m.site} />} />} onRefresh={refresh} refreshing={refreshing}>
            <VoteBody>
              <Parts parts={m.parts} />
              <DetailLayout
                aside={
                  <>
                    <GlanceFrame facts={page.facts} />
                    <LinksFrame title="Committees and documents" groups={linkGroups(m.linked)} />
                    <Failures list={failures} />
                  </>
                }
              >
                <Progress loading={actions.loading} steps={page.steps} label="Treaty progress" />
                {m.formal ? (
                  <RecordSection title="Formal title">
                    <Text token="reading" family="serif">
                      {m.formal}
                    </Text>
                  </RecordSection>
                ) : null}
                {m.resolution ? <Resolution html={m.resolution} long={m.resolutionLong} /> : null}
                <RollCallsPanel title="The vote" refs={refs} loading={actions.loading} />
                <History title="What the Senate did" state={actions} history={page.history} congress={m.actionsCongress} onRetry={refresh} />
                {terms.length > 0 && (
                  <RecordSection title="Index terms">
                    <View>
                      {terms.map((x, i) => (
                        <Text key={i}>{x}</Text>
                      ))}
                    </View>
                  </RecordSection>
                )}
              </DetailLayout>
              <PageEnd more={page.more} apiPath={m.apiPath} />
            </VoteBody>
          </ScreenScroll>
        );
      }}
    </Main>
  );
}

// The whole document and each part, the one shown marked.
function Parts({ parts }: { parts: { key: string; label: string; href: string; current: boolean }[] }) {
  const t = useTheme();
  const open = useOpen();
  if (!parts.length) return null;
  return (
    <View accessibilityLabel="Treaty parts" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 24, rowGap: 4 }}>
      <Text tone="muted">This treaty was split into parts:</Text>
      {parts.map(({ key, label, href, current }) => (
        <Pressable
          key={key}
          accessibilityRole="link"
          accessibilityState={{ selected: current }}
          onPress={() => !current && open(href)}
          style={({ pressed }) => ({ minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: current ? t.colors.accent : 'transparent', opacity: pressed ? 0.6 : 1 })}
        >
          <Text weight={current ? 700 : 400} tone={current ? 'text' : 'accent'} style={current ? undefined : { textDecorationLine: 'underline' }}>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

// The resolution of ratification, folded to a few lines when it's long.
function Resolution({ html, long }: { html: string; long: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <RecordSection title="Resolution of ratification">
      <View testID="resolution" style={long && !open ? { maxHeight: 160, overflow: 'hidden' } : { maxHeight: undefined, overflow: 'visible' }}>
        <SafeHtml html={html} family="serif" />
      </View>
      {long && (
        <Button variant="quiet" onPress={() => setOpen((o) => !o)} aria-expanded={open} style={{ alignSelf: 'flex-start' }}>
          {open ? 'Show less' : 'Show all'}
        </Button>
      )}
    </RecordSection>
  );
}
