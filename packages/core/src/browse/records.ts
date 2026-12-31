'use client';

import { useMemo, useState } from 'react';
import * as G from '@congress/api/generated';
import { congressApi as api } from '@congress/api/generated';
import { RECORD_SECTIONS } from '../charts/viz';
import { useAsync, useNow, useRefresh } from '../fetching';
import { day, join, lc, legLabel, listDate, longDay, ordinal, safeUrl, uniqBy } from '../format';
import { apiHref, collectionHref, legHref, withParams } from '../routes';
import { useAppDispatch, useDemoKey, type AppDispatch } from '../store';
import { houseCommRows } from './collections';
import { listRows, type RowConfig } from './rows';
import { factDate, pageFacts, stepDate } from './recordPage';
import { opts, refetchAll, run, sectionCrumbs, useAll, type Fact, type RecordGroup } from './details';
import { pageNum } from './record';

// The Record section's detail pages: /house-requirement/{n}, /crsreport/{id},
// /daily-congressional-record/{volume}/{issue} and /bound-congressional-record/{y}/{m}/{d}.
// Web views: apps/web/components/browse/details/record.tsx.

// ---------- House requirement ----------

export const REQUIREMENT_WORDS = {
  list: 'Matched communications',
  all: 'All House communications',
  none: 'No communications have been matched to this requirement.',
  /** An `?offset=` past the last row. */
  past: 'There are no communications on this page.',
  pager: ['Newer', 'Older'] as [string, string],
};

// How many communications are matched, as a sentence; nothing when the API gives no count.
function matchedSentence(count: number | undefined) {
  if (count == null) return undefined;
  if (!count) return 'No communications have been matched to it.';
  return count === 1 ? '1 communication has been matched to it.' : `${count.toLocaleString('en-US')} communications have been matched to it.`;
}

/** The matched communications as rows of the record list. */
export function requirementRecords<T, D>(items: T[], cfg: RowConfig<T, D>, details: Map<string, D | null>, demoKey: boolean) {
  return listRows(items, cfg, details, demoKey).map(({ k, r, pending }) => ({
    key: k,
    href: r.href || undefined,
    number: r.num || '',
    title: r.title || r.fallback || 'Untitled',
    meta: r.line || undefined,
    status: r.status || undefined,
    date: r.date || undefined,
    loading: pending && !r.title,
  }));
}

export function useRequirement({ number }: { number: number }) {
  const [n, bump] = useRefresh();
  const q = G.useGetHouseRequirementByNumberQuery({ requirementNumber: number });
  const r = q.data?.houseRequirement;
  const m = useMemo(() => {
    if (!r) return undefined;
    const from = [r.submittingOfficial, r.submittingAgency].filter((x, i, all) => !!x && all.indexOf(x) === i);
    return {
      r,
      /** The title band: the line above the title and the sentence under it. */
      band: { number: `House requirement ${number}`, status: matchedSentence(r.matchingCommunications?.count) },
      /** "At a glance". */
      glance: pageFacts([
        ['From', from.map((text) => ({ text: text! }))],
        ['Frequency', r.frequency],
        ['Legal authority', r.legalAuthority],
        ['Status', r.activeRecord == null ? '' : r.activeRecord ? 'Active' : 'Inactive'],
        ['Parent agency', r.parentAgency !== r.submittingAgency && r.parentAgency],
      ]),
      crumbs: sectionCrumbs('requirements', [[`Requirement ${number}`, null]]),
      eyebrow: `House reporting requirement ${number}`,
      active: !!r.activeRecord,
      title: r.nature || `Requirement ${number}`,
      facts: [
        { k: 'From', v: join(r.submittingOfficial, r.submittingAgency) },
        { k: 'Parent agency', v: r.parentAgency !== r.submittingAgency && r.parentAgency },
        { k: 'Frequency', v: r.frequency },
        { k: 'Legal authority', v: r.legalAuthority },
      ] as Fact[],
      apiPath: `house-requirement/${number}`,
    };
  }, [r, number]);
  /** The matching communications: a SubList, oldest first from the API, so paged back from the end. */
  const comms = {
    cfg: houseCommRows,
    oldestFirst: true,
    deps: [number],
    refresh: n,
    empty: REQUIREMENT_WORDS.none,
    hrefFor: (o: number) => withParams(`/house-requirement/${number}`, { offset: o || '' }),
    fetchPage: async (d: Parameters<typeof run>[0], offset: number, limit: number) => {
      const res = await run<G.GetHouseRequirementMatchingCommunicationsApiResponse>(
        d,
        api.endpoints.getHouseRequirementMatchingCommunications.initiate({ requirementNumber: number, offset, limit }, opts(n)),
      );
      return { items: (res.matchingCommunications || []) as never[], total: res.pagination?.count ?? 0 };
    },
  };
  return {
    q,
    m,
    comms,
    allHref: collectionHref('house-communications'),
    refreshing: q.isFetching && !q.isLoading,
    refresh: () => {
      bump();
      refetchAll(q);
    },
  };
}

// ---------- CRS report ----------

export const CRS_WORDS = {
  read: 'Read it',
  summary: 'Summary',
  topics: 'Topics',
  // Not "new": the order of congress.gov's list isn't confirmed.
  others: 'Other reports',
  all: 'All CRS reports',
  none: 'No documents have been published for this record yet.',
};

/** How many of the other reports are listed. */
export const OTHER_REPORTS = 7;

/** A report's file, as a button. */
export type CrsFile = { label: string; url: string };
/** A row of "Other reports". */
export type CrsOther = { href: string; number: string; title: string; type: string; status: string; date: string };

const FILE_KINDS: [format: string, label: string][] = [
  ['html', 'Read the report'],
  ['pdf', 'Open the PDF'],
];

// The web page first, then the PDF, then whatever else there is under its own name.
function crsFiles(formats: { format?: string; url?: string }[]): CrsFile[] {
  const rank = (f: { format?: string }) => {
    const i = FILE_KINDS.findIndex(([k]) => k === lc(f.format));
    return i < 0 ? FILE_KINDS.length : i;
  };
  return uniqBy(
    formats.filter((f) => safeUrl(f.url)),
    (f) => f.url,
  )
    .sort((a, b) => rank(a) - rank(b))
    .map((f) => ({ label: FILE_KINDS[rank(f)]?.[1] ?? (f.format || 'Open the file'), url: f.url! }));
}

// "Reports" is one Report.
const oneOf = (contentType?: string) => (contentType || '').replace(/s$/, '');

export function useCrsReport({ id }: { id: string }) {
  const demoKey = useDemoKey();
  const now = useNow();
  const q = G.useGetCrsReportByNumberQuery({ reportNumber: id });
  const r = q.data?.CRSReport;
  const m = useMemo(() => {
    if (!r) return undefined;
    const authors = uniqBy(r.authors || [], (a) => a.author).map((a) => a.author);
    const related = uniqBy(r.relatedMaterials || [], (x) => x.URL || `${x.type}${x.number}`);
    const isLaw = (x: { type?: string }) => /^pub|^priv/i.test(String(x.type));
    const formats = (r.formats || []).filter((f) => safeUrl(f.url));
    const linked: RecordGroup[] = [
      {
        section: 'Related legislation',
        items: related.filter((x) => !isLaw(x)).map((x) => ({ href: apiHref(x.URL) || legHref(x.congress, x.type, x.number), label: legLabel(x.type, x.number), sub: x.title })),
      },
      {
        section: 'Laws',
        items: related.filter(isLaw).map((x) => ({ label: `${/priv/i.test(String(x.type)) ? 'Private' : 'Public'} Law ${x.number}`, sub: x.title })),
      },
    ];
    const type = oneOf(r.contentType) || 'Report';
    const published = stepDate(r.publishDate, new Date(now));
    const inactive = r.status && r.status !== 'Active' ? r.status : '';
    const version = (r as { currentVersion?: number }).currentVersion || r.version;
    return {
      r,
      /** The title band: the line above the title and the sentence under it. */
      band: {
        number: `CRS ${type} ${id}`,
        status: [published && `Published ${published}`, inactive].filter(Boolean).join(' · ') || undefined,
      },
      /** The buttons of "Read it". */
      read: crsFiles(r.formats || []),
      /** "At a glance". */
      glance: pageFacts([
        ['Number', id],
        ['Published', factDate(r.publishDate)],
        ['Updated', factDate(r.updateDate)],
        ['Version', version],
        ['Type', type],
        ['Status', r.status],
        ['Authors', authors.map((text) => ({ text: text || '' })).filter((a) => a.text)],
      ]),
      crumbs: sectionCrumbs('crs', [[id, null]]),
      eyebrow: `CRS ${r.contentType ? lc(r.contentType).replace(/s$/, '') : 'report'} ${id}`,
      status: r.status && r.status !== 'Active' ? r.status : null,
      title: r.title || '',
      facts: [
        { k: 'Published', v: day(r.publishDate) },
        { k: 'Updated', v: day(r.updateDate) },
        { k: 'Version', v: version },
        { k: 'Authors', v: authors.join(', ') },
      ] as Fact[],
      linked,
      formats,
      summary: r.summary || null,
      /** The summary has markup (else it's one plain paragraph). */
      summaryHtml: /<\w/.test(r.summary || ''),
      topics: (r.topics || []).map((x) => x.topic || ''),
      nothing: !formats.length && !r.summary && !r.topics?.length,
      apiPath: `crsreport/${id}`,
    };
  }, [r, id, now]);
  // Asked for after the report; in demo mode, or if it fails, the page does without.
  const list = G.useGetCrsReportsQuery({ limit: OTHER_REPORTS + 1 }, { skip: demoKey || !r });
  const others: CrsOther[] = (list.data?.CRSReports || [])
    .filter((x) => x.id && x.id !== id)
    .slice(0, OTHER_REPORTS)
    .map((x) => ({
      href: `/crsreport/${x.id}`,
      number: x.id!,
      title: x.title || x.id!,
      type: oneOf(x.contentType),
      status: x.status || '',
      date: listDate(x.publishDate, now),
    }));
  return { q, m, others, allHref: collectionHref('crs'), refreshing: q.isFetching && !q.isLoading, refresh: () => refetchAll(q) };
}

// ---------- Congressional Record ----------

export type RecordSectionKey = (typeof RECORD_SECTIONS)[number][0];
export const recordSectionKey = (name: unknown): RecordSectionKey | null => {
  const s = String(name || '');
  return /senate/i.test(s) ? 'senate' : /house/i.test(s) ? 'house' : /extension/i.test(s) ? 'ext' : /digest/i.test(s) ? 'digest' : null;
};
const SECTION_META = Object.fromEntries(RECORD_SECTIONS.map(([k, n, c]) => [k, { name: n, color: c }])) as Record<RecordSectionKey, { name: string; color: string }>;
export const RECORD_SHORT: Record<RecordSectionKey, string> = { senate: 'Senate', house: 'House', ext: 'Extensions', digest: 'Digest' };

export type RecordTextLink = { type?: string; url?: string; part?: string };
type SectionRow = { name?: string; startPage?: string | number; endPage?: string | number; text?: RecordTextLink[] | null };
export const isPdf = (t: RecordTextLink) => /pdf/i.test(String(t.type));
export const pageRange = (a?: string | number, b?: string | number) => (a ? `${a}${b && b !== a ? '–' + b : ''}` : '');

/** One card per Record section (parts of a section merge): page range, pages, a bar against the longest, and its links. */
export type RecordSectionCard = {
  key: RecordSectionKey | null;
  name: string;
  range: string;
  pages: number;
  /** The bar's length, 0–1 of the longest section. */
  share: number;
  color: string;
  pdf: { url: string; label: string }[];
  text: { url: string; label: string }[];
};

// A Record's sections with the parts of each merged: the first start page, the last end page.
function mergeSections(rows: SectionRow[]) {
  const groups = new Map<string, { key: RecordSectionKey | null; name: string; start?: string | number; end?: string | number; pages: number; links: RecordTextLink[] }>();
  for (const s of rows) {
    const key = recordSectionKey(s.name);
    const id = key || String(s.name);
    const g = groups.get(id) || { key, name: key ? SECTION_META[key].name : String(s.name || 'Section'), start: s.startPage, end: s.endPage, pages: 0, links: [] };
    g.end = s.endPage ?? g.end;
    if (s.startPage && s.endPage) g.pages += Math.max(1, pageNum(s.endPage) - pageNum(s.startPage) + 1);
    g.links.push(...(s.text || []).filter((t) => safeUrl(t.url)));
    groups.set(id, g);
  }
  return [...groups.values()];
}

const pdfAndText = (links: RecordTextLink[]) => {
  const pdf = uniqBy(links.filter(isPdf), (t) => t.url);
  const text = uniqBy(
    links.filter((t) => !isPdf(t)),
    (t) => t.url,
  );
  return {
    pdf: pdf.map((t, i) => ({ url: t.url!, label: `PDF${pdf.length > 1 ? ` ${i + 1}` : ''}` })),
    text: text.map((t, i) => ({ url: t.url!, label: `Text${text.length > 1 ? ` ${i + 1}` : ''}` })),
  };
};

export function recordSectionCards(rows: SectionRow[]): RecordSectionCard[] {
  const list = mergeSections(rows);
  const max = Math.max(1, ...list.map((g) => g.pages));
  return list.map((g) => ({
    key: g.key,
    name: g.name,
    range: pageRange(g.start, g.end),
    pages: g.pages,
    share: g.pages / max,
    color: g.key ? SECTION_META[g.key].color : 'var(--c-other)',
    ...pdfAndText(g.links),
  }));
}

// ---------- Bound Record day ----------

export const BOUND_DAY_WORDS = {
  holds: 'What the volume holds',
  glance: 'At a glance',
  nearby: 'Nearby',
  all: 'All bound volumes',
};

/** A part of a day as the bound volume holds it. */
export type BoundPart = {
  name: string;
  /** "2102 to 2137", or one page. */
  range: string;
  /** "36 pages"; '' when the pages aren't known. */
  count: string;
  /** The PDF the name links to. */
  href: string | null;
  /** The part's files. A lone PDF has no url of its own: the name is its link. */
  files: { label: string; url?: string }[];
};

const span = (from?: string | number, to?: string | number) => (from ? `${from}${to && to !== from ? ` to ${to}` : ''}` : '');

export function boundParts(rows: SectionRow[]): BoundPart[] {
  return mergeSections(rows).map((g) => {
    const { pdf, text } = pdfAndText(g.links);
    return {
      name: g.key === 'house' ? 'House of Representatives' : g.name,
      range: span(g.start, g.end),
      count: g.pages ? `${g.pages.toLocaleString('en-US')} page${g.pages === 1 ? '' : 's'}` : '',
      href: pdf[0]?.url ?? null,
      files: pdf.length === 1 && !text.length ? [{ label: pdf[0].label }] : [...pdf, ...text],
    };
  });
}

// The lowest to the highest page of the Senate, House and Extensions parts. The Daily
// Digest is numbered on its own.
function boundPages(rows: SectionRow[]) {
  const parts = rows.filter((s) => ['senate', 'house', 'ext'].includes(recordSectionKey(s.name)!));
  const pages = parts.flatMap((s) => [s.startPage, s.endPage]).filter((p) => pageNum(p));
  pages.sort((a, b) => pageNum(a) - pageNum(b));
  return span(pages[0], pages[pages.length - 1]);
}

const SESSIONS = ['First', 'Second', 'Third', 'Fourth'];

/** How many days away "Nearby" looks, each way. */
export const NEARBY_DAYS = 4;

const boundHref = (date: Date) => `/bound-congressional-record/${date.getUTCFullYear()}/${date.getUTCMonth() + 1}/${date.getUTCDate()}`;

// The nearest day before (step -1) or after (step 1) that the bound Record has, one day
// lookup at a time. A lookup that fails ends the search: a day further off might then not
// be the nearest. The month endpoint can't be used (it returns HTTP 500).
async function nearestDay(dispatch: AppDispatch, date: { year: number; month: number; day: number }, step: -1 | 1, signal: AbortSignal) {
  for (let i = 1; i <= NEARBY_DAYS && !signal.aborted; i++) {
    const d = new Date(Date.UTC(date.year, date.month - 1, date.day + i * step));
    try {
      const res = await run<G.GetBoundCongressionalRecordsByYearMonthAndDayApiResponse>(
        dispatch,
        api.endpoints.getBoundCongressionalRecordsByYearMonthAndDay.initiate({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }, opts()),
      );
      if (res.boundCongressionalRecord?.length) return { label: longDay(d.toISOString()), href: boundHref(d) };
    } catch (e) {
      // "Not found" is a day without a record.
      if ((e as { status?: unknown }).status !== 404) return null;
    }
  }
  return null;
}

/** The words of the Daily Record issue page. */
export const DAILY_WORDS = {
  open: 'Open the full issue, PDF',
  prev: 'Previous issue',
  next: 'Next issue',
  articles: 'Articles',
  search: 'Search titles',
  section: 'Section',
  none: 'No articles have been published for this issue.',
  noMatch: 'Nothing matches. Try a shorter word.',
  files: 'Files',
  entire: 'Entire issue',
};

// How many articles the list opens with, and how many pages of 250 are read at most.
const FIRST_ARTICLES = 24;
const ARTICLE_PAGES = 8;

/** One article in the flat list, in the order congress.gov returns it. */
export type DailyArticle = {
  /** "Page S6107", or "" when the record has no page. */
  page: string;
  title: string;
  /** The part of the issue it is in. */
  part: string;
  links: { url: string; label: string }[];
};

const articleTitle = (t: unknown) => String(t || '').replace(/;\s*Congressional Record Vol\..*$/i, '');
const sessionWords = (n: number) => (SESSIONS[n - 1] ? `${SESSIONS[n - 1]!.toLowerCase()} session` : `session ${n}`);

type ArticleGroup = NonNullable<G.GetDailyCongressionalRecordIssueArticlesApiResponse['articles']>[number] & { more?: boolean };
const articleLinks = (text: RecordTextLink[] | null | undefined) =>
  uniqBy(
    (text || []).filter((x) => safeUrl(x.url)),
    (x) => x.url,
  ).map((x) => ({ url: x.url!, label: isPdf(x) ? 'PDF' : 'Text' }));
const pdfFirst = <T extends { label: string }>(links: T[]) => [...links].sort((a, b) => Number(a.label !== 'PDF') - Number(b.label !== 'PDF'));

export function useDailyRecord({ volume, issue }: { volume: number; issue: number }) {
  const demoKey = useDemoKey();
  const [n, bump] = useRefresh();
  const q = G.useGetDailyCongressionalRecordIssueQuery({ volumeNumber: volume, issueNumber: issue });
  // Only offer "Next issue" once it exists (the latest issue has none); in demo mode it's a plain link.
  const next = G.useGetDailyCongressionalRecordIssueQuery({ volumeNumber: volume, issueNumber: issue + 1 }, { skip: demoKey });
  const articles = useAll(
    (d, offset, limit) =>
      run<G.GetDailyCongressionalRecordIssueArticlesApiResponse>(d, api.endpoints.getDailyCongressionalRecordIssueArticles.initiate({ volumeNumber: volume, issueNumber: issue, offset, limit }, opts(n))),
    // A page that says there are more ends with a mark: the last one left says the cap was reached.
    (r) => [...((r.articles || []) as ArticleGroup[]), ...(r.pagination?.next ? [{ more: true } as ArticleGroup] : [])],
    [volume, issue],
    true,
    ARTICLE_PAGES,
    n,
  );
  const [filter, setFilter] = useState('');
  const [section, setSection] = useState<'all' | RecordSectionKey>('all');
  const [all, setAll] = useState(false);
  const r = q.data?.issue;
  const m = useMemo(() => {
    if (!r) return undefined;
    const full = r.fullIssue || {};
    const entire = (full.entireIssue || []).filter((x) => safeUrl(x.url));
    const fullPdf = entire.find(isPdf);
    const congress = Number(r.congress);
    const parts = mergeSections(full.sections || []);
    const count = Number(full.articles?.count) || 0;
    const others = entire.filter((x) => x !== fullPdf);
    const whole = pdfAndText(others);
    return {
      r,
      crumbs: sectionCrumbs('daily-record', [[`Volume ${volume}, Issue ${issue}`, null]]),
      eyebrow: `Congressional Record · Volume ${volume}, Issue ${issue}`,
      title: longDay(r.issueDate),
      sub: r.congress ? `${ordinal(congress)} Congress, session ${r.sessionNumber}` : undefined,
      prevHref: issue > 1 ? `/daily-congressional-record/${volume}/${issue - 1}` : null,
      nextHref: demoKey || !!next.data?.issue ? `/daily-congressional-record/${volume}/${issue + 1}` : null,
      fullPdf: fullPdf?.url || null,
      /** The other whole-issue files. */
      entire: entire.filter((x) => x !== fullPdf).map((x) => ({ url: x.url!, label: `Entire issue (${join(x.type, x.part && `part ${x.part}`)})` })),
      sections: recordSectionCards(full.sections || []),
      congress,
      /** The line over the date. */
      volumeLine: `Congressional Record, Volume ${volume}, No. ${issue}`,
      /** The sentence under the date: "244 articles, 119th Congress, second session". */
      sentence: [
        count > 0 && `${count.toLocaleString('en-US')} ${count === 1 ? 'article' : 'articles'}`,
        congress && `${ordinal(congress)} Congress`,
        congress && r.sessionNumber && sessionWords(Number(r.sessionNumber)),
      ]
        .filter(Boolean)
        .join(', '),
      /** Pages in each part of the day that has any. */
      tiles: RECORD_SECTIONS.flatMap(([key, name]) => {
        const pages = parts.find((g) => g.key === key)?.pages;
        return pages ? [{ label: `${name} ${pages === 1 ? 'page' : 'pages'}`, value: pages }] : [];
      }),
      /** Each part's files, then the other files of the whole issue. */
      files: [
        ...parts.map((g) => {
          const { pdf, text } = pdfAndText(g.links);
          return { name: g.name, links: [...pdf, ...text] };
        }),
        { name: DAILY_WORDS.entire, links: [...whole.pdf, ...whole.text] },
      ].filter((f) => f.links.length),
      apiPath: `daily-congressional-record/${volume}/${issue}`,
    };
  }, [r, next.data, demoKey, volume, issue]);

  const list = useMemo(() => (articles.data || []).filter((s) => !s.more), [articles.data]);
  const total = list.reduce((k, s) => k + (s.sectionArticles?.length || 0), 0);
  const present = RECORD_SECTIONS.map(([k]) => k).filter((k) => list.some((s) => recordSectionKey(s.name) === k && s.sectionArticles?.length));
  const needle = lc(filter).trim();
  const groups = list
    .filter((s) => section === 'all' || recordSectionKey(s.name) === section)
    .map((s) => ({
      name: s.name || '',
      rows: (s.sectionArticles || [])
        .filter((a) => !needle || lc(a.title).includes(needle))
        .map((a) => ({
          title: articleTitle(a.title),
          pages: pageRange(a.startPage, a.endPage),
          links: articleLinks(a.text),
        })),
    }))
    .filter((g) => g.rows.length);
  const shown = groups.reduce((k, g) => k + g.rows.length, 0);

  const rows: DailyArticle[] = list
    .filter((s) => section === 'all' || recordSectionKey(s.name) === section)
    .flatMap((s) => {
      const key = recordSectionKey(s.name);
      const part = key ? SECTION_META[key].name : String(s.name || '');
      return (s.sectionArticles || []).map((a) => ({ page: a.startPage ? `Page ${a.startPage}` : '', title: articleTitle(a.title), part, links: pdfFirst(articleLinks(a.text)) }));
    })
    .filter((a) => !needle || lc(a.title).includes(needle));
  const visible = all ? rows : rows.slice(0, FIRST_ARTICLES);
  const num = (k: number) => k.toLocaleString('en-US');
  const line =
    needle || section !== 'all'
      ? rows.length
        ? `${num(rows.length)} ${rows.length === 1 ? 'match' : 'matches'}`
        : DAILY_WORDS.noMatch
      : `Showing ${num(visible.length)} of ${num(total)} ${total === 1 ? 'article' : 'articles'}`;

  return {
    q,
    m,
    articles,
    filter,
    setFilter: (value: string) => {
      setFilter(value);
      setAll(false);
    },
    section,
    setSection: (value: 'all' | RecordSectionKey) => {
      setSection(value);
      setAll(false);
    },
    /** The flat list: the first 24 matches until showAll. */
    rows: visible,
    /** The line above the list. */
    line,
    /** "Show all 244" while some are left out, else null. */
    moreLabel: rows.length > visible.length ? `Show all ${num(rows.length)}` : null,
    showAll: () => setAll(true),
    /** Says so when the issue has more articles than were read. */
    cutNote: articles.data?.at(-1)?.more ? `Showing the first ${num(total)}` : null,
    /** The Section choice, shown when more than one part has articles. */
    choices: [['all', 'Everything'], ...present.map((k) => [k, RECORD_SHORT[k]] as [RecordSectionKey, string])] as ['all' | RecordSectionKey, string][],
    /** Loads the articles again after they failed. */
    retry: bump,
    /** Sections with articles: the segmented filter (with "All") when more than one. */
    present,
    sectionOptions: [['all', 'All'], ...present.map((k) => [k, RECORD_SHORT[k]] as [RecordSectionKey, string])] as ['all' | RecordSectionKey, string][],
    groups,
    hasArticles: list.length > 0,
    count: articles.loading ? undefined : needle || section !== 'all' ? `${shown.toLocaleString()} of ${total.toLocaleString()}` : total.toLocaleString(),
    empty: list.length ? 'No articles match.' : 'No articles have been published for this issue.',
    refreshing: q.isFetching && !q.isLoading,
    refresh: () => {
      bump();
      refetchAll(q, ...(demoKey ? [] : [next]));
    },
  };
}

export function useBoundRecord({ year, month, day: dd }: { year: number; month: number; day: number }) {
  const demoKey = useDemoKey();
  const dispatch = useAppDispatch();
  const q = G.useGetBoundCongressionalRecordsByYearMonthAndDayQuery({ year, month, day: dd });
  const rows = q.data?.boundCongressionalRecord;
  const first = rows?.[0];
  const m = useMemo(() => {
    if (!rows || !first) return undefined;
    const sections = rows.flatMap((r) =>
      (r.sections || []).map((s) => ({ ...s, text: (s as { text?: RecordTextLink[] }).text || (/digest/i.test(String(s.name)) ? r.dailyDigest?.text : null) })),
    );
    const volume = first.volumeNumber ? String(first.volumeNumber) : '';
    const congress = first.congress ? ordinal(Number(first.congress)) : '';
    const session = Number(first.sessionNumber) || 0;
    const sessionWord = SESSIONS[session - 1];
    return {
      first,
      /** The title band: the line above the date and the sentence under it. */
      band: {
        number: `Congressional Record${volume && `, Volume ${volume}`}`,
        status: congress ? `${congress} Congress${session ? (sessionWord ? `, ${sessionWord.toLowerCase()} session` : `, session ${session}`) : ''}` : undefined,
      },
      parts: boundParts(sections),
      /** "At a glance"; an empty value is left out. */
      glance: [
        { label: 'Volume', value: volume },
        { label: 'Congress', value: congress },
        { label: 'Session', value: session ? (sessionWord ?? String(session)) : '' },
        { label: 'Pages', value: boundPages(sections) },
      ],
      crumbs: sectionCrumbs('bound-record', [[longDay(first.date), null]]),
      eyebrow: `Bound Congressional Record · Volume ${first.volumeNumber}`,
      title: longDay(first.date),
      sub: first.congress ? `${ordinal(Number(first.congress))} Congress, session ${first.sessionNumber}` : undefined,
      sections: recordSectionCards(sections),
      empty: 'No sections have been published for this day yet.',
      apiPath: `bound-congressional-record/${year}/${month}/${dd}`,
    };
  }, [rows, first, year, month, dd]);
  // The neighbouring days: not looked for in demo mode, or before the day itself is here.
  const nearby = useAsync(
    async (signal) => {
      const date = { year, month, day: dd };
      const [previous, next] = await Promise.all([nearestDay(dispatch, date, -1, signal), nearestDay(dispatch, date, 1, signal)]);
      return { previous, next };
    },
    [year, month, dd],
    !demoKey && !!first,
  );
  return { q, m, nearby: [nearby.data?.previous, nearby.data?.next].filter((x) => !!x), allHref: collectionHref('bound-record'), refreshing: q.isFetching && !q.isLoading, refresh: () => refetchAll(q) };
}
