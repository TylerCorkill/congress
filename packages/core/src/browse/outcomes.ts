// The short status a list row gives an amendment or a nomination, read from its latest
// action by fixed rules. Text that fits no rule is shown as written: a motion that failed,
// a cloture vote or a reconsideration is never read as the outcome.

/** Where a nomination stands; the nominations chart counts the same stages. */
export type NominationStage = 'confirmed' | 'withdrawn' | 'returned' | 'rejected' | 'calendar' | 'hearing' | 'reported' | 'committee' | 'other';

const PHRASE: Record<Exclude<NominationStage, 'other'>, string> = {
  confirmed: 'Confirmed',
  withdrawn: 'Withdrawn',
  returned: 'Returned',
  rejected: 'Rejected',
  calendar: 'On the calendar',
  hearing: 'Hearing held',
  reported: 'Reported',
  committee: 'In committee',
};

const MOTION = /^(?:upon reconsideration, )?(?:on )?(?:the )?(?:motion|cloture)\b|motion to reconsider|not (?:to be )?reported/i;

// The first rule that matches wins.
const RULES: [Exclude<NominationStage, 'other'> | 'other', RegExp][] = [
  ['confirmed', /^confirmed\b/i],
  ['other', MOTION],
  ['withdrawn', /withdr[ae]w/i],
  ['returned', /returned to the president/i],
  ['rejected', /^(?:nomination )?rejected\b|^not confirmed\b/i],
  ['calendar', /placed on .*calendar|unanimous consent agreement, vote/i],
  ['committee', /when reported/i],
  ['hearing', /hearings? held/i],
  ['reported', /reported|discharged/i],
  ['committee', /received|referred|committee/i],
];

/** A nomination with no action yet is still in committee. */
export function nominationStage(text?: string | null): NominationStage {
  const t = (text || '').trim();
  return t ? (RULES.find(([, re]) => re.test(t))?.[0] ?? 'other') : 'committee';
}

// A committee that is discharged has not reported: the chart counts the two together, and a
// row shows the official text.
export function nominationPhrase(text?: string | null): string | undefined {
  const stage = nominationStage(text);
  return text ? (stage === 'other' || (stage === 'reported' && /discharged/i.test(text)) ? text : PHRASE[stage]) : undefined;
}

// A motion to table the amendment (not to table some other motion about it), and how it went.
const TABLE = /^(?:on )?(?:the )?motion to table (?!(?:the )?(?:motion|appeal))[^.;]*?\b(not agreed to|agreed to|rejected|failed)\b/i;
// The Senate's "Amendment SA 2360, as modified, not agreed to in Senate by ...".
const SENATE = /^(?:proposed )?amendment (?:S[AP] )?\d*(?:, as (?:further )?(?:modified|amended),)? ?(not agreed to|agreed to|failed of passage|ruled out of order|withdrawn)\b/i;
// The House's "On agreeing to the Smith amendment (A001) Failed by recorded vote: ...".
const HOUSE = /^On agreeing to the .*?amendments?\b.*?\b(Agreed to|Failed) (?:by|without)\b/;
const WITHDRAWN = /^(?:proposed )?amendment [^.;]*\bwithdrawn\b|^by unanimous consent, the [^.;]*amendment[^.;]*\bwithdrawn\b/i;

/** "Agreed to, 51 to 50", "Ruled out of order", ...; anything else is the official text. */
export function amendmentPhrase(text?: string | null): string | undefined {
  const t = (text || '').trim();
  if (!t) return undefined;
  const table = TABLE.exec(t);
  if (table) return table[1].toLowerCase() === 'agreed to' ? 'Tabled' : t;
  if (/^(?:on )?(?:the )?(?:motion|cloture)\b/i.test(t)) return t;
  if (WITHDRAWN.test(t)) return 'Withdrawn';
  const word = (SENATE.exec(t) || HOUSE.exec(t))?.[1].toLowerCase();
  if (word === 'ruled out of order') return 'Ruled out of order';
  if (!word) return t;
  const tally = /\b(\d+) - (\d+)\b/.exec(t);
  return (word === 'agreed to' ? 'Agreed to' : 'Not agreed to') + (tally ? `, ${tally[1]} to ${tally[2]}` : '');
}
