import { type ReactNode } from 'react';
import { View } from 'react-native';
import type { RecordGroup } from '@congress/core/browse/details';
import type { PageHistory, PageLink } from '@congress/core/browse/recordPage';
import { safeUrl } from '@congress/core/format';
import { ActionList, Button, FactList, Frame, Notice, RecordHero, RecordSection } from '@congress/ui';
import { MIN_TOUCH, Text, useTheme } from '@congress/ui/native';
import { openExternal } from '~/components/common';
import { FrameLink } from '../bill/frames';
import { CitedText, ScreenScroll, SourceCard, useOpen } from '../kit';
import { KeptRecord, Part, type PartState } from '../refreshFailed';
import { VoteBody } from '../votes/RollCallScreens';
import { Failed } from './kit';

// The pieces the record pages are built from (the web's details/pageParts.tsx, and Main from
// details/shared.tsx), over the `page` data of the @congress/core/browse hooks. A screen built
// with them puts a RecordHero in ScreenScroll's `band` and these in a VoteBody.

/**
 * A record page while there is no record: the band with the kind of record, then loading, the
 * failure with "Try again", or `notFound`. With the record, only `children(data)`, which draws
 * its own ScreenScroll.
 */
export function Main<T>({
  q,
  title,
  header,
  msg,
  notFound,
  refreshing,
  onRefresh,
  children,
}: {
  q: { data?: T; error?: unknown; isLoading: boolean; refetch?: () => unknown };
  /** The h1 while there is no record; by default the kind of record `notFound` names. */
  title?: string;
  /** The navigation header's title while there is no record; by default the h1. */
  header?: string;
  msg: string;
  notFound: string;
  refreshing?: boolean;
  onRefresh?: () => void;
  children: (d: T) => ReactNode;
}) {
  if (!q.isLoading && q.data)
    return (
      <KeptRecord error={q.error} onRetry={q.refetch && (() => void q.refetch!())}>
        {children(q.data)}
      </KeptRecord>
    );
  const kind = /^(.+) not found\.$/.exec(notFound)?.[1];
  const heading = title ?? kind ?? 'Record';
  return (
    <ScreenScroll title={header ?? heading} band={<RecordHero title={heading} />} refreshing={refreshing} onRefresh={onRefresh}>
      <VoteBody>
        {q.isLoading ? <Notice>{msg}</Notice> : q.error ? <Failed error={q.error} onRetry={q.refetch && (() => void q.refetch!())} /> : <Notice urgent>{notFound}</Notice>}
      </VoteBody>
    </ScreenScroll>
  );
}

/** The controls under the band's sentence; sharing is the header's button. */
export function HeroActions({ site }: { site?: string | null }) {
  const url = safeUrl(site);
  if (!url) return null;
  return (
    <Button onPress={() => openExternal(url)} accessibilityHint="Opens outside the app">
      Open on congress.gov
    </Button>
  );
}

/** A fact's value is `values` (one to a line), `links` (in a row) or plain `value`. */
export type Glance = {
  label: string;
  values?: { text: string; href?: string | null }[];
  links?: { label: string; href?: string | null }[];
  value?: ReactNode;
};

// A link when there is somewhere to go, else the words.
function MaybeLink({ text, href, row }: { text: string; href?: string | null; row?: boolean }) {
  const open = useOpen();
  return href ? <FrameLink text={text} onPress={() => open(href)} row={row} /> : <Text style={row ? { paddingVertical: 10 } : undefined}>{text}</Text>;
}

/** "At a glance": nothing without facts. */
export function GlanceFrame({ facts }: { facts: Glance[] }) {
  if (!facts.length) return null;
  return (
    <Frame title="At a glance">
      <FactList
        facts={facts.map((f) => ({
          label: f.label,
          value: f.values ? (
            <View style={{ alignItems: 'flex-start', gap: 12 }}>
              {f.values.map((v, i) => (
                <MaybeLink key={i} text={v.text} href={v.href} />
              ))}
            </View>
          ) : f.links ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 4, rowGap: 12 }}>
              {f.links.map((l, i) => (
                <View key={i} style={{ flexDirection: 'row' }}>
                  <MaybeLink text={l.label} href={l.href} />
                  {i < f.links!.length - 1 && <Text>,</Text>}
                </View>
              ))}
            </View>
          ) : (
            f.value
          ),
        }))}
      />
    </Frame>
  );
}

export type LinkGroup = { heading?: string; items: { key?: string; label: string; href?: string | null; sub?: string | null }[] };

/** A frame of links: each with its own words under it, or a heading over each group. Nothing while every group is empty. */
export function LinksFrame({ title, groups }: { title: string; groups: LinkGroup[] }) {
  const t = useTheme();
  const shown = groups.filter((g) => g.items.length);
  if (!shown.length) return null;
  return (
    <Frame title={title}>
      {shown.map((g, i) => (
        <View key={g.heading ?? i} style={{ borderTopWidth: 1, borderTopColor: t.colors.border, paddingVertical: 12 }}>
          {g.heading ? (
            <Text token="small" tone="muted" accessibilityRole="header">
              {g.heading}
            </Text>
          ) : null}
          {g.items.map((it, j) => (
            <View key={it.key ?? j}>
              <MaybeLink text={it.label} href={it.href} row />
              {it.sub ? <Text tone="muted">{it.sub}</Text> : null}
            </View>
          ))}
        </View>
      ))}
    </Frame>
  );
}

/** A record's linked groups, headed by their section names. */
export const linkGroups = (groups: RecordGroup[]): LinkGroup[] => groups.map((g) => ({ heading: g.section, items: g.items }));

/** What happened, newest first: rows while the actions load, and a way to try again. */
export function History({ title, state, history, congress, onRetry }: { title: string; state: PartState & { retry?: () => void }; history: PageHistory[]; congress: number; onRetry: () => void }) {
  const open = useOpen();
  const body =
    !state.loading && !state.error && !history.length ? null : (
      <Part state={state} label={`Loading ${title.toLowerCase()}`} onRetry={state.retry ?? onRetry}>
        {() =>
          (
            <ActionList
              actions={history.map((h) => ({
                date: h.date,
                text: (
                  <Text token="reading" family="serif">
                    <CitedText text={h.text} congress={congress} date={h.isoDate} token="reading" family="serif" />
                    {h.vote ? ' ' : null}
                    {h.vote ? (
                      <Text token="reading" family="serif" tone="accent" accessibilityRole="link" onPress={() => open(h.vote!.href)} style={{ textDecorationLine: 'underline' }}>
                        {/* No-break spaces: "Senate vote 274" stays together. */}
                        {h.vote.label.replace(/ /g, '\u00a0')}
                      </Text>
                    ) : null}
                  </Text>
                ),
                official: h.official ? <CitedText text={h.official} congress={congress} date={h.isoDate} token="small" tone="muted" /> : undefined,
              }))}
            />
          )
        }
      </Part>
    );
  return <RecordSection title={title}>{body}</RecordSection>;
}

/** The end of the page: the way to the rest of its kind, then where it came from. */
export function PageEnd({ more, apiPath }: { more: PageLink; apiPath: string }) {
  const open = useOpen();
  return (
    <View style={{ gap: 20 }}>
      <View style={{ minHeight: MIN_TOUCH, alignItems: 'flex-start', justifyContent: 'center' }}>
        <FrameLink text={more.label} onPress={() => open(more.href)} row />
      </View>
      <SourceCard apiPath={apiPath} framed={false} />
    </View>
  );
}
