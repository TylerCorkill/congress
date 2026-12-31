import { areaCounts, NO_AREA, PASSED, reachOf, reachRows, stateName, type FPChamber, type FPItem, type FPScope } from './fingerprint';
import { congressFirstYear, ordinal, PARTY_NAME, PARTY_ONE, plural, type PartyKey } from './format';
import type { Stage } from './status';

// The words and rows of the redesigned fingerprint page (/fingerprint/{congress}), by fixed
// rules, so the web and the phone say the same. Pure; useFingerprintView returns them.

export const PARTY_ADJ: Record<PartyKey, string> = { D: 'Democratic', R: 'Republican', I: 'Independent' };

/** Where a bill stands, in words. The aggregate has no action text to make a sentence from. */
export const STAGE_PHRASE: Record<Stage, string> = {
  Introduced: 'Introduced',
  Committee: 'In committee',
  'Passed House': 'Passed the House',
  'Passed Senate': 'Passed the Senate',
  'To President': 'Sent to the President',
  Law: 'Became law',
  Vetoed: 'Vetoed',
  Failed: 'Failed to pass',
};

export const chamberName = (chamber: FPChamber) => (chamber === 'house' ? 'House' : chamber === 'senate' ? 'Senate' : '');

// Delegates and a resident commissioner only: no senators. VI and MP are plural.
const NO_SENATORS = ['AS', 'DC', 'GU', 'MP', 'PR', 'VI'];
const PLURAL = ['MP', 'VI'];
const bareName = (state: string) => (state === 'VI' ? 'Virgin Islands' : stateName(state));
const inText = (state: string) => (['DC', 'MP', 'VI'].includes(state) ? `the ${bareName(state)}` : bareName(state));
const possessive = (state: string) => `${inText(state)}${PLURAL.includes(state) ? '’' : '’s'}`;

/** "What Texas Democrats work on"; "worked on" for a past Congress. The chamber doesn't change it. */
export function fingerprintTitle(congress: number, { party, state }: FPScope, current: number): string {
  const past = congress !== current;
  const plural = !!party || PLURAL.includes(state);
  const verb = past ? 'worked on' : plural ? 'work on' : 'works on';
  const who = party ? [state && bareName(state), PARTY_NAME[party]].filter(Boolean).join(' ') : state ? inText(state) : past ? `the ${ordinal(congress)} Congress` : 'this Congress';
  return `What ${who} ${verb}`;
}

/** The sentence under the title. */
export function fingerprintSentence(congress: number, { party, state, chamber }: FPScope): string {
  const c = `the ${ordinal(congress)} Congress`;
  const house = chamberName(chamber);
  if (state) {
    const territory = NO_SENATORS.includes(state);
    if (territory && chamber === 'senate') {
      const name = inText(state);
      return `${name[0]!.toUpperCase()}${name.slice(1)} ${PLURAL.includes(state) ? 'have' : 'has'} no senators.`;
    }
    const people = territory ? 'delegate' : chamber === 'senate' ? 'senators' : chamber === 'house' ? 'representatives' : 'senators and representatives';
    const whose = [possessive(state), party && PARTY_ADJ[party], people].filter(Boolean).join(' ');
    return `Bills and resolutions introduced by ${whose} in ${c}, sorted by subject and member.`;
  }
  if (party) return `Bills and resolutions introduced ${house ? `in the ${house} ` : ''}by ${PARTY_ADJ[party]} members of ${c}, sorted by subject and state.`;
  return `Every bill and resolution introduced in ${house ? `the ${house} in ` : ''}${c}, sorted by subject, state and party.`;
}

export type FingerprintTotals = {
  total: number;
  /** Bills in the whole Congress, or the chosen chamber. */
  congressTotal: number;
  /** Members who introduced one. */
  sponsors: number;
  /** Members in the choice, everyone who introduced one included. */
  served: number;
  /** Passed at least one chamber. */
  passed: number;
  law: number;
};

/** The count tiles, in StatTiles' shape. */
export function fingerprintTiles({ party }: FPScope, t: FingerprintTotals) {
  return [
    { label: 'Bills and resolutions', value: t.total.toLocaleString() },
    { label: `${party ? PARTY_NAME[party] : 'Members'} who introduced one`, value: t.sponsors.toLocaleString() },
    { label: 'Passed a chamber', value: t.passed.toLocaleString() },
    { label: 'Became law', value: t.law.toLocaleString() },
  ];
}

// One decimal; a count above zero never reads as none.
const percent = (n: number, d: number) => {
  const p = Math.round((n / d) * 1000) / 10;
  return n && !p ? 'less than 0.1%' : `${p}%`;
};
const capital = (s: string) => `${s[0]!.toUpperCase()}${s.slice(1)}`;

function whoIntroduced({ party, state }: FPScope, { sponsors, served }: FingerprintTotals, filling: boolean): string {
  const n = sponsors.toLocaleString();
  const of = served.toLocaleString();
  if (state) {
    if (filling) return served === 1 ? 'The one member of the delegation listed so far introduced one.' : `${n} of the ${of} in the delegation listed so far introduced one.`;
    return sponsors === served ? 'The whole delegation introduced one.' : `${n} of the ${of} in the delegation introduced one.`;
  }
  const one = party ? PARTY_ONE[party] : 'member';
  const many = party ? PARTY_NAME[party] : 'members';
  const which = filling ? 'congress.gov lists so far' : 'who served';
  return served === 1 ? `The one ${one} ${which} introduced one.` : `${n} of the ${of} ${many} ${which} introduced one.`;
}

/**
 * The sentence under the tiles; null with no bills. `items` are the choice's bills and
 * `filling` is memberListFilling(). One bill is told as it is, not as a percentage.
 */
export function fingerprintSummary(
  congress: number,
  scope: FPScope,
  totals: FingerprintTotals,
  { items, current, filling }: { items: FPItem[]; current: number; filling: boolean },
): string | null {
  const { total, congressTotal, passed, law } = totals;
  if (!total) return null;
  const chamber = chamberName(scope.chamber);
  const share = scope.party || scope.state ? `That is ${percent(total, congressTotal)} of the ${chamber || 'Congress'}’s bills. ` : '';
  let outcome = `${capital(percent(passed, total))} of the bills passed a chamber and ${percent(law, total)} became law.`;
  if (total === 1) {
    const stage = items[0]!.stage;
    const did = law
      ? 'became law'
      : passed
        ? 'passed a chamber'
        : reachOf(stage) === 'Stopped'
          ? STAGE_PHRASE[stage].replace('Vetoed', 'was vetoed').replace('Failed', 'failed')
          : congress === current
            ? 'has not passed a chamber'
            : 'did not pass a chamber';
    outcome = `The one bill or resolution ${did}.`;
  }
  return `${share}${whoIntroduced(scope, totals, filling)} ${outcome}`;
}

/** The totals the tiles and their sentence are made of, but for the two bill lists' lengths. */
export function outcomeCounts(items: FPItem[]) {
  return { passed: items.filter((b) => PASSED.has(reachOf(b.stage))).length, law: items.filter((b) => b.stage === 'Law').length };
}

// ---------- by subject ----------

/** How many subject bars show before "Show all". */
export const SUBJECTS_SHOWN = 12;
export const SHOW_ALL = 'Show all';
export const SHOW_FEWER = 'Show the twelve largest';

/**
 * A bar for every policy area with a bill, largest first (BarList items; `href` opens its
 * bills), and the note above them. Bills with no area are only in the note.
 */
export function subjectBars(items: FPItem[], areaHref: (area: string) => string, picked: string | null) {
  const counts = areaCounts(items);
  const rows = counts.filter(([name]) => name !== NO_AREA).map(([name, c]) => ({ id: name, label: name, value: c.n, href: areaHref(name) }));
  const n = rows.length;
  const all = n === 1 ? 'One policy area.' : n ? `All ${n} policy areas.` : '';
  const without = counts.find(([name]) => name === NO_AREA)?.[1].n ?? 0;
  return {
    items: rows,
    /** Whether there is more than the first twelve to show. */
    more: n > SUBJECTS_SHOWN,
    /** The chosen area is after the twelfth, so the list starts open. */
    startOpen: rows.findIndex((r) => r.id === picked) >= SUBJECTS_SHOWN,
    note: {
      /** With the rest closed, and open. */
      areas: n > SUBJECTS_SHOWN ? `The twelve largest of ${n} policy areas.` : all,
      areasOpen: all,
      noArea: without ? { text: without === 1 ? '1 bill has no area yet.' : `${without.toLocaleString()} bills have no area yet.`, href: areaHref(NO_AREA) } : null,
    },
  };
}

// The order a bill moves in; vetoed and failed, which end that, come last.
const STAGE_ORDER = ['Introduced', 'Committee', 'Passed', 'To President', 'Law', 'Stopped'];

/** "Where they stand" as BarList items: reachRows' labels and zeros, in the order a bill moves, with no colours. */
export const stageBars = (items: FPItem[]) =>
  reachRows(items)
    .sort((a, b) => STAGE_ORDER.indexOf(a.key) - STAGE_ORDER.indexOf(b.key))
    .map((r) => ({ id: r.key, label: r.label, value: r.n }));

// ---------- the filters and the fixed words ----------

export const PARTY_OPTIONS = [
  { id: '', label: 'All parties' },
  { id: 'R', label: 'Republican' },
  { id: 'D', label: 'Democratic' },
  { id: 'I', label: 'Independent' },
];
export const CHAMBER_OPTIONS = [
  { id: '', label: 'Both chambers' },
  { id: 'house', label: 'House' },
  { id: 'senate', label: 'Senate' },
];
/** "119th, 2025 to 2026" */
export const congressOption = (c: number) => ({ id: String(c), label: `${ordinal(c)}, ${congressFirstYear(c)} to ${congressFirstYear(c) + 1}` });

export const NO_BILLS = 'No bills or resolutions for this choice.';
export const FAILED_TITLE = 'The fingerprint didn’t load';
export const KEY_TITLE = 'An API key is needed';
/** The last line. `updated` is how long ago the data was built ("2 hours ago"), '' if unknown. */
export const builtFrom = (updated: string) =>
  `Built from each member’s sponsored legislation on congress.gov${updated ? ` · updated ${updated}` : ''}. Each bill has one sponsor, whose party and state it counts under; stages are read from its latest action.`;

// ---------- the sections below ----------

export type FingerprintSection = 'map' | 'partySplit' | 'bothParties' | 'share' | 'compare';

/** The sections of a choice, in order. A state also has its members (below the chosen bills). */
export function fingerprintSections({ party, state }: FPScope): FingerprintSection[] {
  if (state) return party ? ['compare'] : ['compare', 'bothParties'];
  return party ? ['map', 'share'] : ['map', 'partySplit', 'bothParties'];
}

/** The headings and explanations of the sections below, and the words of their parts. */
export function sectionWords({ party, state, chamber }: FPScope, filling: boolean) {
  const whole = `the whole ${chamberName(chamber) || 'Congress'}`;
  const name = state ? stateName(state) : '';
  const who = party ? `${name} ${PARTY_NAME[party]}` : name;
  const against = party ? `all ${PARTY_NAME[party]}` : whole;
  const pick = 'Pick a state for its fingerprint.';
  return {
    map: {
      title: 'By state',
      /** The second is under "bills per member". */
      blurb: {
        total: party ? `Bills sponsored by each state’s ${PARTY_NAME[party]}. A dash: none in the delegation. ${pick}` : `Bills sponsored by each state’s delegation. ${pick}`,
        per: party
          ? `Bills per ${PARTY_ADJ[party]} member of each state’s delegation. A dash: none in the delegation. ${pick}`
          : `Bills per member of each state’s delegation, so large and small states compare. ${pick}`,
      },
      /** The label over the two measures, the measures, and what each legend counts. */
      measureLabel: 'Measure',
      measures: [
        ['total', 'Total'],
        ['per', 'Per member'],
      ] as ['total' | 'per', string][],
      units: { total: 'bills', per: 'bills per member' },
    },
    bothParties: { title: 'By party', blurb: 'Bills sponsored in the ten largest policy areas. Pick a side to open that party’s fingerprint.' },
    share: {
      title: 'Share of each area',
      blurb: party ? `Of all bills in a policy area this Congress, the share ${PARTY_NAME[party]} sponsored. Areas with at least 20 bills.` : '',
    },
    compare: { title: `Compared with ${against}`, who, against, againstLabel: capital(against) },
    members: {
      title: party ? who : 'Delegation',
      blurb: 'Bills and resolutions each sponsored this Congress.',
      empty: filling ? 'No members listed yet.' : 'No one in this scope.',
    },
  };
}

/** The second line under a delegation member's name; `line` is delegationRows'. */
export const memberBillsLine = (n: number, line: string) => `${plural(n, 'bill')}, ${line}`;

/** The link to a party's fingerprint. */
export const partyLinkLabel = (party: PartyKey) => `${PARTY_NAME[party]}’ fingerprint`;

/** What the two-sided bars leave out, with a link to it when there is any. */
export const independentsNote = (n: number) =>
  n ? `Independents sponsored ${n.toLocaleString()} bill${n === 1 ? '' : 's'}, not shown here.` : 'No Independent sponsored a bill in this scope.';
