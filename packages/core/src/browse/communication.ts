'use client';

import { useMemo } from 'react';
import * as G from '@congress/api/generated';
import { useAsync, useNow } from '../fetching';
import { clip, day, join, lc, ordinal, uniqBy } from '../format';
import { apiHref, collectionHref } from '../routes';
import { useAppDispatch, useDemoKey, type AppDispatch } from '../store';
import { sentenceDate } from '../voteSentences';
import { houseCommRows, senateCommRows } from './collections';
import { collectionCrumbs, hasNumber, refetchAll, run, sub0, type Fact, type RecordGroup } from './details';
import { factDate, pageFacts, type PageLink } from './recordPage';

// /house-communication/{c}/{type}/{n} and /senate-communication/{c}/{type}/{n} (one page,
// two routes). Senate ones sit under Senate / Communications, House ones under Record /
// House comms. Web view: apps/web/components/browse/details/communications.tsx.

type CommDetailShape = {
  communicationType?: { code?: string; name?: string };
  chamber?: string;
  reportNature?: string;
  abstract?: string;
  submittingOfficial?: string;
  submittingAgency?: string;
  congressionalRecordDate?: string;
  legalAuthority?: string;
  isRulemaking?: string | boolean;
  committees?: { name?: string; url?: string; systemCode?: string; referralDate?: string; chamber?: string }[];
  matchingRequirements?: { number?: number | string }[];
  houseDocument?: { citation?: string; title?: string }[];
};

type Prefix = 'house-communication' | 'senate-communication';
type Where = { prefix: Prefix; congress: number; type: string };

const isRulemaking = (c: CommDetailShape) => String(c.isRulemaking) === 'True' || c.isRulemaking === true;
const dateOf = (c: CommDetailShape | undefined) => String(c?.congressionalRecordDate ?? '').slice(0, 10);
const notFound = (e: unknown) => (e as { status?: unknown }).status === 404;

/** One communication's record; undefined when congress.gov has none by that number. */
async function detail(dispatch: AppDispatch, { prefix, congress, type }: Where, number: number): Promise<CommDetailShape | undefined> {
  const arg = { congress, communicationType: type as 'ec', communicationNumber: number };
  try {
    if (prefix === 'house-communication') {
      const r = await run<G.GetHouseCommunicationsByCongressTypeAndNumberApiResponse>(dispatch, G.congressApi.endpoints.getHouseCommunicationsByCongressTypeAndNumber.initiate(arg, sub0));
      return r.houseCommunication as CommDetailShape | undefined;
    }
    const r = await run<G.GetSenateCommunicationByCongressTypeAndNumberApiResponse>(dispatch, G.congressApi.endpoints.getSenateCommunicationByCongressTypeAndNumber.initiate(arg, sub0));
    return r.senateCommunication as CommDetailShape | undefined;
  } catch (e) {
    if (notFound(e)) return undefined;
    throw e;
  }
}

const SAME_DAY_SHOWN = 5;

// The communications received on the same day. The API's lists have no dates, so the
// neighbouring numbers are read one by one: up, then down, each way until another date, a
// number congress.gov doesn't have, or five found (so never more than 7 requests).
// Following numbers are kept before earlier ones.
async function receivedSameDay(dispatch: AppDispatch, where: Where, number: number, date: string) {
  const found: { n: number; c: CommDetailShape }[] = [];
  for (const step of [1, -1]) {
    for (let n = number + step; n > 0 && found.length < SAME_DAY_SHOWN; n += step) {
      const c = await detail(dispatch, where, n);
      if (!c || dateOf(c) !== date) break;
      found.push({ n, c });
    }
  }
  const rows = where.prefix === 'house-communication' ? houseCommRows : senateCommRows;
  return found
    .sort((a, b) => a.n - b.n)
    .map(({ n, c }) => {
      const r = rows.row({ congress: where.congress, number: n, communicationType: { ...c.communicationType, code: c.communicationType?.code || where.type.toUpperCase() } }, c as never);
      return {
        key: String(n),
        number: r.num!,
        title: r.title || r.fallback || r.num!,
        href: r.href!,
        ...(r.line ? { meta: r.line } : {}),
        ...(r.status ? { status: r.status } : {}),
        date: r.date!,
      };
    });
}

// The Daily Record issue of a date. A year's volume is the year less 1854 and runs into the
// first days of the next January.
async function recordIssue(dispatch: AppDispatch, date: string): Promise<PageLink | null> {
  const volume = Number(date.slice(0, 4)) - 1854;
  const early = date.slice(5, 7) === '01' && Number(date.slice(8)) <= 10;
  for (const v of early ? [volume, volume - 1] : [volume]) {
    let issues: { issueDate?: string; issueNumber?: number | string }[] = [];
    try {
      const r = await run<G.GetDailyCongressionalRecordsByVolumeNumberApiResponse>(dispatch, G.congressApi.endpoints.getDailyCongressionalRecordsByVolumeNumber.initiate({ volumeNumber: v, limit: 250 }, sub0));
      issues = (r.dailyCongressionalRecord ?? []) as typeof issues;
    } catch (e) {
      // a new year's volume may not be there yet
      if (!notFound(e)) throw e;
    }
    const [first] = issues.filter((i) => String(i.issueDate ?? '').slice(0, 10) === date).sort((a, b) => Number(a.issueNumber) - Number(b.issueNumber));
    if (first) {
      const label = new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', day: 'numeric' });
      return { label: `${label} issue`, href: `/daily-congressional-record/${v}/${first.issueNumber}` };
    }
  }
  return null;
}

export function useCommunication({ prefix, congress, type, number }: { prefix: 'house-communication' | 'senate-communication'; congress: number; type: string; number: number }) {
  const isHouse = prefix === 'house-communication';
  const hq = G.useGetHouseCommunicationsByCongressTypeAndNumberQuery({ congress, communicationType: type as 'ec', communicationNumber: number }, { skip: !isHouse });
  const sq = G.useGetSenateCommunicationByCongressTypeAndNumberQuery({ congress, communicationType: type as 'ec', communicationNumber: number }, { skip: isHouse });
  const q = isHouse ? hq : sq;
  const dispatch = useAppDispatch();
  const demoKey = useDemoKey();
  const now = useNow();
  const c = (isHouse ? hq.data?.houseCommunication : sq.data?.senateCommunication) as CommDetailShape | undefined;
  const m = useMemo(() => {
    if (!c) return undefined;
    const code = c.communicationType?.code || type.toUpperCase();
    const facts: Fact[] = [
      { k: 'From', v: join(c.submittingOfficial, c.submittingAgency) },
      { k: 'Received', v: day(c.congressionalRecordDate) },
      { k: 'Referred', v: day(c.committees?.find((x) => x.referralDate)?.referralDate) },
      { k: 'Legal authority', v: c.legalAuthority },
    ];
    const linked: RecordGroup[] = [
      {
        section: 'Referred to',
        items: (c.committees || []).map((x) => ({ label: join(x.name || String(x.systemCode || '').toUpperCase(), x.chamber, x.referralDate && day(x.referralDate)), href: apiHref(x.url) })),
      },
      { section: 'Reporting requirement', items: (c.matchingRequirements || []).filter(hasNumber).map((r) => ({ label: `Requirement ${r.number}`, href: `/house-requirement/${r.number}` })) },
      { section: 'House documents', items: (c.houseDocument || []).map((d) => ({ label: join(d.citation, d.title) })) },
    ];
    return {
      c,
      crumbs: collectionCrumbs(isHouse ? 'house-communications' : 'senate-communications', congress, `${code} ${number}`),
      eyebrow: join(`${code} ${number}`, c.communicationType?.name, c.chamber),
      rulemaking: isRulemaking(c),
      title: c.reportNature || clip(c.abstract, 180) || `${code} ${number}`,
      facts,
      linked,
      abstract: c.abstract || null,
      noAbstract: 'congress.gov has no abstract for this communication.',
      apiPath: `${prefix}/${congress}/${type}/${number}`,
    };
  }, [c, isHouse, prefix, congress, type, number]);
  // ---------- the redesigned page ----------
  const page = useMemo(() => {
    if (!c) return undefined;
    const house = isHouse ? 'House' : 'Senate';
    const numbered = `${c.communicationType?.code || type.toUpperCase()}-${number}`;
    // only House communications name who they came from
    const agency = isHouse ? c.submittingAgency?.trim() : undefined;
    const date = dateOf(c);
    const status = [
      agency && `From ${agency.replace(/\.$/, '')}.`,
      date && `Received ${sentenceDate(date, new Date(now))}.`,
      isRulemaking(c) && 'Rulemaking.',
    ].filter(Boolean).join(' ');
    const committees = c.committees ?? [];
    const official = c.abstract?.trim();
    return {
      number: `${house} communication ${numbered}`,
      title: c.reportNature?.trim() || clip(official, 95) || numbered,
      status: status || undefined,
      text: official || null,
      noText: 'congress.gov has no abstract for this communication.',
      facts: pageFacts([
        ['From', isHouse && [c.submittingOfficial, c.submittingAgency].map((x) => x?.trim()).filter(Boolean).join(', ')],
        ['Received', factDate(date)],
        ['Referred to', committees.map((x) => ({ text: x.name || String(x.systemCode || '').toUpperCase(), href: apiHref(x.url) })).filter((x) => x.text)],
        ['Date referred', uniqBy(committees.map((x) => factDate(x.referralDate)).filter(Boolean), (x) => x).map((text) => ({ text }))],
        ['Chamber', c.chamber || house],
        ['Congress', ordinal(congress)],
        ['Legal authority', c.legalAuthority],
      ]),
      requirements: (c.matchingRequirements ?? []).filter(hasNumber).map((r) => ({ label: `Requirement ${r.number}`, href: `/house-requirement/${r.number}` })),
      documents: (c.houseDocument ?? []).map((d) => join(d.citation, d.title)).filter(Boolean),
      more: { label: `All ${house} communications`, href: collectionHref(`${lc(house)}-communications`) },
    };
  }, [c, isHouse, congress, type, number, now]);

  // both load after the page, not on the demo key, and are left out if a request fails
  const date = dateOf(c);
  const extras = !!date && !demoKey;
  const where = { prefix, congress, type };
  const sameDay = useAsync(() => receivedSameDay(dispatch, where, number, date), [prefix, congress, type, number, date], extras);
  const record = useAsync(() => recordIssue(dispatch, date), [date], extras);

  return { q, m, page, sameDay: sameDay.data ?? [], record: record.data ?? null, refreshing: q.isFetching && !q.isLoading, refresh: () => refetchAll(q) };
}
