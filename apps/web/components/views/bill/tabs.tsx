'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  useGetBillSummariesQuery,
  useGetBillTextsQuery,
  type GetBillRelatedBillsApiResponse,
  type GetBillSummariesApiArg,
  type GetBillTextsApiArg,
} from '@congress/api/generated';
import type { BillAction, BillAmendment, BillCosponsor, BillDetail } from '@congress/api/types';
import { Avatar, Button, Party, Pill, SegmentedControl } from '@congress/ui';
import type { AsyncState } from '@congress/core/fetching';
import { linkCitations } from '@/lib/citations';
import { amdtLabel, clip, day, label, ordinal, partyKey, safeUrl } from '@congress/core/format';
import { amendmentHref, apiHref, billHref, memberHref } from '@congress/core/routes';
import { sponsorName, sponsorTag } from '../../bills';
import { Empty, ErrorBox, Loading, photoUrl, SafeHtml } from '../../ui';
import { amendmentOutcome } from './charts';

// The bill page's tab panels (Votes is in ./votes).

// Rows in a tab: dividers between, the standard inset.
const row = 'border-t border-line px-5 py-3 first:border-t-0 md:px-6';

// ---------- actions ----------

// Which chamber (or the President) an action belongs to, from its source system and type.
function actionChamber(a: BillAction): string {
  if (a.type === 'President' || a.type === 'BecameLaw' || a.type === 'Veto') return 'President';
  const src = a.sourceSystem?.name || '';
  if (/house/i.test(src)) return 'House';
  if (/senate/i.test(src)) return 'Senate';
  return '';
}

const FIRST_ACTIONS = 25;

export function ActionsTab({ actions, congress }: { actions: BillAction[]; congress: number }) {
  const [all, setAll] = useState(false);
  // Newest first, as congress.gov lists them.
  const sorted = useMemo(() => [...actions].sort((a, b) => String(b.actionDate).localeCompare(String(a.actionDate)) || String(b.actionTime ?? '').localeCompare(String(a.actionTime ?? ''))), [actions]);
  if (!sorted.length) return <Empty>No actions recorded yet.</Empty>;
  const shown = all ? sorted : sorted.slice(0, FIRST_ACTIONS);
  return (
    <>
      <ol className="m-0 list-none p-0 py-1">
        {shown.map((a, i) => (
          <li key={i} className={`grid gap-x-4 gap-y-1 text-control md:grid-cols-[110px_84px_minmax(0,1fr)] ${row}`}>
            <span className="num text-muted max-md:text-small">
              {day(a.actionDate)}
              <span className="md:hidden">{actionChamber(a) && ` · ${actionChamber(a)}`}</span>
            </span>
            <span className="text-label tracking-caps text-muted uppercase max-md:hidden">{actionChamber(a)}</span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span>{linkCitations(a.text, congress, a.actionDate)}</span>
              {!!a.committees?.length && (
                <span className="text-small text-muted">
                  {a.committees.map((c, j) => (
                    <span key={j}>
                      {j > 0 && ', '}
                      {apiHref(c.url) ? <Link href={apiHref(c.url)!}>{c.name}</Link> : c.name}
                    </span>
                  ))}
                </span>
              )}
            </span>
          </li>
        ))}
      </ol>
      {sorted.length > FIRST_ACTIONS && (
        <div className="border-t border-line px-3 py-2 md:px-4">
          <Button variant="quiet" onPress={() => setAll((x) => !x)} aria-expanded={all}>
            {all ? 'Fewer actions' : `All actions (${sorted.length.toLocaleString()})`}
          </Button>
        </div>
      )}
    </>
  );
}

// ---------- cosponsors ----------

function PersonCard({ c }: { c: BillCosponsor }) {
  const sub = [
    c.state && `${c.state}${c.district ? '-' + c.district : ''}`,
    c.sponsorshipWithdrawnDate ? `withdrew ${day(c.sponsorshipWithdrawnDate)}` : c.isOriginalCosponsor ? 'original cosponsor' : c.sponsorshipDate && `joined ${day(c.sponsorshipDate)}`,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Link className={`person ${c.sponsorshipWithdrawnDate ? 'opacity-55' : ''}`} href={memberHref(c.bioguideId)}>
      <Party party={c.party} />
      <span>
        <span className="font-medium">{sponsorName(c)}</span>
        <br />
        <span className="text-small text-muted">{sub}</span>
      </span>
    </Link>
  );
}

type Sponsor = NonNullable<BillDetail['sponsors']>[number];

export function CosponsorsTab({ sponsor, count, state: q }: { sponsor?: Sponsor; count: number; state: AsyncState<BillCosponsor[]> }) {
  const [filter, setFilter] = useState<string>('all');
  const cosponsors = q.data || [];
  const active = cosponsors.filter((c) => !c.sponsorshipWithdrawnDate);
  const withdrawn = cosponsors.filter((c) => c.sponsorshipWithdrawnDate);
  const parties = new Set(active.map((c) => partyKey(c.party)));
  const list = (filter === 'withdrawn' ? withdrawn : active).filter((c) => filter === 'all' || filter === 'withdrawn' || partyKey(c.party) === filter);
  const filters: [string, string][] = [['all', 'All'], ['D', 'Dem'], ['R', 'Rep']];
  if (parties.has('I')) filters.push(['I', 'Ind']);
  if (withdrawn.length) filters.push(['withdrawn', `Withdrawn (${withdrawn.length})`]);

  return (
    <div className="flex flex-col gap-4">
      {sponsor && (
        <Link className="flex items-center gap-3.5 rounded-card bg-surface-2 p-3.5 text-ink hover:no-underline" href={memberHref(sponsor.bioguideId)}>
          <Avatar url={photoUrl(sponsor.bioguideId)} name={sponsor.fullName} />
          <span className="flex flex-col">
            <span className="text-small text-muted">Sponsor</span>
            <span className="font-semibold">{sponsorName(sponsor)}</span>
          </span>
          <Party party={sponsor.party} className="ml-auto">
            {sponsorTag(sponsor)}
          </Party>
        </Link>
      )}
      {count === 0 ? (
        <Empty>No cosponsors.</Empty>
      ) : q.loading ? (
        <Loading msg="Loading cosponsors…" />
      ) : q.error ? (
        <ErrorBox error={q.error} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="font-sans text-control font-semibold">
              {active.length.toLocaleString()} active cosponsor{active.length === 1 ? '' : 's'}
            </h3>
            <SegmentedControl aria-label="Show cosponsors" className="ml-auto" options={filters} value={filter} onChange={setFilter} />
          </div>
          {list.length ? (
            <div className="people">
              {list.map((c) => (
                <PersonCard key={`${c.bioguideId}-${c.sponsorshipDate}`} c={c} />
              ))}
            </div>
          ) : (
            <Empty>No cosponsors{filter === 'all' ? '' : ' in this group'}.</Empty>
          )}
        </>
      )}
    </div>
  );
}

// ---------- amendments ----------

const OUTCOME_TONE = { Adopted: 'law', Rejected: 'bad', Other: 'neutral' } as const;

export function AmendmentsTab({ count, state: q, congress }: { count: number; state: AsyncState<BillAmendment[]>; congress: number }) {
  if (!count) return <Empty>No amendments.</Empty>;
  if (q.loading) return <Loading msg="Loading amendments…" />;
  if (q.error) return <ErrorBox error={q.error} />;
  const list = [...(q.data || [])].sort((a, b) => String(b.latestAction?.actionDate ?? '').localeCompare(String(a.latestAction?.actionDate ?? '')));
  return (
    <>
      <ul className="m-0 list-none p-0 py-1">
        {list.map((a) => {
          const outcome = amendmentOutcome(a.latestAction?.text);
          return (
            <li key={`${a.type}-${a.number}`} className={`flex flex-col gap-1 ${row}`}>
              <span className="flex flex-wrap items-center gap-2.5">
                <Link href={amendmentHref(a.congress ?? congress, a.type, a.number)} className="num font-bold">
                  {amdtLabel(a.type, a.number)}
                </Link>
                {outcome !== 'Other' && <Pill tone={OUTCOME_TONE[outcome]}>{outcome}</Pill>}
                {a.latestAction?.actionDate && <span className="num ml-auto text-small text-muted">{day(a.latestAction.actionDate)}</span>}
              </span>
              {(a.purpose || a.description) && <span className="text-control">{clip(a.purpose || a.description, 300)}</span>}
              {a.latestAction?.text && <span className="text-small text-muted">{linkCitations(a.latestAction.text, congress, a.latestAction.actionDate)}</span>}
            </li>
          );
        })}
      </ul>
      {list.length < count && <p className="m-0 border-t border-line px-5 py-3 text-small text-muted md:px-6">Showing the first {list.length.toLocaleString()} of {count.toLocaleString()}.</p>}
    </>
  );
}

// ---------- summaries ----------

export function SummariesTab({ arg }: { arg: GetBillSummariesApiArg }) {
  const q = useGetBillSummariesQuery(arg);
  const list = useMemo(() => [...(q.data?.summaries || [])].sort((a, b) => String(b.updateDate).localeCompare(String(a.updateDate))), [q.data]);
  if (q.isLoading) return <Loading msg="Loading summaries…" />;
  if (q.error) return <ErrorBox error={q.error} />;
  if (!list.length) return <Empty>No CRS summary yet. Summaries are written by the Congressional Research Service and often lag introduction by weeks.</Empty>;
  const [latest, ...older] = list;
  const head = (s: (typeof list)[number]) => `${s.actionDesc || 'Summary'} · ${day(s.actionDate)}`;
  return (
    <div className="flex flex-col gap-3">
      <div className="text-small text-muted">{head(latest)} · Congressional Research Service</div>
      <SafeHtml html={latest.text || ''} />
      {older.map((s, i) => (
        <details key={i} className="border-t border-line pt-3">
          <summary className="cursor-pointer text-control font-medium">{head(s)}</summary>
          <SafeHtml html={s.text || ''} />
        </details>
      ))}
    </div>
  );
}

// ---------- text ----------

export function TextTab({ arg }: { arg: GetBillTextsApiArg }) {
  const q = useGetBillTextsQuery(arg);
  const list = useMemo(() => [...(q.data?.textVersions || [])].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? ''))), [q.data]);
  if (q.isLoading) return <Loading msg="Loading text versions…" />;
  if (q.error) return <ErrorBox error={q.error} />;
  if (!list.length) return <Empty>No text published yet.</Empty>;
  return (
    <ul className="m-0 list-none p-0 py-1">
      {list.map((t, i) => (
        <li key={i} className={`flex flex-wrap items-baseline gap-x-4 gap-y-1 ${row}`}>
          <span className="text-control font-medium">{t.type || 'Text'}</span>
          {t.date && <span className="num text-small text-muted">{day(t.date)}</span>}
          <span className="flex flex-wrap gap-3 text-control md:ml-auto">
            {(t.formats || [])
              .filter((f) => safeUrl(f.url))
              .map((f) => (
                <a key={f.url} href={safeUrl(f.url)!} target="_blank" rel="noopener">
                  {f.type || 'Link'} ↗
                </a>
              ))}
          </span>
        </li>
      ))}
    </ul>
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
  if (!count) return <Empty>No related bills.</Empty>;
  if (q.isLoading || (q.isFetching && !q.data)) return <Loading msg="Loading related bills…" />;
  if (q.error) return <ErrorBox error={q.error} />;
  const list = q.data?.relatedBills || [];
  return (
    <ul className="m-0 list-none p-0 py-1">
      {list.map((r) => {
        const latest = r.latestAction ?? r.lastestAction;
        return (
          <li key={`${r.congress}-${r.type}-${r.number}`} className={`flex flex-col gap-1 ${row}`}>
            <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <Link href={billHref(r.congress, r.type, r.number)} className="num font-bold">
                {label(r.type, r.number)}
              </Link>
              {r.congress !== congress && <span className="text-small text-muted">{ordinal(Number(r.congress))} Congress</span>}
              {r.relationshipDetails?.map((d, i) => (
                <Pill key={i}>{d.type}</Pill>
              ))}
            </span>
            {r.title && <span className="text-control">{r.title}</span>}
            {latest?.text && (
              <span className="text-small text-muted">
                <span className="num text-ink">{day(latest.actionDate)}</span> · {latest.text}
              </span>
            )}
            {!!r.relationshipDetails?.length && (
              <span className="text-small text-muted">Identified by {[...new Set(r.relationshipDetails.map((d) => d.identifiedBy).filter(Boolean))].join(', ')}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

