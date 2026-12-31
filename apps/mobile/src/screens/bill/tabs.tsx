import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { GetBillRelatedBillsApiResponse, GetBillSummariesApiArg, GetBillTextsApiArg } from '@congress/api/generated';
import type { BillAmendment, BillCosponsor } from '@congress/api/types';
import { toError, type AsyncState } from '@congress/core/fetching';
import {
  billAmendmentRows,
  billCosponsorView,
  billRelatedRows,
  billTextRows,
  shownOfLine,
  summaryHeading,
  useBillSummaries,
  useBillTexts,
  type CosponsorFilter,
  type CosponsorRow,
} from '@congress/core/views/bill';
import { BILL_TAB_WORDS as WORDS, FROM_CRS, SHOW_COSPONSORS } from '@congress/core/views/billWords';
import { LoadingRows, Notice, RadioGroup, RecordList } from '@congress/ui';
import { keepTags, MIN_TOUCH, Text, useLargeText, useTheme } from '@congress/ui/native';
import { openExternal } from '~/components/common';
import { SafeHtml } from '~/components/SafeHtml';
import { CitedText, RowLink, useOpen } from '../kit';
import { LineLink } from './story';

// The bill screen's tab panels (apps/web/components/views/bill/tabs.tsx): hairlines between
// rows, words rather than tags. The rows' words are @congress/core/views/bill's. Actions and
// votes are sections of the page (./story).

/** A hairline above each row but the first. */
function useRowLine() {
  const t = useTheme();
  return (first: boolean) => (first ? { paddingBottom: 16 } : { paddingVertical: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border });
}

const Empty = ({ children }: { children: ReactNode }) => <Notice>{children}</Notice>;
const Failed = ({ title, error }: { title: string; error: unknown }) => (
  <Notice urgent title={title}>
    {toError(error).message}
  </Notice>
);

// ---------- cosponsors ----------

function Cosponsor({ c }: { c: CosponsorRow }) {
  const t = useTheme();
  return (
    <RowLink
      href={c.href}
      label={[c.name, c.who, c.when].filter(Boolean).join(', ')}
      testID="member-row"
      style={{ minHeight: MIN_TOUCH, gap: 2, paddingVertical: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border }}
    >
      <Text tone="accent" style={{ textDecorationLine: 'underline' }}>
        {c.name}
      </Text>
      <Text token="small" tone="muted">
        {c.who}
      </Text>
      <Text token="small" tone="muted">
        {c.when}
      </Text>
    </RowLink>
  );
}

export function CosponsorsTab({ count, state: q }: { count: number; state: AsyncState<BillCosponsor[]> }) {
  const t = useTheme();
  const large = useLargeText();
  const [filter, setFilter] = useState<CosponsorFilter>('all');
  if (count === 0) return <Empty>{WORDS.cosponsors.empty}</Empty>;
  if (q.loading) return <LoadingRows label={WORDS.cosponsors.loading} />;
  if (q.error) return <Failed title={WORDS.cosponsors.failed} error={q.error} />;
  const view = billCosponsorView(q.data ?? [], filter);
  const columns = large || t.step === 'phone' ? 1 : t.step === 'tablet' ? 2 : 3;
  // The support chart goes above the choices when it moves into this tab.
  return (
    <View style={{ gap: 16 }}>
      <RadioGroup label={SHOW_COSPONSORS} options={view.filters} value={filter} onChange={setFilter} />
      <Text weight={700} accessibilityRole="header">
        {view.countLine}
      </Text>
      {view.rows.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {view.rows.map((c) => (
            <View key={c.key} style={{ width: `${100 / columns}%`, paddingRight: columns > 1 ? 24 : 0 }}>
              <Cosponsor c={c} />
            </View>
          ))}
        </View>
      ) : (
        <Empty>{view.empty}</Empty>
      )}
    </View>
  );
}

// ---------- amendments ----------

export function AmendmentsTab({ count, state: q, congress }: { count: number; state: AsyncState<BillAmendment[]>; congress: number }) {
  const t = useTheme();
  const open = useOpen();
  const line = useRowLine();
  if (!count) return <Empty>{WORDS.amendments.empty}</Empty>;
  if (q.loading) return <LoadingRows label={WORDS.amendments.loading} />;
  if (q.error) return <Failed title={WORDS.amendments.failed} error={q.error} />;
  const rows = billAmendmentRows(q.data ?? [], congress);
  const short = shownOfLine(rows.length, count);
  return (
    <View>
      {rows.map((a, i) => (
        <View key={a.key} style={[line(i === 0), { gap: 4 }]}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 }}>
            <LineLink text={a.number} weight={700} onPress={() => open(a.href)} />
            {a.outcome ? <Text weight={700}>{a.outcome}</Text> : null}
            {a.date ? (
              <Text token="small" tone="muted" num style={{ marginLeft: 'auto' }}>
                {a.date}
              </Text>
            ) : null}
          </View>
          {a.purpose ? <Text>{keepTags(a.purpose)}</Text> : null}
          {a.action ? <CitedText text={keepTags(a.action) as string} congress={congress} date={a.isoDate} token="small" tone="muted" /> : null}
        </View>
      ))}
      {short ? (
        <Text token="small" tone="muted" style={{ paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border }}>
          {short}
        </Text>
      ) : null}
    </View>
  );
}

// ---------- summaries ----------

export function SummariesTab({ arg }: { arg: GetBillSummariesApiArg }) {
  const t = useTheme();
  const { q, list } = useBillSummaries(arg);
  const [openIdx, setOpenIdx] = useState<Set<number>>(new Set());
  if (q.isLoading) return <LoadingRows label={WORDS.summaries.loading} />;
  if (q.error) return <Failed title={WORDS.summaries.failed} error={q.error} />;
  if (!list.length) return <Empty>{WORDS.summaries.empty}</Empty>;
  const [latest, ...older] = list;
  return (
    <View style={{ gap: 16 }}>
      <Text token="small" tone="muted">
        {summaryHeading(latest)}. {FROM_CRS}
      </Text>
      <SafeHtml html={latest.text || ''} />
      {older.map((s, i) => {
        const on = openIdx.has(i);
        const word = on ? 'Hide' : 'Show';
        return (
          <View key={i} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border, paddingTop: 12, gap: 10 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${summaryHeading(s)}, ${word}`}
              accessibilityState={{ expanded: on }}
              onPress={() => setOpenIdx((m) => (m.has(i) ? new Set([...m].filter((x) => x !== i)) : new Set(m).add(i)))}
              style={{ minHeight: MIN_TOUCH, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12 }}
            >
              <Text>{summaryHeading(s)}</Text>
              <Text tone="accent" style={{ textDecorationLine: 'underline' }}>
                {word}
              </Text>
            </Pressable>
            {on && <SafeHtml html={s.text || ''} />}
          </View>
        );
      })}
    </View>
  );
}

// ---------- text ----------

export function TextTab({ arg, refreshKey }: { arg: GetBillTextsApiArg; refreshKey?: number }) {
  const line = useRowLine();
  const { q, list } = useBillTexts(arg, refreshKey);
  if (q.isLoading) return <LoadingRows label={WORDS.text.loading} />;
  if (q.error) return <Failed title={WORDS.text.failed} error={q.error} />;
  if (!list.length) return <Empty>{WORDS.text.empty}</Empty>;
  return (
    <View>
      {billTextRows(list).map((v, i) => (
        <View key={i} style={[line(i === 0), { gap: 4 }]}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 16 }}>
            <Text>{v.type}</Text>
            {v.date ? (
              <Text token="small" tone="muted" num>
                {v.date}
              </Text>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 }}>
            {v.formats.map((f) => (
              <Pressable
                key={f.url}
                accessibilityRole="link"
                accessibilityHint="Opens outside the app"
                onPress={() => openExternal(f.url)}
                style={({ pressed }) => [{ minHeight: MIN_TOUCH, minWidth: MIN_TOUCH, justifyContent: 'center' }, pressed && { opacity: 0.6 }]}
              >
                <Text tone="accent" style={{ textDecorationLine: 'underline' }}>
                  {f.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

// ---------- related bills ----------

export function RelatedTab({
  count,
  query: q,
  congress,
}: {
  count: number;
  query: { data?: GetBillRelatedBillsApiResponse; isLoading: boolean; isFetching: boolean; error?: unknown };
  congress: number;
}) {
  if (!count) return <Empty>{WORDS.related.empty}</Empty>;
  if (q.isLoading || (q.isFetching && !q.data)) return <LoadingRows label={WORDS.related.loading} />;
  if (q.error) return <Failed title={WORDS.related.failed} error={q.error} />;
  return (
    <RecordList
      statusLayout="sentence"
      records={billRelatedRows(q.data?.relatedBills ?? [], congress).map((r) => ({
        key: r.key,
        // Without a title the number takes its place, so that the row still has a link.
        number: r.title ? [r.number, r.congress].filter(Boolean).join(', ') : r.congress,
        title: r.title || r.number,
        href: r.href,
        meta: [r.relationship, r.identifiedBy].filter(Boolean).join(' · '),
        status: keepTags(r.action),
        date: r.date,
        testID: 'bill-row',
      }))}
    />
  );
}
