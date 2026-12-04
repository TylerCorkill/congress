import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { GetBillRelatedBillsApiResponse, GetBillSummariesApiArg, GetBillTextsApiArg } from '@congress/api/generated';
import type { BillAction, BillAmendment, BillCosponsor, BillDetail } from '@congress/api/types';
import { sponsorName, sponsorTag } from '@congress/core/bills';
import type { AsyncState } from '@congress/core/fetching';
import { amdtLabel, clip, day, label, ordinal, partyKey, safeUrl } from '@congress/core/format';
import { amendmentHref, apiHref, billHref, memberHref } from '@congress/core/routes';
import { actionChamber, actionsNewestFirst, billAmendmentOutcome, useBillSummaries, useBillTexts } from '@congress/core/views/bill';
import { Avatar, Button, Empty, Loading, Party, Pill, SegmentedControl } from '@congress/ui';
import { MIN_TOUCH, Text, useTheme } from '@congress/ui/native';
import { ErrorBox, openExternal, photoUrl } from '~/components/common';
import { SafeHtml } from '~/components/SafeHtml';
import { CitedText, RowLink, rowStyle, TextLink, useOpen } from '../kit';

// The bill screen's tab panels (apps/web/components/views/bill/tabs.tsx; Votes is ./votes).

const pad = { paddingHorizontal: 20, paddingVertical: 20, gap: 16 } as const;

// ---------- actions ----------

const FIRST_ACTIONS = 25;

export function ActionsTab({ actions, congress }: { actions: BillAction[]; congress: number }) {
  const t = useTheme();
  const open = useOpen();
  const [all, setAll] = useState(false);
  const sorted = useMemo(() => actionsNewestFirst(actions), [actions]);
  if (!sorted.length) return <Empty>No actions recorded yet.</Empty>;
  const shown = all ? sorted : sorted.slice(0, FIRST_ACTIONS);
  return (
    <View>
      {shown.map((a, i) => {
        const ch = actionChamber(a);
        return (
          <View key={i} style={[rowStyle(t, i === 0), t.wide && { flexDirection: 'row', gap: 16 }]}>
            <Text token={t.wide ? 'control' : 'small'} tone="muted" num style={t.wide ? { width: 110 } : undefined}>
              {day(a.actionDate)}
              {!t.wide && ch ? ` · ${ch}` : ''}
            </Text>
            {t.wide && (
              <Text token="label" tone="muted" caps style={{ width: 84 }}>
                {ch}
              </Text>
            )}
            <View style={{ flex: t.wide ? 1 : undefined, gap: 2 }}>
              <CitedText text={a.text} congress={congress} date={a.actionDate} />
              {a.committees?.length ? (
                <Text token="small" tone="muted">
                  {a.committees.map((c, j) => {
                    const href = apiHref(c.url);
                    return (
                      <Text key={j} token="small" tone={href ? 'accent' : 'muted'} accessibilityRole={href ? 'link' : undefined} onPress={href ? () => open(href) : undefined}>
                        {j > 0 ? ', ' : ''}
                        {c.name}
                      </Text>
                    );
                  })}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
      {sorted.length > FIRST_ACTIONS && (
        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Button variant="quiet" onPress={() => setAll((x) => !x)} testID="all-actions">
            {all ? 'Fewer actions' : `All actions (${sorted.length.toLocaleString()})`}
          </Button>
        </View>
      )}
    </View>
  );
}

// ---------- cosponsors ----------

function PersonCard({ c }: { c: BillCosponsor }) {
  const t = useTheme();
  const sub = [
    c.state && `${c.state}${c.district ? '-' + c.district : ''}`,
    c.sponsorshipWithdrawnDate ? `withdrew ${day(c.sponsorshipWithdrawnDate)}` : c.isOriginalCosponsor ? 'original cosponsor' : c.sponsorshipDate && `joined ${day(c.sponsorshipDate)}`,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <RowLink
      href={memberHref(c.bioguideId)}
      label={`${sponsorName(c)}, ${partyKey(c.party)}. ${sub}`}
      testID="member-row"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.surface2, opacity: c.sponsorshipWithdrawnDate ? 0.55 : 1 }}
    >
      <Party style={{ alignSelf: 'center' }} party={c.party} />
      <View style={{ flex: 1 }}>
        <Text weight={500}>{sponsorName(c)}</Text>
        <Text token="small" tone="muted">
          {sub}
        </Text>
      </View>
    </RowLink>
  );
}

type Sponsor = NonNullable<BillDetail['sponsors']>[number];

export function CosponsorsTab({ sponsor, count, state: q }: { sponsor?: Sponsor; count: number; state: AsyncState<BillCosponsor[]> }) {
  const t = useTheme();
  const [filter, setFilter] = useState<string>('all');
  const cosponsors = q.data || [];
  const active = cosponsors.filter((c) => !c.sponsorshipWithdrawnDate);
  const withdrawn = cosponsors.filter((c) => c.sponsorshipWithdrawnDate);
  const parties = new Set(active.map((c) => partyKey(c.party)));
  const list = (filter === 'withdrawn' ? withdrawn : active).filter((c) => filter === 'all' || filter === 'withdrawn' || partyKey(c.party) === filter);
  const filters: [string, string][] = [
    ['all', 'All'],
    ['D', 'Dem'],
    ['R', 'Rep'],
  ];
  if (parties.has('I')) filters.push(['I', 'Ind']);
  if (withdrawn.length) filters.push(['withdrawn', `Withdrawn (${withdrawn.length})`]);

  return (
    <View style={pad}>
      {sponsor && (
        <RowLink
          href={memberHref(sponsor.bioguideId)}
          label={`Sponsor: ${sponsorName(sponsor)}, ${sponsorTag(sponsor)}`}
          testID="sponsor-card"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: t.radii.card, backgroundColor: t.colors.surface2, padding: 14 }}
        >
          <Avatar url={photoUrl(sponsor.bioguideId)} name={sponsor.fullName} />
          <View style={{ flex: 1 }}>
            <Text token="small" tone="muted">
              Sponsor
            </Text>
            <Text weight={600}>{sponsorName(sponsor)}</Text>
          </View>
          <Party style={{ alignSelf: 'center' }} party={sponsor.party}>{sponsorTag(sponsor)}</Party>
        </RowLink>
      )}
      {count === 0 ? (
        <Empty>No cosponsors.</Empty>
      ) : q.loading ? (
        <Loading msg="Loading cosponsors…" />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : (
        <>
          <View style={{ gap: 10 }}>
            <Text token="control" weight={600} accessibilityRole="header">
              {active.length.toLocaleString()} active cosponsor{active.length === 1 ? '' : 's'}
            </Text>
            <SegmentedControl aria-label="Show cosponsors" options={filters} value={filter} onChange={setFilter} />
          </View>
          {list.length ? (
            <View style={t.wide ? { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24 } : undefined}>
              {list.map((c) => (
                <View key={`${c.bioguideId}-${c.sponsorshipDate}`} style={t.wide ? { width: '47%' } : undefined}>
                  <PersonCard c={c} />
                </View>
              ))}
            </View>
          ) : (
            <Empty>No cosponsors{filter === 'all' ? '' : ' in this group'}.</Empty>
          )}
        </>
      )}
    </View>
  );
}

// ---------- amendments ----------

const OUTCOME_TONE = { Adopted: 'law', Rejected: 'bad', Other: 'neutral' } as const;

export function AmendmentsTab({ count, state: q, congress }: { count: number; state: AsyncState<BillAmendment[]>; congress: number }) {
  const t = useTheme();
  if (!count) return <Empty>No amendments.</Empty>;
  if (q.loading) return <Loading msg="Loading amendments…" />;
  if (q.error) return <ErrorBox error={q.error} />;
  const list = [...(q.data || [])].sort((a, b) => String(b.latestAction?.actionDate ?? '').localeCompare(String(a.latestAction?.actionDate ?? '')));
  return (
    <View>
      {list.map((a, i) => {
        const outcome = billAmendmentOutcome(a.latestAction?.text);
        return (
          <View key={`${a.type}-${a.number}`} style={rowStyle(t, i === 0)}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <TextLink href={amendmentHref(a.congress ?? congress, a.type, a.number)} weight={700}>
                {amdtLabel(a.type, a.number)}
              </TextLink>
              {outcome !== 'Other' && <Pill tone={OUTCOME_TONE[outcome]}>{outcome}</Pill>}
              {a.latestAction?.actionDate ? (
                <Text token="small" tone="muted" num style={{ marginLeft: 'auto' }}>
                  {day(a.latestAction.actionDate)}
                </Text>
              ) : null}
            </View>
            {a.purpose || a.description ? <Text token="control">{clip(a.purpose || a.description, 300)}</Text> : null}
            {a.latestAction?.text ? <CitedText text={a.latestAction.text} congress={congress} date={a.latestAction.actionDate} token="small" tone="muted" /> : null}
          </View>
        );
      })}
      {list.length < count && (
        <Text token="small" tone="muted" style={{ paddingHorizontal: 20, paddingVertical: 12 }}>
          Showing the first {list.length.toLocaleString()} of {count.toLocaleString()}.
        </Text>
      )}
    </View>
  );
}

// ---------- summaries ----------

export function SummariesTab({ arg }: { arg: GetBillSummariesApiArg }) {
  const t = useTheme();
  const { q, list } = useBillSummaries(arg);
  const [openIdx, setOpenIdx] = useState<Set<number>>(new Set());
  if (q.isLoading) return <Loading msg="Loading summaries…" />;
  if (q.error) return <ErrorBox error={q.error} />;
  if (!list.length) return <Empty>No CRS summary yet. Summaries are written by the Congressional Research Service and often lag introduction by weeks.</Empty>;
  const [latest, ...older] = list;
  const head = (s: (typeof list)[number]) => `${s.actionDesc || 'Summary'} · ${day(s.actionDate)}`;
  return (
    <View style={pad}>
      <Text token="small" tone="muted">
        {head(latest)} · Congressional Research Service
      </Text>
      <SafeHtml html={latest.text || ''} />
      {older.map((s, i) => {
        const on = openIdx.has(i);
        return (
          <View key={i} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border, paddingTop: 12, gap: 10 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: on }}
              onPress={() => setOpenIdx((m) => (m.has(i) ? new Set([...m].filter((x) => x !== i)) : new Set(m).add(i)))}
              style={{ minHeight: MIN_TOUCH, justifyContent: 'center' }}
            >
              <Text token="control" weight={500}>
                {on ? '▾' : '▸'} {head(s)}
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

export function TextTab({ arg }: { arg: GetBillTextsApiArg }) {
  const t = useTheme();
  const { q, list } = useBillTexts(arg);
  if (q.isLoading) return <Loading msg="Loading text versions…" />;
  if (q.error) return <ErrorBox error={q.error} />;
  if (!list.length) return <Empty>No text published yet.</Empty>;
  return (
    <View>
      {list.map((v, i) => (
        <View key={i} style={rowStyle(t, i === 0)}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 16 }}>
            <Text token="control" weight={500}>
              {v.type || 'Text'}
            </Text>
            {v.date ? (
              <Text token="small" tone="muted" num>
                {day(v.date)}
              </Text>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(v.formats || [])
              .filter((f) => safeUrl(f.url))
              .map((f) => (
                <Button key={f.url} onPress={() => openExternal(f.url)} accessibilityHint="Opens in the browser">
                  {`${f.type || 'Link'} ↗︎`}
                </Button>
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
  const t = useTheme();
  if (!count) return <Empty>No related bills.</Empty>;
  if (q.isLoading || (q.isFetching && !q.data)) return <Loading msg="Loading related bills…" />;
  if (q.error) return <ErrorBox error={q.error} />;
  const list = q.data?.relatedBills || [];
  return (
    <View>
      {list.map((r, i) => {
        const latest = r.latestAction ?? r.lastestAction;
        const name = label(r.type, r.number);
        const by = [...new Set((r.relationshipDetails || []).map((d) => d.identifiedBy).filter(Boolean))].join(', ');
        return (
          <RowLink
            key={`${r.congress}-${r.type}-${r.number}`}
            href={billHref(r.congress, r.type, r.number)}
            testID="bill-row"
            label={[name, r.congress !== congress ? `${ordinal(Number(r.congress))} Congress` : '', (r.relationshipDetails || []).map((d) => d.type).join(', '), r.title, latest?.text].filter(Boolean).join('. ')}
            style={rowStyle(t, i === 0)}
          >
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <Text weight={700} tone="accent" num>
                {name}
              </Text>
              {r.congress !== congress ? (
                <Text token="small" tone="muted">
                  {ordinal(Number(r.congress))} Congress
                </Text>
              ) : null}
              {r.relationshipDetails?.map((d, j) => (
                <Pill key={j}>{d.type}</Pill>
              ))}
            </View>
            {r.title ? <Text token="control">{r.title}</Text> : null}
            {latest?.text ? (
              <Text token="small" tone="muted">
                <Text token="small" num>
                  {day(latest.actionDate)}
                </Text>{' '}
                · {latest.text}
              </Text>
            ) : null}
            {by ? (
              <Text token="small" tone="muted">
                Identified by {by}
              </Text>
            ) : null}
          </RowLink>
        );
      })}
    </View>
  );
}
