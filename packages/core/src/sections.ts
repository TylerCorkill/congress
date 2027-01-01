// The six sections of the masthead (#4 navigation map), each a row of tabs for its list
// pages, plus the route heads of the detail pages that belong to it. The masthead, the
// section tab row, the phone menu, breadcrumbs and the "All collections" hub read this.

import type { CollectionKey } from './browse/keys';

export type SectionTab = {
  label: string;
  /** Path (and fixed query, e.g. /votes?chamber=house) of the list page. */
  href: string;
  /** Hub card text. */
  blurb: string;
  /** The Browse collection key behind this tab, if any. */
  collection?: CollectionKey;
  /** Whether the tab's list takes ?congress= (the list's Congress picker writes it). */
  byCongress?: boolean;
  /** First path segments of the record pages that belong to this list. */
  records?: string[];
};

export type Section = {
  key: SectionKey;
  n: string;
  name: string;
  blurb: string;
  tabs: SectionTab[];
  /** First path segments of this section's detail routes. */
  details: string[];
};

export type SectionKey = 'bills' | 'members' | 'votes' | 'committees' | 'senate' | 'record';

const col = (key: CollectionKey, label: string, blurb: string, byCongress = true, records?: string[]): SectionTab => ({
  label,
  href: `/browse/${key}`,
  blurb,
  collection: key,
  byCongress,
  records,
});

export const SECTIONS: Section[] = [
  {
    key: 'bills',
    n: '01',
    name: 'Bills',
    blurb: 'Legislation and what amends or summarizes it.',
    tabs: [
      { label: 'Bills', href: '/', blurb: 'Every measure introduced, with its stage.', byCongress: true, records: ['bill'] },
      col('amendments', 'Amendments', 'House and Senate amendments and what they amend.', true, ['amendment']),
      col('summaries', 'Summaries', 'CRS summaries as each version is written.'),
    ],
    details: ['bill', 'amendment'],
  },
  {
    key: 'members',
    n: '02',
    name: 'Members',
    blurb: 'Current and past members by state, chamber and party.',
    tabs: [{ label: 'Members', href: '/members', blurb: 'Current and past members by state, chamber and party.', byCongress: true }],
    details: ['member', 'fingerprint'],
  },
  {
    key: 'votes',
    n: '03',
    name: 'Votes',
    blurb: 'House and Senate roll calls side by side.',
    tabs: [
      { label: 'All roll calls', href: '/votes', blurb: 'House and Senate roll calls together.', byCongress: true, records: ['house-vote', 'vote'] },
      { label: 'House', href: '/votes?chamber=house', blurb: 'From the congress.gov house-vote endpoints.', byCongress: true },
      { label: 'Senate', href: '/votes?chamber=senate', blurb: 'From senate.gov roll-call XML.', byCongress: true },
    ],
    details: ['house-vote', 'vote'],
  },
  {
    key: 'committees',
    n: '04',
    name: 'Committees',
    blurb: 'Committees and their paper: reports, prints, meetings, hearings.',
    tabs: [
      col('committees', 'Committees', 'House, Senate and joint committees and subcommittees.', true, ['committee']),
      col('reports', 'Reports', 'Reports that accompany legislation out of committee.', true, ['committee-report']),
      col('prints', 'Prints', 'Committee publications other than reports.', true, ['committee-print']),
      col('meetings', 'Meetings', 'Markups and hearings, scheduled and held.', true, ['committee-meeting']),
      col('hearings', 'Hearings', 'Published hearing transcripts.', true, ['hearing']),
    ],
    details: ['committee', 'committee-report', 'committee-print', 'committee-meeting', 'hearing'],
  },
  {
    key: 'senate',
    n: '05',
    name: 'Senate',
    blurb: 'Business only the Senate does: advice and consent, and its messages.',
    tabs: [
      col('nominations', 'Nominations', 'Presidential nominations sent to the Senate.', true, ['nomination']),
      col('treaties', 'Treaties', 'Treaty documents sent for advice and consent.', true, ['treaty']),
      col('senate-communications', 'Communications', 'Executive communications and petitions.', true, ['senate-communication']),
    ],
    details: ['nomination', 'treaty', 'senate-communication'],
  },
  {
    key: 'record',
    n: '06',
    name: 'Record',
    blurb: 'The published record and reference material.',
    tabs: [
      col('daily-record', 'Daily Record', 'Daily issues, by section and page.', false, ['daily-congressional-record']),
      col('bound-record', 'Bound Record', 'The permanent edition, by day.', false, ['bound-congressional-record']),
      col('crs', 'CRS reports', 'Congressional Research Service reports.', false, ['crsreport']),
      col('house-communications', 'House comms', 'Executive communications, memorials, petitions.', true, ['house-communication']),
      col('requirements', 'Requirements', 'Reporting requirements and their communications.', false, ['house-requirement']),
      col('congresses', 'Congresses', 'Dates of every Congress and session.', false),
    ],
    details: ['daily-congressional-record', 'bound-congressional-record', 'crsreport', 'house-communication', 'house-requirement'],
  },
];

export const SECTION: Record<SectionKey, Section> = Object.fromEntries(SECTIONS.map((s) => [s.key, s])) as Record<SectionKey, Section>;

// The section a collection key belongs to (house-votes now lives under Votes).
export function sectionOfCollection(key: string): Section | undefined {
  if (key === 'house-votes') return SECTION.votes;
  return SECTIONS.find((s) => s.tabs.some((t) => t.collection === key));
}

// The section of a path: the home page and list pages by their tab, detail pages by their
// first segment. /browse, /search and unknown paths have none.
export function sectionOf(pathname: string): Section | undefined {
  const segs = pathname.split('/').filter(Boolean);
  const head = segs[0] ?? '';
  if (head === '') return SECTION.bills;
  if (head === 'browse') return segs[1] ? sectionOfCollection(segs[1]) : undefined;
  if (head === 'members') return SECTION.members;
  if (head === 'votes') return SECTION.votes;
  return SECTIONS.find((s) => s.details.includes(head));
}

// The active tab of a section for a list URL. Tabs with a fixed query (/votes?chamber=house)
// match when that param matches; the bare path matches when no other tab does.
export function activeTab(section: Section, pathname: string, search: URLSearchParams): SectionTab | undefined {
  const candidates = section.tabs.filter((t) => t.href.split('?')[0] === pathname);
  const withQuery = candidates.find((t) => {
    const q = t.href.split('?')[1];
    if (!q) return false;
    return [...new URLSearchParams(q)].every(([k, v]) => search.get(k) === v);
  });
  return withQuery ?? candidates.find((t) => !t.href.includes('?'));
}

// The tab to mark in the row: a list page's active tab, or the list a record page belongs to.
export function currentTab(section: Section, pathname: string, search: URLSearchParams): SectionTab | undefined {
  const head = pathname.split('/')[1];
  return activeTab(section, pathname, search) ?? section.tabs.find((t) => t.records?.includes(head));
}
