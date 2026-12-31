// What congress.gov's action texts say. The status sentences (sentences.ts) and the stages
// (status.ts) both read actions here, so the two can't drift apart.
//
// A wording matches as a whole, never by a few words somewhere in the text: "Motion to table the
// motion to discharge ... agreed to" is not passage. Anything unknown matches nothing and is shown
// as the official text.

import type { Stage } from './status';

export type Chamber = 'House' | 'Senate';

export type Outcome =
  | 'introduced' | 'referred' | 'referredSeveral' | 'subcommittee' | 'hearing' | 'markup' | 'reported'
  | 'calendar' | 'passed' | 'passedWithChanges' | 'agreed' | 'agreedWithChanges' | 'failed'
  | 'proceedRejected' | 'dischargeRejected' | 'cloture' | 'clotureProceed' | 'tabled' | 'received'
  | 'presented' | 'vetoed' | 'pocketVetoed' | 'overrideFailed' | 'signed' | 'law' | 'official';

export type Wording = {
  outcome: Exclude<Outcome, 'official'>;
  /** How a committee report reads: voted on, or sent. */
  voted?: boolean;
  /** The chamber that acted; missing when the text doesn't say. */
  chamber?: Chamber;
  committee?: string;
};

export const originChamber = (type: string): Chamber => (type.toLowerCase().startsWith('h') ? 'House' : 'Senate');
export const otherChamber = (c: Chamber): Chamber => (c === 'House' ? 'Senate' : 'House');
/** Simple and concurrent resolutions are "agreed to"; bills and joint resolutions "pass". */
export const isAgreedTo = (type: string) => /^(h|s)(con)?res$/i.test(type);

// A note in brackets at the end: "(Roll no. 5).", "(consideration: CR S1; text: (2) CR S2)". It stands
// apart from the words before it, unlike the "(f)" of "802(f)".
const NOTE = /(?:\s+|(?<=\.))\((?:[^()]|\([^()]*\))*\)\.?$/;
// The Library of Congress repeats a chamber's action behind a summary of it.
const PREFIX =
  /^(?:Passed\/agreed to in (?:House|Senate)|Passed (?:House|Senate)|Failed of passage(?:\/not agreed to)? in (?:House|Senate)(?: over veto)?):? (?=(?:On|Passed|Failed|Submitted|Received|Resolution) )/;

/** The text without its source prefix, the notes at its end and its last period. */
export function cleanText(text: string): string {
  let t = text.trim();
  while (NOTE.test(t)) t = t.replace(NOTE, '');
  return t.replace(PREFIX, '').replace(/\.$/, '');
}

// How a vote was taken, with its numbers.
const HOW =
  '(?:by (?:voice vote|Voice Vote|Unanimous Consent)|without objection|by (?:the )?(?:Yeas and Nays|Yea-Nay(?: Vote)?|recorded vote)' +
  '(?:(?: \\(2/3 required\\))?[:.] (?:\\(2/3 required\\): )?\\d+ ?- ?\\d+(?:, \\d+ Present)?)?(?:\\. Record Vote Number: \\d+)?)';
const AMENDMENT =
  '(without amendment|with an amendment|with amendments)(?: and (?:with a preamble|an amendment to the Title|an amended preamble))*';

// A committee's name: capitalised words, with "and", "the" and commas between them.
const WORD = "[A-Z][A-Za-z'’-]*";
const NAME = `(?:(?:Permanent )?Select |Special |Joint )?Committee on (?:the )?${WORD}(?:,? (?:and )?(?:the )?${WORD})*(?: \\(${WORD}(?: ${WORD})*\\))?`;

// Committees only the Senate has, for a referral of a House bill that doesn't say which chamber.
const SENATE_ONLY =
  /Committee on (?:Environment and Public Works|Commerce, Science, and Transportation|Health, Education, Labor, and Pensions|Finance|Banking, Housing, and Urban Affairs|Foreign Relations|Energy and Natural Resources|Agriculture, Nutrition, and Forestry)$/;

type Read = (m: RegExpExecArray, type: string) => Wording | null;
const rule = (pattern: string, read: Read) => ({ re: new RegExp(`^${pattern}$`), read });

const passed = (type: string, chamber: Chamber, amended: boolean): Wording => {
  const changed = amended && chamber !== originChamber(type);
  const outcome = isAgreedTo(type) ? (changed ? 'agreedWithChanges' : 'agreed') : changed ? 'passedWithChanges' : 'passed';
  return { outcome, chamber };
};

const referred = (type: string, text: string, committee: string | undefined, several: boolean): Wording | null => {
  const said: Chamber | undefined = /House Committee|by the Speaker/.test(text)
    ? 'House'
    : /^(?:Received in the Senate|Read twice)|^Referred (?:jointly )?to the Senate/.test(text)
      ? 'Senate'
      : undefined;
  const chamber = said ?? originChamber(type);
  // The rule would say "The House sent it" to a committee the House doesn't have.
  if (!said && chamber === 'House' && committee && SENATE_ONLY.test(committee)) return null;
  return several ? { outcome: 'referredSeveral', chamber } : { outcome: 'referred', chamber, committee };
};

const RULES = [
  rule('(?:Introduced|Submitted) in (House|Senate)', (m) => ({ outcome: 'introduced', chamber: m[1] as Chamber })),

  // Committees
  rule(
    `(?:Received in the Senate(?: and)? )?(?:(?:Read|read) twice and )?[Rr]eferred (?:sequentially )?to the (?:House |Senate )?(${NAME})` +
      '(?:,? for a period .+|,? pursuant to .+)?',
    (m, type) => referred(type, m[0], m[1], false),
  ),
  rule(
    `(?:Received in the Senate and )?(?:Read twice and )?[Rr]eferred jointly to the Committees? on .+`,
    (m, type) => referred(type, m[0], undefined, true),
  ),
  rule(
    `(?:Received in the Senate and )?(?:Read twice and )?[Rr]eferred to the (?:House |Senate )?(?:${NAME}), and in addition to (?:the )?(?:Permanent Select )?Committees? on .+`,
    (m, type) => referred(type, m[0], undefined, true),
  ),
  rule('Referred to the Subcommittee on [^.]+', () => ({ outcome: 'subcommittee' })),
  rule('(?:Committee|Subcommittee) Hearings Held', () => ({ outcome: 'hearing' })),
  // "Committee on X. ..." is how Senate committee actions are written.
  rule(
    `${NAME}(?: Subcommittee on [^.]+)?\\. Hearings held(?:\\. (?:With printed Hearing|Hearings printed): .+)?`,
    () => ({ outcome: 'hearing', chamber: 'Senate' }),
  ),
  rule('(?:Committee|Subcommittee) Consideration and Mark-up Session Held', () => ({ outcome: 'markup' })),
  rule(
    'Ordered to be Reported(?: Adversely)?(?: \\(Amended\\))?(?: in the Nature of a Substitute)?(?: \\(Amended\\))?' +
      '(?: by (?:Voice Vote|Unanimous Consent|the Yeas and Nays: \\d+ - \\d+(?:, \\d+ Present)?))?',
    () => ({ outcome: 'reported', voted: true }),
  ),
  rule(
    `${NAME}\\. Ordered to be reported (?:without amendment|with amendments|with an amendment(?: in the nature of a substitute)?)` +
      '(?: and (?:an amendment to the title|with a preamble))* favorably',
    () => ({ outcome: 'reported', voted: true, chamber: 'Senate' }),
  ),
  rule(
    `Reported(?: adversely)?(?: \\(Amended\\))? by the ${NAME}\\. H\\. Rept\\. \\d+-\\d+(?:, Part [IVX]+)?`,
    () => ({ outcome: 'reported', chamber: 'House' }),
  ),
  rule(`The House ${NAME} reported an original measure, H\\. Rept\\. \\d+-\\d+, by .+`, () => ({ outcome: 'reported', chamber: 'House' })),
  rule(
    `${NAME}\\. (?:Reported by Senator .+? (?:without amendment|with amendments|with an amendment(?: in the nature of a substitute)?)` +
      '(?: and (?:an amendment to the title|with a preamble))*|Original measure reported to Senate by Senator .+?)' +
      '(?:\\. (?:With written report No\\. \\d+-\\d+|Without written report))?',
    () => ({ outcome: 'reported', chamber: 'Senate' }),
  ),

  // Calendars
  rule(
    '(?:(?:Read the (?:first|second) time|Read twice|Received in the Senate|Introduced in the Senate)\\. )*' +
      '(?:Ordered placed|[Pp]laced) on (?:the )?(Union|House|Private|Senate Legislative) Calendar' +
      '(?: under (?:General Orders|Read the First Time))?(?:[.,] Calendar No\\. \\d+)?' +
      '(?: pursuant to 5 U\\.S\\.C\\. 802\\(f\\))?',
    (m) => ({ outcome: 'calendar', chamber: m[1] === 'Senate Legislative' ? 'Senate' : 'House' }),
  ),

  // Passage
  rule(`On passage Passed ${HOW}`, (_, type) => passed(type, 'House', false)),
  rule(
    `On motion to suspend the rules and (?:pass|agree to)(?: the (?:bill|resolution|joint resolution|concurrent resolution))?(, as amended)? Agreed to ${HOW}`,
    (m, type) => passed(type, 'House', Boolean(m[1])),
  ),
  rule(
    `On agreeing to the (?:concurrent )?resolution(, as amended)? Agreed to ${HOW}`,
    (m, type) => passed(type, 'House', Boolean(m[1])),
  ),
  rule(
    // An agreement to vote ("under the order of ...") may set how many votes it takes.
    '(?:Passed Senate|Resolution agreed to in Senate)(?:, under the order of [\\d/]+)?' +
      `(?:, having achieved \\d+ votes in the affirmative)?,? ${AMENDMENT} ${HOW}`,
    (m, type) => passed(type, 'Senate', m[1] !== 'without amendment'),
  ),
  rule(
    '(?:Introduced|Received) in the Senate, read twice, considered, read the third time, and passed,?' +
      `(?: under the order of [\\d/]+,)? ${AMENDMENT} ${HOW}`,
    (m, type) => passed(type, 'Senate', m[1] !== 'without amendment'),
  ),
  rule(
    `(?:Submitted|Received) in the Senate, considered, and agreed to ${AMENDMENT} ${HOW}`,
    (m, type) => passed(type, 'Senate', m[1] !== 'without amendment'),
  ),

  // Failed votes
  rule(
    `(?:On passage|On motion to suspend the rules and (?:pass|agree to)(?: the (?:bill|resolution|joint resolution|concurrent resolution))?(?:, as amended)?|On agreeing to the (?:concurrent )?resolution(?:, as amended)?) Failed ${HOW}`,
    () => ({ outcome: 'failed', chamber: 'House' }),
  ),
  rule(
    '(?:Under the order of [\\d/]+, (?:having not|not having) achieved 60 votes in the affirmative, failed|Failed) ' +
      `of passage in Senate ${HOW}`,
    () => ({ outcome: 'failed', chamber: 'Senate' }),
  ),

  // Rejected motions in the Senate
  rule(`Motion to proceed to consideration of measure rejected in Senate ${HOW}`, () => ({ outcome: 'proceedRejected', chamber: 'Senate' })),
  rule(`Motion to discharge Senate ${NAME} rejected ${HOW}`, () => ({ outcome: 'dischargeRejected', chamber: 'Senate' })),
  rule(
    '(?:Upon reconsideration, the )?(?:(?:[Ss]econd|[Tt]hird|[Ff]ourth|[Ff]ifth) )?[Cc]loture (?:motion )?on the ' +
      '(motion to proceed to (?:the (?:measure|bill)|(?:H\\.R\\.|S\\.|[HS]\\.J\\.Res\\.) \\d+)|measure|bill|joint resolution|resolution)' +
      ` not invoked in Senate ${HOW}`,
    (m) => ({ outcome: m[1].startsWith('motion') ? 'clotureProceed' : 'cloture', chamber: 'Senate' }),
  ),

  // The measure itself set aside
  rule(`On motion to table the (?:measure|resolution|bill) Agreed to ${HOW}`, () => ({ outcome: 'tabled', chamber: 'House' })),
  rule('Laid on the table', (_, type) => ({ outcome: 'tabled', chamber: originChamber(type) })),

  // Between the chambers. Only the second chamber "has received it".
  rule('Received in the (House|Senate)(?:, read twice)?', (m, type) =>
    m[1] === originChamber(type) || /^[hs]res$/.test(type) ? null : { outcome: 'received', chamber: m[1] as Chamber },
  ),
  rule('Held at the desk', (_, type) =>
    /^[hs]res$/.test(type) ? null : { outcome: 'received', chamber: otherChamber(originChamber(type)) },
  ),

  // The President
  rule('Presented to (?:the )?President', () => ({ outcome: 'presented' })),
  rule('Signed by (?:the )?President', () => ({ outcome: 'signed' })),
  rule('Vetoed by (?:the )?President', () => ({ outcome: 'vetoed' })),
  rule('Pocket [Vv]etoed by (?:the )?President', () => ({ outcome: 'pocketVetoed' })),
  rule(
    `On passage, the objections of the President to the contrary notwithstanding Failed ${HOW}`,
    () => ({ outcome: 'overrideFailed', chamber: 'House' }),
  ),
  rule(`Failed of passage in (House|Senate) over veto ${HOW}`, (m) => ({ outcome: 'overrideFailed', chamber: m[1] as Chamber })),
  rule('Became (?:Public|Private) Law No: \\d+-\\d+', () => ({ outcome: 'law' })),
];

// The House's note beside its vote on a Senate bill it rewrote. The note goes with the other
// brackets before the wording is read, so it is looked for first.
const REWRITTEN = /\(text of amendment in the nature of a substitute\b/i;

/** A passage by the second chamber, as one that changed the measure. Anything else is returned as is. */
export function withChanges(wording: Wording, type: string): Wording {
  const { outcome, chamber } = wording;
  if (chamber === originChamber(type) || (outcome !== 'passed' && outcome !== 'agreed')) return wording;
  return { ...wording, outcome: outcome === 'passed' ? 'passedWithChanges' : 'agreedWithChanges' };
}

/** What an action's text says, or null when it is no wording we know. */
export function readWording(text: string, type: string): Wording | null {
  const t = cleanText(text);
  const kind = type.toLowerCase();
  for (const { re, read } of RULES) {
    const m = re.exec(t);
    if (!m) continue;
    const wording = read(m, kind);
    return wording && REWRITTEN.test(text) ? withChanges(wording, kind) : wording;
  }
  return null;
}

/**
 * Whether an action shows the second chamber changed the measure: its amendment to it arriving
 * back, or the first chamber agreeing to it. An amendment only offered or rejected says nothing.
 */
export function showsAmendment(text: string, type: string): boolean {
  const origin = originChamber(type);
  const second = otherChamber(origin);
  const measure = '(?:bill|joint resolution|concurrent resolution|resolution)';
  return new RegExp(
    `^(?:Message on ${second} action received in ${origin} and at desk: ${second} amendments? to ${origin} ${measure}\\b` +
      `|(?:Resolving differences -- ${origin} actions: )?${origin} (?:agreed to|concurred in) the ${second} amendments? to (?:the )?[HS]\\.)`,
  ).test(cleanText(text));
}

/** The chamber that took back its passage of the measure, when the action says so. */
export const vitiatedPassage = (text: string) => (/^(House|Senate) vitiated previous passage\b/.exec(cleanText(text))?.[1] ?? null) as Chamber | null;

// The measure dropped, or its papers sent back: what was said of its passage no longer stands as
// the latest word.
const UNDONE = /^(?:(?:House|Senate) vitiated previous passage\b|Indefinitely postponed\b|Papers returned to\b|(?:House|Senate) returned papers to\b)|\bReturned to the (?:House|Senate) (?:pursuant|in compliance)\b/;

export const undoes = (text: string) => UNDONE.test(cleanText(text));

// One chamber agreeing to the other's amendment, or to a conference report. Not a wording with a
// sentence of its own, but it moves a bill past the passage a page would otherwise still show. A
// vote on a single amendment ("Amendment SA 12 agreed to") is not one.
const BETWEEN = [
  '(?:On motion (?:that the House |to )(?:suspend the rules and )?(?:agree|concur|recede)\\b.*Senate amendments?\\b.* Agreed to ' + HOW + ')',
  '(?:Senate|House) (?:agreed to|concurred in) (?:the )?(?:House|Senate) [Aa]mendments?\\b.*',
  'Pursuant to (?:the provisions of )?H\\. ?Res\\. \\d+,? .*\\bagreed to the Senate amendments?\\b.*',
  `On (?:agreeing to|motion to suspend the rules and agree to) the conference report Agreed to ${HOW}`,
  '(?:Senate|House) agreed to (?:the )?conference report\\b.*',
];
const AGREED_BETWEEN = new RegExp(`^(?:Resolving differences -- (?:House|Senate) actions: |Conference report agreed to in (?:House|Senate): )?(?:${BETWEEN.join('|')})$`);

export const agreedBetweenChambers = (text: string) => AGREED_BETWEEN.test(cleanText(text));

// How a stage is read from a single action: an action code, or words anywhere in the text. Looser
// than the wordings above.
export const STAGE_RULES: { stage: Stage; codes: string[]; re: RegExp }[] = [
  { stage: 'Law', codes: ['36000', 'E40000'], re: /became (public|private) law|became law|signed by (the )?president/i },
  { stage: 'Vetoed', codes: ['31000', 'E50000'], re: /vetoed by president|veto message/i },
  { stage: 'To President', codes: ['28000', 'E20000'], re: /presented to president/i },
  { stage: 'Passed Senate', codes: ['17000'], re: /passed senate|passed\/agreed to in senate|resolution agreed to in senate/i },
  { stage: 'Passed House', codes: ['8000'], re: /passed house|passed\/agreed to in house|on passage passed|resolution agreed to in house|motion to reconsider laid on the table agreed to/i },
  { stage: 'Failed', codes: ['9000', '18000'], re: /failed of passage|failed to pass/i },
  { stage: 'Committee', codes: ['5000', '14000', 'H11100', 'H12100'], re: /referred to|committee|reported by|subcommittee/i },
  { stage: 'Introduced', codes: ['1000', '10000'], re: /introduced/i },
];
