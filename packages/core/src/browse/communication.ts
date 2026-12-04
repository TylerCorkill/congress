'use client';

import { useMemo } from 'react';
import * as G from '@congress/api/generated';
import { clip, day, join } from '../format';
import { apiHref } from '../routes';
import { collectionCrumbs, refetchAll, type Fact, type RecordGroup } from './details';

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

export function useCommunication({ prefix, congress, type, number }: { prefix: 'house-communication' | 'senate-communication'; congress: number; type: string; number: number }) {
  const isHouse = prefix === 'house-communication';
  const hq = G.useGetHouseCommunicationsByCongressTypeAndNumberQuery({ congress, communicationType: type as 'ec', communicationNumber: number }, { skip: !isHouse });
  const sq = G.useGetSenateCommunicationByCongressTypeAndNumberQuery({ congress, communicationType: type as 'ec', communicationNumber: number }, { skip: isHouse });
  const q = isHouse ? hq : sq;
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
      { section: 'Reporting requirement', items: (c.matchingRequirements || []).map((r) => ({ label: `Requirement ${r.number}`, href: `/house-requirement/${r.number}` })) },
      { section: 'House documents', items: (c.houseDocument || []).map((d) => ({ label: join(d.citation, d.title) })) },
    ];
    return {
      c,
      crumbs: collectionCrumbs(isHouse ? 'house-communications' : 'senate-communications', congress, `${code} ${number}`),
      eyebrow: join(`${code} ${number}`, c.communicationType?.name, c.chamber),
      rulemaking: String(c.isRulemaking) === 'True' || c.isRulemaking === true,
      title: c.reportNature || clip(c.abstract, 180) || `${code} ${number}`,
      facts,
      linked,
      abstract: c.abstract || null,
      noAbstract: 'congress.gov has no abstract for this communication.',
      apiPath: `${prefix}/${congress}/${type}/${number}`,
    };
  }, [c, isHouse, prefix, congress, type, number]);
  return { q, m, refreshing: q.isFetching && !q.isLoading, refresh: () => refetchAll(q) };
}
