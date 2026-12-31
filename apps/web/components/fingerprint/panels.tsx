'use client';

import Link from 'next/link';
import { useId, useState, type ReactNode } from 'react';
import { DivergingBars, PartySplit, RadioGroup, ShareBars, sharePct, StateTileMap } from '@congress/ui';
import { type Fingerprint, type FPBill, type FPMember } from '@congress/core/fingerprint';
import { byPartyRows, compareBlurb, compareLineNote, compareRows, HALF_LINE_NOTE, PARTY_COLOR, shareOfAreasRows, stateTiles, type delegationRows } from '@congress/core/charts/fingerprint';
import { memberBillsLine, type sectionWords } from '@congress/core/fingerprintWords';
import { displayName, type PartyKey } from '@congress/core/format';
import { partyState } from '@congress/core/memberList';
import { memberHref } from '@congress/core/routes';
import { NameColumns } from '../NameColumns';

// The sections of /fingerprint/{congress} about who introduced the bills: the state map and
// the two parties (whole Congress), a party's share of each area, a state's comparison and
// its members. Which show, and in what order, is view.sections.

// The data is @congress/core/charts/fingerprint's and the words fingerprintWords'; this file draws them.

type Words = ReturnType<typeof sectionWords>;

const textLink = 'inline-flex min-h-11 items-center underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent';

/** A plain heading, its explanation and what it heads. */
export function Section({ title, blurb, children }: { title: string; blurb?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-5">
      <h2 id={id} className="m-0 text-section">
        {title}
      </h2>
      {blurb && <p className="m-0 text-small text-muted">{blurb}</p>}
      {children}
    </section>
  );
}

// ---------- by state (tile map) ----------

export function StateMap({
  fp,
  members,
  bills,
  party,
  words,
  stateHref,
}: {
  fp: Fingerprint;
  members: FPMember[];
  bills: FPBill[];
  party: PartyKey | '';
  words: Words['map'];
  stateHref: (s: string) => string;
}) {
  const [measure, setMeasure] = useState<'total' | 'per'>('total');
  return (
    <Section title={words.title} blurb={words.blurb[measure]}>
      <RadioGroup label={words.measureLabel} options={words.measures} value={measure} onChange={setMeasure} />
      <StateTileMap tiles={stateTiles(fp, members, bills, party, measure, stateHref)} aria-label="States" unit={words.units[measure]} />
    </Section>
  );
}

// ---------- by party ----------

/** The two-sided bars, the links to each party's fingerprint and what the bars leave out; the whole Congress also gets the counts. */
export function ByParty({
  fp,
  bills,
  words,
  counts,
  links,
  independents,
}: {
  fp: Fingerprint;
  bills: FPBill[];
  words: Words['bothParties'];
  /** Bills by their sponsor's party, for PartySplit; null to leave it out. */
  counts: Record<PartyKey, number> | null;
  links: { label: string; href: string }[];
  independents: { text: string; link: { label: string; href: string } | null };
}) {
  return (
    <Section title={words.title}>
      {counts && <PartySplit counts={counts} />}
      <p className="m-0 text-small text-muted">{words.blurb}</p>
      <DivergingBars
        rows={byPartyRows(fp, bills).rows}
        leftLabel="Democrats"
        rightLabel="Republicans"
        middleLabel="Policy area"
        leftColor={PARTY_COLOR.D}
        rightColor={PARTY_COLOR.R}
        caption="Bills sponsored by Democrats and Republicans in the ten largest policy areas"
      />
      <p className="m-0 flex flex-wrap gap-x-6">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className={textLink}>
            {l.label}
          </Link>
        ))}
      </p>
      <p className="m-0 flex flex-wrap items-center gap-x-4 text-small text-muted">
        <span>{independents.text}</span>
        {independents.link && (
          <Link href={independents.link.href} className={textLink}>
            {independents.link.label}
          </Link>
        )}
      </p>
    </Section>
  );
}

// ---------- a party: its share of each area ----------

export function ShareOfAreas({ fp, party, bills, all, words }: { fp: Fingerprint; party: PartyKey; bills: FPBill[]; all: FPBill[]; words: Words['share'] }) {
  return (
    <Section title={words.title} blurb={words.blurb}>
      <ShareBars rows={shareOfAreasRows(fp, bills, all)} color={PARTY_COLOR[party]} lineNote={HALF_LINE_NOTE} />
    </Section>
  );
}

// ---------- a state: compared with a baseline ----------

export function Compare({ fp, words, bills, base }: { fp: Fingerprint; words: Words['compare']; bills: FPBill[]; base: FPBill[] }) {
  const { title, who, against } = words;
  const c = compareRows(fp, bills, base);
  const rows = c.rows.map((r) => ({
    ...r,
    text: (
      <>
        <b className="font-bold text-ink">{sharePct(r.value)}</b> vs {sharePct(r.mark)}
      </>
    ),
  }));
  return (
    <Section title={title} blurb={compareBlurb(who, against)}>
      <ShareBars rows={rows} color="var(--mark)" barLabel={who} lineNote={compareLineNote(against)} scale={c.scale} labelWidth="@xl:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_7rem]" />
    </Section>
  );
}

// ---------- a state: its members ----------

export function Delegation({ rows, words }: { rows: ReturnType<typeof delegationRows>; words: Words['members'] }) {
  return (
    <Section title={words.title} blurb={words.blurb}>
      {/* never empty: a choice with bills has their sponsors, and one without shows no sections */}
      <NameColumns
        rows={rows.map(({ m, n, line }) => ({
          key: m.bioguideId,
          name: displayName(m.name),
          href: memberHref(m.bioguideId),
          party: m.party,
          tag: partyState(m),
          note: memberBillsLine(n, line),
        }))}
      />
    </Section>
  );
}
