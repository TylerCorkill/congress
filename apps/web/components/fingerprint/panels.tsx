'use client';

import Link from 'next/link';
import { useState } from 'react';
import { DivergingBars, Party, SegmentedControl, ShareBars, sharePct, StateTileMap, type StateTile } from '@congress/ui';
import { NO_AREA, STATE_GRID, stateName, type Fingerprint, type FPBill, type FPMember } from '@congress/core/fingerprint';
import { displayName, PARTY_NAME, type PartyKey } from '@congress/core/format';
import { memberHref } from '@congress/core/routes';
import { LegendItems, Panel, PanelHead } from '../page';
import { Avatar, photoUrl } from '../ui';

// The scope-specific panels of /fingerprint/{congress}: By party and By state (whole
// Congress), Share of each area (a party), Delegation and the comparison (a state).

const PARTY_COLOR: Record<PartyKey, string> = { D: 'var(--c-D)', R: 'var(--c-R)', I: 'var(--c-I)' };

// Bill counts by policy area name, "No policy area yet" left out.
function byArea(fp: Fingerprint, bills: FPBill[]) {
  const m = new Map<string, number>();
  for (const b of bills) if (b.area >= 0) m.set(fp.areas[b.area], (m.get(fp.areas[b.area]) || 0) + 1);
  return m;
}

// ---------- whole Congress: by party ----------

export function ByParty({ fp, bills, partyHref }: { fp: Fingerprint; bills: FPBill[]; partyHref: (p: PartyKey) => string }) {
  const by: Record<PartyKey, Map<string, number>> = { D: new Map(), R: new Map(), I: new Map() };
  for (const b of bills) {
    if (b.area < 0) continue;
    const m = by[fp.members[b.member].party];
    m.set(fp.areas[b.area], (m.get(fp.areas[b.area]) || 0) + 1);
  }
  const top = [...byArea(fp, bills)].sort((a, b) => b[1] - a[1]).slice(0, 10);
  const ind = bills.filter((b) => fp.members[b.member].party === 'I').length;
  return (
    <Panel className="flex flex-col gap-3.5" label="By party">
      <PanelHead
        title="By party"
        blurb="Bills sponsored in the ten largest policy areas. Pick a side to open that party’s fingerprint."
        aside={
          <span className="flex gap-4 text-control">
            <Link href={partyHref('D')}>Democrats →</Link>
            <Link href={partyHref('R')}>Republicans →</Link>
          </span>
        }
      />
      <DivergingBars
        rows={top.map(([name]) => ({ key: name, label: name, left: by.D.get(name) || 0, right: by.R.get(name) || 0 }))}
        leftLabel="Democrats"
        rightLabel="Republicans"
        middleLabel="Policy area"
        leftColor={PARTY_COLOR.D}
        rightColor={PARTY_COLOR.R}
        caption="Bills sponsored by Democrats and Republicans in the ten largest policy areas"
      />
      <p className="m-0 text-small text-muted">
        {ind ? (
          <>
            Independents sponsored {ind.toLocaleString()} bill{ind === 1 ? '' : 's'}, not shown here (
            <Link href={partyHref('I')} className="underline">
              their fingerprint
            </Link>
            ).
          </>
        ) : (
          'No Independent sponsored a bill in this scope.'
        )}
      </p>
    </Panel>
  );
}

// ---------- a party: its share of each area ----------

export function ShareOfAreas({ fp, party, bills, all }: { fp: Fingerprint; party: PartyKey; bills: FPBill[]; all: FPBill[] }) {
  const mine = byArea(fp, bills);
  // Areas with too few bills say little about a party's share.
  const rows = [...byArea(fp, all)]
    .filter(([, n]) => n >= 20)
    .map(([name, n]) => ({ key: name, label: name, value: (mine.get(name) || 0) / n, mark: 0.5 }))
    .sort((a, b) => b.value - a.value);
  return (
    <Panel className="flex flex-col gap-3.5" label="Share of each area">
      <PanelHead
        title="Share of each area"
        blurb={`Of all bills in a policy area this Congress, the share ${PARTY_NAME[party]} sponsored. The line marks half. Areas with at least 20 bills.`}
      />
      <ShareBars rows={rows} color={PARTY_COLOR[party]} />
    </Panel>
  );
}

// ---------- by state (tile map) ----------

export function StateMap({ fp, members, bills, party, stateHref }: { fp: Fingerprint; members: FPMember[]; bills: FPBill[]; party: PartyKey | ''; stateHref: (s: string) => string }) {
  const [measure, setMeasure] = useState<'per' | 'total'>('per');
  const served = new Map<string, number>();
  for (const m of members) served.set(m.state, (served.get(m.state) || 0) + 1);
  const count = new Map<string, number>();
  for (const b of bills) {
    const s = fp.members[b.member].state;
    count.set(s, (count.get(s) || 0) + 1);
  }
  const who = party ? PARTY_NAME[party] : 'members';
  const tiles: StateTile[] = Object.entries(STATE_GRID).map(([code, [col, row]]) => {
    const n = count.get(code) || 0;
    const people = served.get(code) || 0;
    const per = people ? n / people : null;
    const value = measure === 'per' ? per : people ? n : null;
    const text = value == null ? undefined : measure === 'per' ? (per! >= 10 ? Math.round(per!).toString() : per!.toFixed(1)) : n.toLocaleString();
    const label = people
      ? `${stateName(code)}: ${n.toLocaleString()} bill${n === 1 ? '' : 's'} from ${people} ${party ? PARTY_NAME[party] : 'member' + (people === 1 ? '' : 's')}${people ? `, ${(n / people).toFixed(1)} per member` : ''}`
      : `${stateName(code)}: no ${who} in the delegation`;
    return { code, col, row, value, text, label, href: stateHref(code) };
  });
  return (
    <Panel className="flex flex-col gap-3.5" label="By state">
      <PanelHead
        title="By state"
        blurb={
          party
            ? `Bills per ${{ D: 'Democratic', R: 'Republican', I: 'Independent' }[party]} member of each state’s delegation. A dash: none in the delegation. Pick a state for its fingerprint.`
            : measure === 'per'
              ? 'Bills per member of each state’s delegation, so large and small states compare. Pick a state for its fingerprint.'
              : 'Bills sponsored by each state’s delegation. Pick a state for its fingerprint.'
        }
        aside={
          <SegmentedControl
            aria-label="Measure"
            options={[
              ['per', 'Per member'],
              ['total', 'Total'],
            ]}
            value={measure}
            onChange={setMeasure}
          />
        }
      />
      <StateTileMap tiles={tiles} aria-label="States" legend={['Fewer', measure === 'per' ? 'More bills per member' : 'More bills']} />
    </Panel>
  );
}

// ---------- a state: the delegation ----------

export function Delegation({ fp, title, members, bills }: { fp: Fingerprint; title: string; members: FPMember[]; bills: FPBill[] }) {
  const idx = new Map(fp.members.map((m, i) => [m.bioguideId, i]));
  const per = new Map<number, FPBill[]>();
  for (const b of bills) per.set(b.member, [...(per.get(b.member) || []), b]);
  const rows = members
    .map((m) => {
      const list = per.get(idx.get(m.bioguideId)!) || [];
      const areas = byArea(fp, list);
      const topArea = [...areas].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
      return { m, n: list.length, topArea };
    })
    .sort((a, b) => b.n - a.n || a.m.name.localeCompare(b.m.name));
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <Panel padded={false} label={title}>
      <div className="px-5 pt-4 pb-3 md:px-6">
        <PanelHead title={title} blurb="Bills and resolutions each sponsored this Congress." />
      </div>
      <ul className="m-0 list-none p-0">
        {rows.map(({ m, n, topArea }) => {
          const tag = [m.party, m.state, m.chamber === 'House' && m.district ? m.district : null].filter(Boolean).join('-');
          return (
            <li key={m.bioguideId} className="grid grid-cols-[auto_minmax(0,1fr)_2.5rem] items-center gap-x-3.5 gap-y-1 border-t border-line px-5 py-3 md:grid-cols-[auto_minmax(0,1fr)_8rem_2.5rem] md:px-6">
              <Avatar url={photoUrl(m.bioguideId)} name={displayName(m.name)} />
              <span className="flex min-w-0 flex-col">
                <span className="flex flex-wrap items-center gap-2">
                  <Link href={memberHref(m.bioguideId)} className="font-serif text-body-lg font-semibold">
                    {displayName(m.name)}
                  </Link>
                  <Party party={m.party}>{tag}</Party>
                </span>
                <span className="text-small text-muted">
                  {m.chamber === 'Senate' ? 'Senate' : m.district ? `House · District ${m.district}` : 'House · At-large'}
                  {topArea ? ` · most in ${topArea}` : ''}
                </span>
              </span>
              <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-surface-2 max-md:hidden">
                <span className="block h-full rounded-full" style={{ width: `${(n / max) * 100}%`, background: PARTY_COLOR[m.party] }} />
              </span>
              <span className="num text-right font-semibold">{n.toLocaleString()}</span>
            </li>
          );
        })}
      </ul>
      {!rows.length && <p className="m-0 border-t border-line px-6 py-4 text-muted">No one in this scope.</p>}
    </Panel>
  );
}

// ---------- a state: compared with a baseline ----------

export function Compare({
  fp,
  title,
  who,
  against,
  bills,
  base,
}: {
  fp: Fingerprint;
  title: string;
  /** "Oregon", "Oregon Democrats" */
  who: string;
  /** "the whole Congress", "all Democrats" */
  against: string;
  bills: FPBill[];
  base: FPBill[];
}) {
  const mine = byArea(fp, bills);
  const theirs = byArea(fp, base);
  const rows = [...mine]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([name, n]) => {
      const value = n / Math.max(1, bills.length);
      const mark = (theirs.get(name) || 0) / Math.max(1, base.length);
      return {
        key: name,
        label: name,
        value,
        mark,
        text: (
          <>
            <b className="font-semibold text-ink">{sharePct(value)}</b> vs {sharePct(mark)}
          </>
        ),
      };
    });
  // A full bar is the next 5% above the largest share either way.
  const scale = Math.min(1, Math.ceil(Math.max(0.05, ...rows.flatMap((r) => [r.value, r.mark])) * 20) / 20);
  return (
    <Panel className="flex flex-col gap-3" label={title}>
      <PanelHead title={title} blurb={`Share of bills in each policy area (${NO_AREA.toLowerCase()} left out). A bar past the line: a bigger share of ${who}’s bills than of ${against}’s.`} />
      <LegendItems
        items={[
          { label: who, color: 'var(--accent)', shape: 'square' },
          { label: against.replace(/^the /, 'The '), color: 'var(--text)', shape: 'diamond' },
        ]}
      />
      <ShareBars rows={rows} color="var(--accent)" scale={scale} labelWidth="md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_5.5rem]" />
    </Panel>
  );
}
