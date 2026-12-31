'use client';

import { useMemo, useState } from 'react';
import {
  congressApi,
  useGetBillCommitteesQuery,
  useGetBillQuery,
  useGetBillRelatedBillsQuery,
  useGetBillSummariesQuery,
  useGetBillTextsQuery,
  type GetBillSummariesApiArg,
  type GetBillTextsApiArg,
} from '@congress/api/generated';
import type { BillAction, BillDetail } from '@congress/api/types';
import { stageText } from '../bills';
import { allPages, useAsync, useNow, useRefresh } from '../fetching';
import { currentCongress, day, label, ordinal, type BillType } from '../format';
import type { BillParams } from '../routeParams';
import { apiHref, billHref, voteHref, withParams } from '../routes';
import { billStatus } from '../sentences';
import { milestonesFromActions, progressFromActions, stagesFor, type Stage } from '../status';
import { useAppDispatch, useDemoKey } from '../store';
import type { Crumb, LinkedGroup } from '../ui';
import type { VoteRef } from '../votes';

// A bill's page (/bill/{congress}/{type}/{number}, params from parseBillRoute): useBill
// loads the bill and its whole action history; useBillPage derives the stage, progress,
// roll calls, tabs and linked records, and loads what the tabs and charts need. The web
// view is apps/web/components/views/BillView.tsx (tabs and charts in ./bill/).

export type { BillParams } from '../routeParams';
export type BillArg = { congress: number; billType: BillType; billNumber: number };
export type BillTab = 'actions' | 'cosponsors' | 'votes' | 'amendments' | 'summaries' | 'text' | 'related';

export function useBill({ congress, type, number }: BillParams) {
  const dispatch = useAppDispatch();
  const arg = useMemo<BillArg>(() => ({ congress, billType: type, billNumber: number }), [congress, type, number]);
  const [refreshKey, refresh] = useRefresh();
  const billQ = useGetBillQuery(arg);
  // Refresh refetches past the proxy's disk cache (forceRefetch sends Cache-Control: no-cache).
  const actionsQ = useAsync(
    () =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getBillActions.initiate({ ...arg, offset, limit }, { subscribe: false, forceRefetch: refreshKey > 0 })).unwrap(),
        (r) => r.actions,
      ),
    [congress, type, number, refreshKey],
  );
  // Keep showing the last actions while a refresh reloads them.
  const [kept, setKept] = useState<BillAction[]>();
  if (actionsQ.data && actionsQ.data !== kept) setKept(actionsQ.data);
  const actions = actionsQ.data ?? kept;

  const bill = billQ.data?.bill;
  const status: 'loading' | 'error' | 'ready' =
    billQ.isLoading || (!actions && actionsQ.loading) ? 'loading' : billQ.error || actionsQ.error || !bill || !actions ? 'error' : 'ready';
  return {
    arg,
    name: label(type, number),
    status,
    /** The error to show when status is 'error'. */
    error: billQ.error || actionsQ.error || 'Bill not found.',
    bill,
    actions,
    refreshKey,
    busy: billQ.isFetching || actionsQ.loading,
    onRefresh: () => {
      refresh();
      void billQ.refetch();
    },
  };
}

export function useBillPage({ bill, actions, arg, refreshKey }: { bill: BillDetail; actions: BillAction[]; arg: BillArg; refreshKey: number }) {
  const { congress, billType: type, billNumber: number } = arg;
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const [tab, setTab] = useState<BillTab>('actions');
  const name = label(type, number);

  // Actions are reported by several source systems; collapse duplicates.
  const uniqActions = useMemo(() => {
    const seen = new Set<string>();
    return actions.filter((a) => {
      const k = `${a.actionDate}|${a.text}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [actions]);
  const progress = useMemo(() => {
    const p = progressFromActions(actions);
    if (bill.laws?.length) p.reached.add('Law');
    return p;
  }, [actions, bill.laws]);
  // The header's sentence: the newest action that moved the bill, from the whole history.
  const now = useNow();
  const status = useMemo(
    () => billStatus({ type, congress, currentCongress: currentCongress(now), laws: bill.laws, introducedDate: bill.introducedDate }, actions, new Date(now)),
    [type, congress, bill.laws, bill.introducedDate, actions, now],
  );
  const stages = stagesFor(type, bill.originChamber);
  const current: Stage = bill.laws?.length ? 'Law' : progress.stage;

  // Roll-call votes, de-duplicated (the same vote is often attached to several actions).
  const votes = useMemo(() => {
    const out: VoteRef[] = [];
    const keys = new Set<string>();
    for (const a of uniqActions) {
      for (const v of a.recordedVotes || []) {
        const k = `${v.chamber}-${v.congress}-${v.sessionNumber}-${v.rollNumber}`;
        if (keys.has(k) || !v.rollNumber || !v.sessionNumber) continue;
        keys.add(k);
        out.push({
          chamber: v.chamber === 'Senate' ? 'Senate' : 'House',
          congress: v.congress ?? congress,
          session: v.sessionNumber,
          roll: v.rollNumber,
          label: a.text,
          date: a.actionDate,
          url: v.url,
        });
      }
    }
    return out;
  }, [uniqActions, congress]);

  const sponsor = bill.sponsors?.[0];
  const cosponsorCount = bill.cosponsors?.count ?? 0;
  const amendmentCount = bill.amendments?.count ?? 0;

  // Cosponsors feed the Cosponsors tab and the support charts. On the DEMO_KEY the charts
  // are off, so they load only when the tab is opened.
  const cosponsorsQ = useAsync(
    () =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getBillCosponsors.initiate({ ...arg, offset, limit }, { subscribe: false, forceRefetch: refreshKey > 0 })).unwrap(),
        (r) => r.cosponsors,
      ),
    [congress, type, number, refreshKey],
    cosponsorCount > 0 && (!demoKey || tab === 'cosponsors'),
  );
  const amendmentsQ = useAsync(
    () =>
      allPages(
        (offset, limit) => dispatch(congressApi.endpoints.getBillAmendments.initiate({ ...arg, offset, limit }, { subscribe: false, forceRefetch: refreshKey > 0 })).unwrap(),
        (r) => r.amendments,
      ),
    [congress, type, number, refreshKey],
    // On the DEMO_KEY the chart goes without its amendment marks: they load with the tab.
    amendmentCount > 0 && (!demoKey || tab === 'amendments'),
  );
  // Only the header's committee link and the rail use these, so the DEMO_KEY skips them.
  const committeesQ = useGetBillCommitteesQuery(arg, { skip: demoKey });
  const relatedCount = bill.relatedBills?.count ?? 0;
  const relatedQ = useGetBillRelatedBillsQuery({ ...arg, limit: 250 }, { skip: !relatedCount || (demoKey && tab !== 'related') });
  const committees = committeesQ.data?.committees ?? [];
  const related = relatedQ.data?.relatedBills ?? [];

  // Progress strip: done up to the furthest stage reached, halted after it on a veto or
  // failed vote, dated by the first action that reached each stage.
  const milestones = useMemo(() => milestonesFromActions(actions), [actions]);
  const lastStageIdx = Math.max(...stages.map((s, i) => (progress.reached.has(s) ? i : 0)));
  const steps = stages.map((s, i) => {
    const halted = !!progress.terminal && i === lastStageIdx + 1;
    const stage: Stage = halted ? (progress.terminal as Stage) : s;
    const date = milestones.get(stage)?.actionDate ?? (stage === 'Introduced' ? bill.introducedDate : undefined);
    return { label: stage === 'Committee' ? 'Committee' : stageText(stage), date: date ? day(date) : undefined, done: progress.reached.has(s) || i < lastStageIdx, final: s === 'Law', halted };
  });

  const lawText = bill.laws?.map((l) => `${l.type} ${l.number}`).join(', ');
  const committee = committees[0];
  const tabs: [key: BillTab, label: string, count?: number][] = [
    ['actions', 'Actions', uniqActions.length],
    ['cosponsors', 'Cosponsors', cosponsorCount],
    ['votes', 'Votes', votes.length],
    ['amendments', 'Amendments', amendmentCount],
    ['summaries', 'Summaries', bill.summaries?.count ?? 0],
    ['text', 'Text', bill.textVersions?.count ?? 0],
    ['related', 'Related bills', relatedCount],
  ];

  const linked: LinkedGroup[] = [
    { section: 'Law', items: (bill.laws ?? []).map((l) => ({ label: `${l.type} ${l.number}`, href: withParams('/', { congress, type: 'law' }) })) },
    {
      section: 'Votes',
      items: votes.map((v) => ({ label: `${v.chamber} roll call ${v.roll} (${ordinal(v.congress)}, ${ordinal(v.session)} session)`, href: voteHref(v.chamber, v.congress, v.session, v.roll) })),
    },
    { section: 'Committees', items: committees.map((c) => ({ label: [c.chamber, c.name].filter(Boolean).join(' · '), href: apiHref(c.url) })) },
    { section: 'Committee reports', items: (bill.committeeReports ?? []).map((r) => ({ label: String(r.citation ?? ''), href: apiHref(r.url) })) },
    {
      section: 'Related bills',
      items: related.slice(0, 6).map((r) => ({
        label: `${label(r.type, r.number)}${r.congress !== congress ? ` (${ordinal(Number(r.congress))})` : ''}${r.relationshipDetails?.[0]?.type ? ` · ${r.relationshipDetails[0].type}` : ''}`,
        href: billHref(r.congress, r.type, r.number),
      })),
    },
    { section: 'CBO cost estimates', items: (bill.cboCostEstimates ?? []).map((c) => ({ label: `${c.title || 'Cost estimate'}${c.pubDate ? ` · ${day(c.pubDate)}` : ''}`, href: c.url, external: true })) },
  ];

  const crumbs: Crumb[] = [
    ['Bills', '/'],
    [`${ordinal(congress)} Congress`, withParams('/', { congress })],
    [name, null],
  ];

  return {
    congress,
    type,
    number,
    name,
    crumbs,
    eyebrow: [name, `${ordinal(congress)} Congress`, lawText].filter(Boolean).join(' · '),
    current,
    status,
    uniqActions,
    progress,
    stages,
    steps,
    votes,
    sponsor,
    committee,
    committeeHref: committee ? apiHref(committee.url) : null,
    cosponsorCount,
    amendmentCount,
    relatedCount,
    cosponsorsQ,
    amendmentsQ,
    relatedQ,
    tabs,
    tab,
    setTab,
    linked,
    /** congress.gov's page for the bill. */
    siteHref: bill.legislationUrl || `https://www.congress.gov/bill/${ordinal(congress)}-congress`,
    apiPath: `bill/${congress}/${type}/${number}`,
  };
}

// The Summaries tab: CRS summaries, newest first.
export function useBillSummaries(arg: GetBillSummariesApiArg) {
  const q = useGetBillSummariesQuery(arg);
  const list = useMemo(() => [...(q.data?.summaries || [])].sort((a, b) => String(b.updateDate).localeCompare(String(a.updateDate))), [q.data]);
  return { q, list };
}

// The Text tab: text versions, newest first.
export function useBillTexts(arg: GetBillTextsApiArg) {
  const q = useGetBillTextsQuery(arg);
  const list = useMemo(() => [...(q.data?.textVersions || [])].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? ''))), [q.data]);
  return { q, list };
}

// Which chamber (or the President) an action belongs to, from its source system and type.
export function actionChamber(a: BillAction): string {
  if (a.type === 'President' || a.type === 'BecameLaw' || a.type === 'Veto') return 'President';
  const src = a.sourceSystem?.name || '';
  if (/house/i.test(src)) return 'House';
  if (/senate/i.test(src)) return 'Senate';
  return '';
}

// Newest first, as congress.gov lists them.
export const actionsNewestFirst = (actions: BillAction[]) =>
  [...actions].sort((a, b) => String(b.actionDate).localeCompare(String(a.actionDate)) || String(b.actionTime ?? '').localeCompare(String(a.actionTime ?? '')));

// An amendment's outcome, read from its latest action.
export type AmendmentOutcome = 'Adopted' | 'Rejected' | 'Other';
export const billAmendmentOutcome = (text = ''): AmendmentOutcome =>
  /not agreed|failed|rejected|tabled|fell|ruled out of order/i.test(text) ? 'Rejected' : /agreed to|adopted/i.test(text) ? 'Adopted' : 'Other';
