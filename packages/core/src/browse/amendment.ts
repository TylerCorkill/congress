'use client';

import { useMemo } from 'react';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { useNow, useRefresh } from '../fetching';
import { amdtLabel, clip, day, join, lc, legLabel, ordinal, uniqBy } from '../format';
import { amendmentHref, apiHref, billHref, collectionHref, legHref, memberHref, treatyHref } from '../routes';
import { amendmentAction, amendmentStatusSentence, withoutLeadIn } from '../sentences';
import type { VoteRef } from '../votes';
import { collectionCrumbs, opts, refetchAll, run, useAll, voteItems, type Fact, type RecordGroup } from './details';
import { citedVote, factDate, pageFacts, voteLink, type PageHistory } from './recordPage';
import { amendmentOutcome } from './rows';

// /amendment/{congress}/{type}/{number}: the amendment, its actions (and the roll calls
// they record), cosponsors, amendments to it and text versions. Web view:
// apps/web/components/browse/details/bills.tsx.

type Action = NonNullable<G.GetAmendmentActionsApiResponse['actions']>[number];
/** One thing that happened: the API's entries that say it, the bare official one first. */
type Entry = { said: string; plain: boolean; vote?: number; actions: Action[] };

const OFFERED = /^(?:Senate|House) amendment proposed \(on the floor\): (.+)$/;

const TABLING = /motion to table|tabling motion/i;

const spaced = (text = '') => text.trim().replace(/\s*\(/g, ' (');

const bare = (a: Action) => withoutLeadIn(a.text!) === a.text!.trim();

// The actions, newest first, with each thing listed once however many source systems report it.
function entries(actions: readonly Action[], number: string | undefined): Entry[] {
  const out = new Map<string, Entry>();
  // The "proposed (on the floor)" copy repeats the start of the fuller line, without its purpose.
  const said = actions.filter((a) => {
    const copy = OFFERED.exec(a.text?.trim() ?? '')?.[1];
    return !copy || !actions.some((x) => x.actionDate === a.actionDate && spaced(x.text).startsWith(spaced(copy)));
  });
  for (const a of said.sort((x, y) => (y.actionDate ?? '').localeCompare(x.actionDate ?? ''))) {
    const read = amendmentAction(a, number);
    if (!read) continue;
    const key = `${a.actionDate}|${read.plain ? read.text : spaced(withoutLeadIn(read.text))}`;
    const entry = out.get(key);
    if (!entry) out.set(key, { said: read.text, plain: read.plain, vote: read.vote, actions: [a] });
    else if (bare(a)) entry.actions.unshift(a);
    else entry.actions.push(a);
  }
  return [...out.values()];
}

// The vote recorded on an entry: from any of its copies, else the number its text cites.
function entryVote({ actions, vote }: Entry, congress: number): VoteRef | undefined {
  const v = actions.flatMap((a) => a.recordedVotes || []).find((x) => x.rollNumber && x.sessionNumber);
  if (!v) return citedVote(vote, actions[0]!.actionDate);
  return { chamber: v.chamber === 'Senate' ? 'Senate' : 'House', congress: v.congress ?? congress, session: v.sessionNumber!, roll: v.rollNumber!, date: actions[0]!.actionDate };
}

type Amended = { url?: string; congress?: number; type?: string; number?: unknown; treatyNumber?: unknown };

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
    // Newest first, as the history lists them.
    out.sort((x, y) => String(y.date).localeCompare(String(x.date)) || y.roll - x.roll);
    return uniqBy(out, (r) => `${r.chamber}-${r.session}-${r.roll}`);
  }, [actions.data, congress]);

  const name = amdtLabel(type, number);
  const now = useNow();

  /** What the record page draws; `history` waits for `actions`. */
  const page = useMemo(() => {
    if (!a) return undefined;
    const sn = lc(type) === 'samdt' ? number : undefined;
    const status = amendmentStatusSentence(
      { number: sn, proposedDate: a.proposedDate, submittedDate: a.submittedDate, latestAction: a.latestAction },
      actions.data,
      new Date(now),
    );
    // Until the actions are in, only an outcome is worth saying: "Proposed on" may be behind it.
    const waiting = !!a.actions?.count && !actions.data && !actions.error;
    const all = entries(actions.data || [], sn);
    const deciding = status?.result && all.find((e) => e.actions.includes(status.action as Action));
    const vote = deciding ? entryVote(deciding, congress) : undefined;

    const bill = a.amendedBill as Amended | undefined;
    const amendment = a.amendedAmendment as Amended | undefined;
    const treaty = a.amendedTreaty as Amended | undefined;
    const link = (x: Amended, text: string, href: string | null) => ({ text, href: apiHref(x.url) || href });
    const billLink = bill && link(bill, legLabel(bill.type, bill.number), legHref(bill.congress, bill.type, bill.number));
    const treatyLink =
      treaty && link(treaty, `Treaty Doc. ${treaty.congress}-${treaty.treatyNumber || treaty.number}`, treatyHref(treaty.congress, treaty.treatyNumber || treaty.number));
    const amendmentLink = amendment && link(amendment, amdtLabel(amendment.type, amendment.number), amendmentHref(amendment.congress, amendment.type, amendment.number));
    // What it changes directly, then the bill, both as its own record names them.
    const direct = amendmentLink || treatyLink;
    const amends = [direct, billLink].filter((x) => !!x);
    const subject = billLink || treatyLink || amendmentLink;
    const chamber = lc(type) === 'hamdt' ? 'House' : lc(type) === 'samdt' ? 'Senate' : undefined;
    const sponsor = a.sponsors?.[0];
    const purpose = a.purpose?.trim();
    const description = a.description?.trim();

    return {
      number: chamber ? `${chamber} amendment ${number}` : name,
      title: subject ? `Amendment to ${subject.text}` : name,
      status: waiting && !status?.result ? undefined : status?.text,
      /** "What it would do": the purpose, then a description that differs. */
      would: [purpose, description !== purpose && description].filter((x): x is string => !!x),
      /** The vote that decided it, then the other recorded votes. */
      vote,
      /** What the totals were on, when a Yes didn't mean a vote for the amendment. */
      voteNote: vote && deciding && deciding.actions.some((x) => TABLING.test(x.text!)) ? 'The vote was on a motion to table it: a Yes was a vote to set it aside.' : undefined,
      otherVotes: refs.filter((r) => !vote || r.chamber !== vote.chamber || r.session !== vote.session || r.roll !== vote.roll),
      history: all.map((e, i): PageHistory => {
        const v = entryVote(e, congress);
        const official = e.actions[0]!.text!.trim();
        return {
          key: String(i),
          date: day(e.actions[0]!.actionDate),
          ...(e.actions[0]!.actionDate ? { isoDate: e.actions[0]!.actionDate } : {}),
          text: e.plain ? e.said : official,
          ...(e.plain ? { official } : {}),
          ...(v ? { vote: voteLink(v) } : {}),
        };
      }),
      facts: pageFacts([
        ['Amends', amends],
        ['Chamber', a.chamber],
        ['Congress', ordinal(congress)],
        ['Result', status?.result],
        ['Sponsor', sponsor?.fullName, sponsor ? memberHref(sponsor.bioguideId) : null],
        ['Submitted', factDate(a.submittedDate)],
        ['Proposed', factDate(a.proposedDate)],
        ['Cosponsors', a.cosponsors?.count?.toLocaleString()],
      ]),
      more: bill
        ? { label: 'The bill’s amendments', href: billHref(bill.congress, bill.type, bill.number) }
        : { label: 'All amendments', href: collectionHref('amendments') },
    };
  }, [a, actions.data, actions.error, refs, congress, type, number, name, now]);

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
    page,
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
