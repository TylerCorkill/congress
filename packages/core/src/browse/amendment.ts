'use client';

import { useMemo } from 'react';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { useRefresh } from '../fetching';
import { amdtLabel, clip, day, join, lc, legLabel, ordinal, uniqBy } from '../format';
import { amendmentHref, apiHref, legHref, memberHref } from '../routes';
import type { VoteRef } from '../votes';
import { collectionCrumbs, opts, refetchAll, run, useAll, voteItems, type Fact, type RecordGroup } from './details';
import { amendmentOutcome } from './rows';

// /amendment/{congress}/{type}/{number}: the amendment, its actions (and the roll calls
// they record), cosponsors, amendments to it and text versions. Web view:
// apps/web/components/browse/details/bills.tsx.

export function useAmendment({ congress, type, number }: { congress: number; type: string; number: string }) {
  const arg = { congress, amendmentType: lc(type), amendmentNumber: number };
  const [n, bump] = useRefresh();
  const q = G.useGetAmendmentQuery(arg);
  const a = q.data?.amendment;
  const actions = useAll(
    (d, offset, limit) => run<G.GetAmendmentActionsApiResponse>(d, api.endpoints.getAmendmentActions.initiate({ ...arg, offset, limit }, opts(n))),
    (r) => r.actions,
    [congress, type, number],
    !!a?.actions?.count,
    undefined,
    n,
  );
  const cosponsors = useAll(
    (d, offset, limit) => run<G.GetAmendmentCosponsorsApiResponse>(d, api.endpoints.getAmendmentCosponsors.initiate({ ...arg, offset, limit }, opts(n))),
    (r) => r.cosponsors,
    [congress, type, number],
    !!a?.cosponsors?.count,
    undefined,
    n,
  );
  const amendments = useAll(
    (d, offset, limit) => run<G.GetAmendmentAmendmentsApiResponse>(d, api.endpoints.getAmendmentAmendments.initiate({ ...arg, offset, limit }, opts(n))),
    (r) => r.amendments,
    [congress, type, number],
    !!a?.amendmentsToAmendment?.count,
    undefined,
    n,
  );
  const text = G.useGeAmendmentTextsQuery(arg, { skip: !a?.textVersions?.count });
  const refs = useMemo(() => {
    const out: VoteRef[] = [];
    for (const x of actions.data || [])
      for (const v of x.recordedVotes || [])
        if (v.rollNumber && v.sessionNumber)
          out.push({ chamber: v.chamber === 'Senate' ? 'Senate' : 'House', congress: v.congress ?? congress, session: v.sessionNumber, roll: v.rollNumber, label: x.text, date: x.actionDate });
    return uniqBy(out, (r) => `${r.chamber}-${r.session}-${r.roll}`);
  }, [actions.data, congress]);

  const name = amdtLabel(type, number);
  const m = useMemo(() => {
    if (!a) return undefined;
    const target = (a.amendedBill || a.amendedAmendment || a.amendedTreaty) as { url?: string; congress?: number; type?: string; number?: unknown; treatyNumber?: unknown; title?: string } | undefined;
    const targetHref = target ? apiHref(target.url) || legHref(target.congress, target.type, target.number) : null;
    const targetLabel = target ? (a.amendedTreaty ? `Treaty Doc. ${target.congress}-${target.treatyNumber || target.number}` : legLabel(target.type, target.number)) : '';
    const sponsor = a.sponsors?.[0];
    const outcome = amendmentOutcome(a.latestAction?.text);
    const chamberPath = lc(type) === 'hamdt' ? 'house-amendment' : lc(type) === 'samdt' ? 'senate-amendment' : null;
    const facts: Fact[] = [
      { k: 'Sponsor', v: sponsor?.fullName, href: sponsor ? memberHref(sponsor.bioguideId) : null },
      { k: 'Submitted', v: day(a.submittedDate) },
      { k: 'Proposed', v: day(a.proposedDate) },
      { k: 'Chamber', v: a.chamber },
      { k: 'Cosponsors', v: a.cosponsors?.count ? a.cosponsors.count.toLocaleString() : null },
    ];
    const linked: RecordGroup[] = [
      { section: 'Amends', items: target ? [{ label: join(targetLabel, target.title && clip(target.title, 90)), href: targetHref }] : [] },
      { section: 'Votes', items: voteItems(refs) },
      { section: 'Sponsor', items: sponsor ? [{ label: sponsor.fullName || '', href: memberHref(sponsor.bioguideId) }] : [] },
    ];
    return {
      a,
      crumbs: collectionCrumbs('amendments', congress, name),
      eyebrow: join(name, `${ordinal(congress)} Congress`, a.chamber),
      outcome,
      title: a.purpose || a.description || (target ? `Amendment to ${targetLabel}` : name),
      /** "Amends H.R. 12: title" */
      target: target ? { label: targetLabel, href: targetHref, title: target.title ? clip(target.title, 140) : '' } : null,
      site: chamberPath ? `https://www.congress.gov/amendment/${ordinal(congress)}-congress/${chamberPath}/${number}` : null,
      facts,
      linked,
      /** Shown when the purpose and the description differ. */
      description: a.purpose && a.description && a.purpose !== a.description ? a.description : null,
      apiPath: `amendment/${congress}/${lc(type)}/${number}`,
    };
  }, [a, refs, congress, type, number, name]);

  /** Amendments to this one, as list items. */
  const amendmentItems = (amendments.data || []).map((x) => ({
    key: `${x.type}-${x.number}`,
    href: amendmentHref(x.congress, x.type, x.number),
    label: amdtLabel(x.type, x.number),
    text: x.description || x.purpose || '',
    latest: x.latestAction?.text ? join(day(x.latestAction.actionDate), x.latestAction.text) : '',
  }));

  return {
    q,
    name,
    m,
    actions,
    cosponsors,
    amendments,
    amendmentItems,
    text,
    refs,
    refreshing: q.isFetching && !q.isLoading,
    refresh: () => {
      bump();
      refetchAll(q, text);
    },
  };
}
