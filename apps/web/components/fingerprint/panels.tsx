'use client';

import Link from 'next/link';
import { useState } from 'react';
import { DivergingBars, Party, SegmentedControl, ShareBars, sharePct, StateTileMap, type StateTile } from '@congress/ui';
import { type Fingerprint, type FPBill, type FPMember } from '@congress/core/fingerprint';
import { byPartyRows, compareBlurb, compareRows, delegationRows, PARTY_COLOR, shareOfAreasRows, stateTiles } from '@congress/core/charts/fingerprint';
import { displayName, PARTY_NAME, type PartyKey } from '@congress/core/format';
import { memberHref } from '@congress/core/routes';
import { LegendItems, Panel, PanelHead } from '../page';
import { Avatar, photoUrl } from '../ui';

// The scope-specific panels of /fingerprint/{congress}: By party and By state (whole
// Congress), Share of each area (a party), Delegation and the comparison (a state).

// The data is @congress/core/charts/fingerprint's; this file draws it.

// ---------- whole Congress: by party ----------

export function ByParty({ fp, bills, partyHref }: { fp: Fingerprint; bills: FPBill[]; partyHref: (p: PartyKey) => string }) {
  const { rows, independents: ind } = byPartyRows(fp, bills);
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
        rows={rows}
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
  const rows = shareOfAreasRows(fp, bills, all);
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
  const tiles: StateTile[] = stateTiles(fp, members, bills, party, measure, stateHref);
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
  const rows = delegationRows(fp, members, bills);
  return (
    <Panel padded={false} label={title}>
      <div className="px-5 pt-4 pb-3 md:px-6">
        <PanelHead title={title} blurb="Bills and resolutions each sponsored this Congress." />
      </div>
      <ul className="m-0 list-none p-0">
        {rows.map(({ m, n, tag, seat, fill }) => {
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
                <span className="text-small text-muted">{seat}</span>
              </span>
              <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-surface-2 max-md:hidden">
                <span className="block h-full rounded-full" style={{ width: `${fill * 100}%`, background: PARTY_COLOR[m.party] }} />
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
  const c = compareRows(fp, bills, base);
  const rows = c.rows.map((r) => ({
    ...r,
    text: (
      <>
        <b className="font-semibold text-ink">{sharePct(r.value)}</b> vs {sharePct(r.mark)}
      </>
    ),
  }));
  const scale = c.scale;
  return (
    <Panel className="flex flex-col gap-3" label={title}>
      <PanelHead title={title} blurb={compareBlurb(who, against)} />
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
