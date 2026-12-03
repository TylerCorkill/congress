'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Button, ComboBox, LinkButton, Pagination, Party, ProgressBar, SegmentedControl, Select } from '@congress/ui';
import { useDemoKey } from '@congress/core/store';
import { useAsync, useNow } from '@congress/core/fetching';
import { areaName, cut, FIRST_CONGRESS, loadFingerprint, stateName, type FPBill, type FPPending, type FPScope } from '@congress/core/fingerprint';
import { congressFirstYear, CURRENT_CONGRESS, displayName, fmtDate, label as billLabel, ordinal, PAGE_SIZE, PARTY_NAME, STATES, type PartyKey } from '@congress/core/format';
import { billHref, memberHref, withParams } from '@congress/core/routes';
import { BillStage } from '../bills';
import { Breadcrumbs, KeyRequired, LegendItems, PageHeader, Panel, PanelHead, type Crumb } from '../page';
import { ago, useClock } from '../shell/Chrome';
import { ErrorBox, Loading } from '../ui';
import { FingerprintCharts, PASSED, reachOf, type FPItem } from './shared';
import { ByParty, Compare, Delegation, ShareOfAreas, StateMap } from './panels';

// /fingerprint/{congress}?party=&state=&chamber=: the legislative fingerprint of a whole
// Congress, a party, a state's delegation, or a party within a state (designs: "Legislative
// fingerprint summaries"). One aggregate per Congress (lib/fingerprint.ts) is cut here by
// scope; ?area= lists one policy area's bills under the charts.

const ADJ: Record<PartyKey, string> = { D: 'Democratic', R: 'Republican', I: 'Independent' };
const pct = (n: number, d: number) => `${d ? Math.round((n / d) * 1000) / 10 : 0}%`;

export function FingerprintView({ congress, scope, area, offset }: { congress: number; scope: FPScope; area: string; offset: number }) {
  const demo = useDemoKey();
  const router = useRouter();
  const now = useNow();
  const clock = useClock();
  const { party, state, chamber } = scope;
  const [run, setRun] = useState({ n: 0, fresh: false });
  const [progress, setProgress] = useState<FPPending | null>(null);
  const q = useAsync((signal) => loadFingerprint(congress, { fresh: run.fresh, signal, onProgress: setProgress }), [congress, run.n], !demo);
  const listRef = useRef<HTMLDivElement>(null);

  const href = (o: Partial<FPScope & { congress: number; area: string; offset: number }> = {}) => {
    const c = o.congress ?? congress;
    return withParams(`/fingerprint/${c}`, { party, state, chamber, ...o, congress: '', offset: o.offset || '' });
  };
  const go = (o: Partial<FPScope & { congress: number }>) => router.push(href({ ...o, area: '', offset: 0 }), { scroll: false });

  const fp = q.data?.data;
  const view = useMemo(() => {
    if (!fp) return null;
    const { members, bills } = cut(fp, scope);
    const congressBills = cut(fp, { party: '', state: '', chamber }).bills;
    const items: FPItem[] = bills.map((b) => ({ area: areaName(fp, b), stage: b.stage, introduced: b.introduced, party: fp.members[b.member].party }));
    return { members, bills, congressBills, items };
  }, [fp, scope]); // eslint-disable-line react-hooks/exhaustive-deps -- scope is fixed for this view (keyed)

  useEffect(() => {
    if (area && view) listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [area, view]);

  // ---------- header ----------
  const cName = `${ordinal(congress)} Congress`;
  const years = `${congressFirstYear(congress)}–${congressFirstYear(congress) + 2}`;
  const chamberName = chamber === 'house' ? 'House' : chamber === 'senate' ? 'Senate' : '';
  const sName = state ? stateName(state) : '';
  const crumbs: Crumb[] = [
    ['Members', '/members'],
    ['Fingerprints', party || state || congress !== CURRENT_CONGRESS ? `/fingerprint/${CURRENT_CONGRESS}` : null],
    [cName, party || state ? withParams(`/fingerprint/${congress}`, { chamber }) : null],
    ...(state ? ([[sName, party ? withParams(`/fingerprint/${congress}`, { state, chamber }) : null]] as Crumb[]) : []),
    ...(party ? ([[PARTY_NAME[party], null]] as Crumb[]) : []),
  ];
  const head: { eyebrow: string; title: string; blurb: string; action: [string, string] } = state
    ? party
      ? {
          eyebrow: [cName, sName, PARTY_NAME[party], chamberName].filter(Boolean).join(' · '),
          title: `${sName} ${PARTY_NAME[party]}`,
          blurb: `Bills and resolutions sponsored by ${sName}’s ${ADJ[party]} ${chamber === 'senate' ? 'senators' : chamber === 'house' ? 'representatives' : 'senators and representatives'} in the ${cName}.`,
          action: [`Open the ${sName} delegation`, withParams('/members', { state, party, chamber })],
        }
      : {
          eyebrow: [cName, `${sName} delegation`, chamberName].filter(Boolean).join(' · '),
          title: `${sName}’s legislative fingerprint`,
          blurb: `Bills and resolutions sponsored by ${sName}’s ${chamber === 'senate' ? 'senators' : chamber === 'house' ? 'representatives' : 'senators and representatives'} in the ${cName}.`,
          action: [`Open the ${sName} delegation`, withParams('/members', { state, chamber })],
        }
    : party
      ? {
          eyebrow: [cName, PARTY_NAME[party], chamberName].filter(Boolean).join(' · '),
          title: `${ADJ[party]} fingerprint`,
          blurb: `Bills and resolutions with a ${ADJ[party]} sponsor in the ${chamberName ? `${chamberName} of the ` : ''}${cName}.`,
          action: [`Open ${ADJ[party]} members`, withParams('/members', { party, chamber, congress: congress === CURRENT_CONGRESS ? '' : congress, current: congress === CURRENT_CONGRESS ? '' : 'all' })],
        }
      : {
          eyebrow: [`${cName} · ${years}`, chamberName].filter(Boolean).join(' · '),
          title: 'Legislative fingerprint',
          blurb: `Every bill and resolution introduced in the ${chamberName ? `${chamberName} in the ` : ''}${cName}, by policy area, sponsor party and state.`,
          action: ['Open the bills list', withParams('/', { congress: congress === CURRENT_CONGRESS ? '' : congress })],
        };

  // ---------- scope bar ----------
  const congresses = Array.from({ length: CURRENT_CONGRESS - FIRST_CONGRESS + 1 }, (_, i) => CURRENT_CONGRESS - i);
  const scopeBar = (
    <Panel label="Scope" className="flex flex-wrap items-end gap-x-7 gap-y-4">
      <Select
        label="Congress"
        options={congresses.map((c) => ({ id: String(c), label: `${ordinal(c)} Congress (${congressFirstYear(c)}–${congressFirstYear(c) + 2})` }))}
        value={String(congress)}
        onChange={(c) => go({ congress: Number(c) })}
      />
      <span className="flex items-end gap-2.5">
        <ComboBox
          label="State"
          options={[{ id: '', label: 'All states' }, ...Object.entries(STATES).map(([id, label]) => ({ id, label }))]}
          value={state}
          onChange={(s) => go({ state: s })}
          placeholder="All states"
          className="min-w-48"
        />
        {state && (
          <Link href={href({ state: '', area: '', offset: 0 })} className="flex min-h-10 items-center text-control">
            All states
          </Link>
        )}
      </span>
      <ScopeField label="Party">
        <SegmentedControl
          aria-label="Party"
          options={[
            ['all', 'All'],
            ['D', <Short key="D" long="Democrats" short="Dem." />],
            ['R', <Short key="R" long="Republicans" short="Rep." />],
            ['I', <Short key="I" long="Independents" short="Ind." />],
          ]}
          value={party || 'all'}
          onChange={(p) => go({ party: p === 'all' ? '' : (p as PartyKey) })}
        />
      </ScopeField>
      <ScopeField label="Chamber">
        <SegmentedControl
          aria-label="Chamber"
          options={[
            ['all', 'Both'],
            ['house', 'House'],
            ['senate', 'Senate'],
          ]}
          value={chamber || 'all'}
          onChange={(c) => go({ chamber: c === 'all' ? '' : (c as 'house' | 'senate') })}
        />
      </ScopeField>
    </Panel>
  );

  const top = (
    <>
      <Breadcrumbs items={crumbs} />
      <PageHeader
        eyebrow={head.eyebrow}
        title={head.title}
        blurb={head.blurb}
        actions={
          <Link href={head.action[1]} className="text-control font-medium">
            {head.action[0]}
          </Link>
        }
      />
      {scopeBar}
    </>
  );

  if (demo)
    return (
      <>
        {top}
        <Panel>
          <KeyRequired what="The legislative fingerprint of a Congress" />
        </Panel>
      </>
    );
  if (q.error)
    return (
      <>
        {top}
        <Panel className="flex flex-col gap-3">
          <ErrorBox error={q.error} />
          <Button className="self-start" onPress={() => setRun((r) => ({ n: r.n + 1, fresh: false }))}>
            Try again
          </Button>
        </Panel>
      </>
    );
  if (q.loading || !fp || !view)
    return (
      <>
        {top}
        <Panel className="flex flex-col gap-3">
          {progress?.total ? (
            <ProgressBar
              label={`Building the ${cName}’s fingerprint from each member’s sponsored bills…`}
              value={progress.done}
              max={progress.total}
              valueLabel={`${progress.done.toLocaleString()} of ${progress.total.toLocaleString()} members`}
            />
          ) : (
            <Loading msg={progress ? 'Listing the members of this Congress…' : 'Loading the fingerprint…'} />
          )}
          {progress && (
            <p className="m-0 text-small text-muted">
              The first load of a Congress reads every member’s sponsored legislation from congress.gov, which can take ten minutes; you can leave this page and come back. After that it’s cached on the server ({congress === CURRENT_CONGRESS ? 'for a day' : 'for 30 days'}).
            </p>
          )}
        </Panel>
      </>
    );

  // ---------- totals ----------
  const { members, bills, congressBills, items } = view;
  const total = bills.length;
  const sponsors = new Set(bills.map((b) => b.member)).size;
  const passed = items.filter((b) => PASSED.has(reachOf(b.stage))).length;
  const law = items.filter((b) => b.stage === 'Law').length;
  const whose = chamberName ? `the ${chamberName}’s` : 'the Congress’s';
  const who = party ? PARTY_NAME[party] : 'Members';
  const kpis: [string, string, string][] = [
    [total.toLocaleString(), 'Bills and resolutions', party || state ? `${pct(total, congressBills.length)} of ${whose}` : congress === CURRENT_CONGRESS ? 'introduced so far' : 'introduced'],
    [
      sponsors.toLocaleString(),
      `${who} who sponsored`,
      state ? (sponsors === members.length ? 'the whole delegation' : `of ${members.length} in the delegation`) : `of ${members.length.toLocaleString()} who served`,
    ],
    [passed.toLocaleString(), 'Passed a chamber', `${pct(passed, total)} of them`],
    [law.toLocaleString(), 'Became law', `${pct(law, total)} of them`],
  ];

  // ---------- one policy area's bills ----------
  const split = !party;
  const picked = area && items.some((b) => b.area === area) ? area : null;
  const areaBills = picked ? bills.filter((b) => areaName(fp, b) === picked).sort((a, b) => b.introduced.localeCompare(a.introduced) || Number(b.number) - Number(a.number)) : [];
  const scopeLabel = [sName, party ? PARTY_NAME[party] : '', chamberName].filter(Boolean).join(' · ') || 'Whole Congress';

  const partyBase = party ? cut(fp, { party, state: '', chamber }).bills : congressBills;

  return (
    <>
      {top}
      <section aria-label="Totals" className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))] md:gap-4">
        {kpis.map(([n, label, sub]) => (
          <div key={label} className="flex min-w-0 flex-col gap-0.5 rounded-card border border-line bg-surface px-4 py-4 shadow-card md:px-6 md:py-5">
            <span className="num text-display-xl font-bold">{n}</span>
            <span className="text-body font-medium">{label}</span>
            <span className="text-small text-muted">{sub}</span>
          </div>
        ))}
      </section>

      <Panel className="flex flex-col gap-3.5" label="By policy area">
        <PanelHead
          title="By policy area"
          blurb={`Tile size is the number of bills${split ? '; the strip along each tile’s foot splits it by sponsor party' : ''}. Click a tile to list its bills.`}
          aside={
            split && (
              <LegendItems
                items={[
                  { label: 'Democrats', color: 'var(--c-D)', shape: 'square' },
                  { label: 'Republicans', color: 'var(--c-R)', shape: 'square' },
                  { label: 'Independents', color: 'var(--c-I)', shape: 'square' },
                ]}
              />
            )
          }
        />
        {total ? (
          <FingerprintCharts
            items={items}
            congress={congress}
            now={now}
            picked={picked}
            split={split}
            height={380}
            scopeNote="this scope’s"
            onPick={(k) => router.push(href({ area: picked === k ? '' : k, offset: 0 }), { scroll: false })}
          />
        ) : (
          <p className="m-0 text-muted">No bills or resolutions in this scope.</p>
        )}
      </Panel>

      {picked && (
        <div ref={listRef} className="scroll-mt-4">
          <Panel padded={false} label={`${picked} bills`}>
            <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3.5 md:px-6">
              <h2 className="m-0 font-sans text-heading">
                {picked} <span className="num font-normal text-muted">· {areaBills.length.toLocaleString()} bills</span>
              </h2>
              <span className="text-small text-muted">{scopeLabel}</span>
              <LinkButton className="ml-auto" href={href({ area: '', offset: 0 })} routerOptions={{ scroll: false }}>
                Close
              </LinkButton>
            </div>
            <ul className="m-0 list-none p-0">
              {areaBills.slice(offset, offset + PAGE_SIZE).map((b) => (
                <AreaBill key={`${b.type}${b.number}`} b={b} sponsor={fp.members[b.member]} congress={congress} />
              ))}
            </ul>
            <Pagination offset={offset} size={PAGE_SIZE} total={areaBills.length} hrefFor={(o) => href({ area: picked, offset: o })} className="border-t border-line" />
          </Panel>
        </div>
      )}

      {!party && !state && (
        <>
          <ByParty fp={fp} bills={bills} partyHref={(p) => href({ party: p, area: '', offset: 0 })} />
          <StateMap fp={fp} members={members} bills={bills} party="" stateHref={(s) => href({ state: s, area: '', offset: 0 })} />
        </>
      )}
      {party && !state && (
        <>
          <ShareOfAreas fp={fp} party={party} bills={bills} all={congressBills} />
          <StateMap fp={fp} members={members} bills={bills} party={party} stateHref={(s) => href({ state: s, area: '', offset: 0 })} />
        </>
      )}
      {state && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,30rem),1fr))] items-start gap-6">
          <Delegation fp={fp} title={party ? `${sName} ${PARTY_NAME[party]}` : 'Delegation'} members={members} bills={bills} />
          <Compare
            fp={fp}
            title={party ? `Compared with all ${PARTY_NAME[party]}` : `Compared with the whole ${chamberName || 'Congress'}`}
            who={party ? `${sName} ${PARTY_NAME[party]}` : sName}
            against={party ? `all ${PARTY_NAME[party]}` : `the whole ${chamberName || 'Congress'}`}
            bills={bills}
            base={partyBase}
          />
        </div>
      )}

      <p className="m-0 flex flex-wrap items-center gap-3 text-small text-muted">
        <span>
          Built from each member’s sponsored legislation on congress.gov
          {q.data && clock ? ` · updated ${ago(q.data.at, clock)}` : ''}. Each bill has one sponsor, whose party and state it counts under; stages are read from its latest action.
        </span>
        <Button variant="quiet" onPress={() => (setProgress(null), setRun((r) => ({ n: r.n + 1, fresh: true })))}>
          Rebuild
        </Button>
      </p>
    </>
  );
}

// A label that shortens on phones ("Dem."), so the party control fits on one line. The
// hidden one is display: none, so it isn't read twice.
function Short({ long, short }: { long: string; short: string }) {
  return (
    <>
      <span className="md:hidden">{short}</span>
      <span className="max-md:hidden">{long}</span>
    </>
  );
}

function ScopeField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span aria-hidden="true" className="text-label tracking-caps text-muted uppercase">
        {label}
      </span>
      {children}
    </div>
  );
}

function AreaBill({ b, sponsor, congress }: { b: FPBill; sponsor: { bioguideId: string; name: string; party: PartyKey; state: string; chamber: string; district: number | null }; congress: number }) {
  const href = billHref(congress, b.type, b.number);
  const tag = [sponsor.party, sponsor.state, sponsor.chamber === 'House' && sponsor.district ? sponsor.district : null].filter(Boolean).join('-');
  return (
    <li className="bill-item">
      <Link className="bill-num" href={href}>
        {billLabel(b.type, b.number)}
      </Link>
      <div>
        <Link className="bill-title" href={href}>
          {b.title}
        </Link>
        <div className="mt-[3px] flex flex-wrap items-center gap-x-2 text-small text-muted">
          <span>Introduced {fmtDate(b.introduced)} by</span>
          <Link href={memberHref(sponsor.bioguideId)}>{displayName(sponsor.name)}</Link>
          <Party party={sponsor.party}>{tag}</Party>
        </div>
      </div>
      <div className="flex items-center gap-1.5">
        <BillStage stage={b.stage} />
      </div>
    </li>
  );
}
