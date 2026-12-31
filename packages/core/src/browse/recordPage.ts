// The plain data the nomination, treaty and amendment pages draw (`page` on useNomination,
// useTreaty and useAmendment): facts, progress steps and the history in sentences. Shared by
// the web and native views.

import { currentCongress, day, uniqBy } from '../format';
import { voteHref } from '../routes';
import { sessionOf } from '../senateRefs';
import { sentenceDate } from '../voteSentences';
import type { VoteRef } from '../votes';

export type PageLink = { label: string; href: string };
/** A row of "At a glance": one value or several, each with its link if it has one. */
export type PageFact = { label: string; values: { text: string; href?: string }[] };
/** A step of the progress line, as ProgressSteps takes it. */
export type PageStep = { label: string; date?: string; done: boolean; halted?: boolean };
/** A history row, as ActionList takes it: `official` is left out when `text` is the official text. */
export type PageHistory = {
  key: string;
  date: string;
  /** The action's ISO date, which citations in the text are read by. */
  isoDate?: string;
  text: string;
  official?: string;
  vote?: PageLink;
};

type Value = string | number | null | undefined | false | { text: string; href?: string | null }[];

/** The rows that have something to say, in the order given. */
export function pageFacts(rows: [label: string, value: Value, href?: string | null][]): PageFact[] {
  return rows.flatMap(([label, value, href]) => {
    const values = Array.isArray(value) ? value : value ? [{ text: String(value), href }] : [];
    return values.length ? [{ label, values: values.map((v) => ({ text: v.text, ...(v.href ? { href: v.href } : {}) })) }] : [];
  });
}

/** "September 14, 2026", with its year, for the facts. */
export const factDate = (date?: string | null) =>
  date ? new Date(`${date.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' }) : '';

/** A step's date: the year only when it isn't this year. */
export const stepDate = (date: string | null | undefined, now: Date) => (date ? sentenceDate(date.slice(0, 10), now) : undefined);

export const voteLink = (v: VoteRef): PageLink => ({
  label: `${v.chamber} vote ${v.roll}`,
  href: voteHref(v.chamber, v.congress, v.session, v.roll),
});

/** The Senate record vote an action's text cites: its Congress and session come from its date. */
export function citedVote(roll: number | undefined, date: string | undefined): VoteRef | undefined {
  if (!roll || !date) return undefined;
  const congress = currentCongress(Date.parse(`${date.slice(0, 10)}T18:00:00Z`));
  return { chamber: 'Senate', congress, session: sessionOf(congress, date), roll, date };
}

type Action = { actionDate?: string; text?: string };
type Reading = { text: string; plain: boolean; vote?: number };

/** Newest first as the API lists them, without the entries that repeat a date and text. */
export function pageHistory(actions: readonly Action[] | undefined, read: (action: Action) => Reading | null): PageHistory[] {
  const sorted = [...(actions ?? [])].sort((a, b) => (b.actionDate ?? '').localeCompare(a.actionDate ?? ''));
  return uniqBy(sorted, (a) => `${a.actionDate}|${a.text?.trim()}`).flatMap((a, i) => {
    const r = read(a);
    if (!r) return [];
    const vote = citedVote(r.vote, a.actionDate);
    return [{
      key: String(i),
      date: day(a.actionDate),
      ...(a.actionDate ? { isoDate: a.actionDate } : {}),
      text: r.text,
      ...(r.plain ? { official: a.text!.trim() } : {}),
      ...(vote ? { vote: voteLink(vote) } : {}),
    }];
  });
}
