// Plain sentences for a bill's actions and status, built only from the official text and the
// bill's type and Congress by fixed rules (the writing rules are at the top of
// sentences.examples.ts). Anything that isn't certain is the official text, word for word.
// en-US whatever the reader's locale. Shared by the web and native apps.

import { sentenceDate } from './voteSentences';
import {
  agreedBetweenChambers, cleanText, isAgreedTo, originChamber, otherChamber, readWording, showsAmendment, undoes, vitiatedPassage, withChanges,
  type Chamber, type Outcome, type Wording,
} from './wordings';

export type { Chamber, Outcome } from './wordings';

export type SentenceAction = { text?: string; actionDate?: string };

export type SentenceBill = {
  type: string;
  congress: number;
  /** The Congress sitting now: currentCongress(). */
  currentCongress: number;
};

export type SentenceOptions = {
  /** Put the action's date in the sentence (the bill header). */
  dated?: boolean;
  /** Today, to tell whether the date needs its year. Required with `dated`. */
  now?: Date;
  /** The history shows the second chamber changed the measure (billStatus). */
  amended?: boolean;
};

export type ActionSentence = {
  text: string;
  /** false: `text` is the official text. */
  plain: boolean;
  /** true when the action moves the bill's status; false for a step along the way. */
  changes: boolean;
  outcome: Outcome;
  /** The chamber that acted, when the text says. */
  chamber?: Chamber;
};

function words({ outcome, chamber, committee, voted }: Wording, { type, congress, currentCongress }: SentenceBill): string {
  switch (outcome) {
    case 'introduced': return 'It was introduced.';
    case 'referred': return `The ${chamber} sent it to the ${committee}.`;
    case 'referredSeveral': return `The ${chamber} sent it to more than one committee.`;
    case 'subcommittee': return 'It was sent to a subcommittee.';
    case 'hearing': return 'A committee held a hearing on it.';
    case 'markup': return 'A committee met to work on it.';
    case 'reported': return voted ? 'A committee voted to send it to the full chamber.' : 'A committee sent it to the full chamber.';
    case 'calendar': return `The ${chamber} put it on its calendar.`;
    case 'passed':
    case 'agreed': {
      const said = `The ${chamber} ${outcome === 'agreed' ? 'agreed to' : 'passed'} it.`;
      const kind = type.toLowerCase();
      // Only from the chamber where it started, while its Congress still sits.
      const goes = chamber === originChamber(kind) && !/^[hs]res$/.test(kind) && congress === currentCongress;
      return goes ? `${said} It now goes to the ${otherChamber(chamber)}.` : said;
    }
    case 'passedWithChanges': return `The ${chamber} passed it with changes.`;
    case 'agreedWithChanges': return `The ${chamber} agreed to it with changes.`;
    case 'failed': return isAgreedTo(type) ? `The ${chamber} did not agree to it.` : `It did not pass the ${chamber}.`;
    case 'proceedRejected': return 'The Senate voted not to take it up.';
    case 'dischargeRejected': return 'The Senate voted not to take it out of committee.';
    case 'cloture': return 'The Senate voted not to end debate on it.';
    case 'clotureProceed': return 'The Senate voted not to end debate on taking it up.';
    case 'tabled': return `The ${chamber} set it aside.`;
    case 'received': return `The ${chamber} has received it.`;
    case 'presented': return 'Congress sent it to the President.';
    case 'vetoed': return 'The President vetoed it.';
    case 'pocketVetoed': return 'The President did not sign it, so it did not become law.';
    case 'overrideFailed': return `The ${chamber} did not override the President's veto.`;
    case 'signed': return 'The President signed it.';
    case 'law': return 'It became law.';
  }
}

/** The sentence with its date at the end of the first one: "... on December 11. It now goes ...". */
export function withDate(sentence: string, date: string | undefined, now: Date): string {
  if (!date) return sentence;
  const at = sentence.indexOf('.');
  return `${sentence.slice(0, at)} on ${sentenceDate(date.slice(0, 10), now)}${sentence.slice(at)}`;
}

/** One action's own words; null when it has no text. */
export function actionSentence(action: SentenceAction, bill: SentenceBill, { dated, now, amended }: SentenceOptions = {}): ActionSentence | null {
  const official = action.text?.trim();
  if (!official) return null;
  const read = readWording(official, bill.type);
  if (!read) return { text: official, plain: false, changes: false, outcome: 'official' };
  const wording = amended ? withChanges(read, bill.type) : read;
  const { outcome, chamber } = wording;
  let text = words(wording, bill);
  // "has received it" is a state, not an event, and a date after "did not become law" would say
  // when it didn't: neither takes one.
  if (dated && now && outcome !== 'received' && outcome !== 'pocketVetoed') text = withDate(text, action.actionDate, now);
  return { text, plain: true, changes: true, outcome, chamber };
}

/** What a page shows for a bill's status: our sentence, or the official text. */
export type BillStatus = { text: string; plain: boolean };

export type StatusBill = SentenceBill & {
  /** Set once the bill is law; wins over the actions. */
  laws?: readonly unknown[];
  introducedDate?: string;
};

type Read = ActionSentence & { date?: string };

// Actions about the measure as a whole that end its route: they need no word on passage.
const STANDS_ALONE: Outcome[] = ['presented', 'vetoed', 'pocketVetoed', 'overrideFailed', 'law'];
const PASSAGE: Outcome[] = ['passed', 'passedWithChanges', 'agreed', 'agreedWithChanges'];
// Words that may mean the status has moved on, in a wording we don't know.
const MOVED = /\b(?:passed|passage|failed|resolution agreed to|agreeing to article|veto(?:ed)?|signed by (?:the )?president)\b/i;
// ... unless they are about something else: another measure, a motion or an amendment.
const STEP = /^(?:Rule H\. Res\.|(?:On )?[Mm]otion (?:to(?! suspend)|by)|On ordering|On agreeing to the amendment|Point of order)|\bAmdt\b|\bamendment SA\b/;

const plain = (text: string): BillStatus => ({ text, plain: true });

// The first chamber's passage, as the opening of what the second did with it.
const opening = (bill: SentenceBill) => {
  const chamber = originChamber(bill.type);
  return `The ${chamber} ${isAgreedTo(bill.type) ? 'agreed to' : 'passed'} it.`;
};

// Whether an action is the second chamber acting on a bill that has left the first.
const inSecond = (a: ActionSentence, bill: SentenceBill) =>
  a.chamber !== undefined && a.chamber !== originChamber(bill.type) && !STANDS_ALONE.includes(a.outcome) && !/^[hs]res$/i.test(bill.type);

const introduced = (bill: StatusBill, options: SentenceOptions): BillStatus | null => {
  if (!bill.introducedDate) return null;
  const { dated, now } = options;
  return plain(dated && now ? withDate('It was introduced.', bill.introducedDate, now) : 'It was introduced.');
};

// What makes a measure law: the law itself, or the signature that comes before its number.
const isLaw = (outcome: string | undefined) => outcome === 'law' || outcome === 'signed';

/**
 * A bill's law numbers, unless its history shows none of it: a number with no "Became Public Law"
 * action, or signature, belongs to another bill (H.R. 766 of the 119th carries S. 766's). With no history, as in
 * a list row, the numbers stand.
 */
export function lawsBorneOut<L>(laws: readonly L[] | undefined, actions: readonly SentenceAction[], type: string): readonly L[] | undefined {
  return actions.length && !actions.some((a) => isLaw(readWording(a.text ?? '', type)?.outcome)) ? undefined : laws;
}

// Nothing a new law goes through reads as these.
const BEFORE_ENACTMENT: Outcome[] = ['introduced', 'referred', 'referredSeveral'];

/**
 * The law numbers a row, with no history, can trust: none when its latest action can't follow
 * enactment (H.R. 766 of the 119th carries S. 766's number, and was only sent to a committee).
 */
export function rowLaws<L>(laws: readonly L[] | undefined, latestAction: SentenceAction | null | undefined, type: string): readonly L[] | undefined {
  const outcome = readWording(latestAction?.text ?? '', type)?.outcome;
  return outcome && BEFORE_ENACTMENT.includes(outcome) ? undefined : laws;
}

/** For list rows: from the latest action alone. It may say less than billStatus, never otherwise. */
export function rowStatus(bill: StatusBill, latestAction: SentenceAction | null | undefined): BillStatus | null {
  if (rowLaws(bill.laws, latestAction, bill.type)?.length) return plain('It became law.');
  if (!latestAction?.text?.trim()) return introduced(bill, {});
  const a = actionSentence(latestAction, bill)!;
  if (!a.plain) return { text: a.text, plain: false };
  return plain(inSecond(a, bill) ? `${opening(bill)} ${a.text}` : a.text);
}

/** For the bill page: from every action, newest first as the API lists them. Dated. */
export function billStatus(bill: StatusBill, actions: readonly SentenceAction[], now: Date): BillStatus | null {
  const options = { dated: true, now, amended: actions.some((a) => showsAmendment(a.text ?? '', bill.type)) };
  // Newest first, so a chamber's vitiation is met before the passage it takes back.
  const vitiated = new Set<Chamber>();
  const read: Read[] = actions.flatMap((action) => {
    const by = vitiatedPassage(action.text ?? '');
    if (by) vitiated.add(by);
    const a = actionSentence(action, bill, options);
    if (!a || (PASSAGE.includes(a.outcome) && vitiated.has(a.chamber!))) return [];
    return [{ ...a, date: action.actionDate }];
  });

  const law = read.find((a) => a.outcome === 'law');
  const signed = read.find((a) => a.outcome === 'signed');
  if (law || lawsBorneOut(bill.laws, actions, bill.type)?.length) {
    // A vetoed bill that is law anyway became law over the veto.
    const text = actions.some((a) => /vetoed by|over veto|veto message/i.test(a.text ?? ''))
      ? "It became law over the President's veto."
      : 'It became law.';
    return plain(withDate(text, law?.date, now));
  }
  // Signed, with no law number yet: what follows can't undo it.
  if (signed) return plain(signed.text);

  const newest = read.findIndex((a) => a.changes);
  const unknown = read.slice(0, newest < 0 ? 0 : newest).find((a) => {
    const t = cleanText(a.text);
    return agreedBetweenChambers(a.text) || undoes(a.text) || (MOVED.test(t) && !STEP.test(t));
  });
  if (unknown) return { text: unknown.text, plain: false };
  if (newest < 0) return read.length ? { text: read[0].text, plain: false } : introduced(bill, options);

  const status = read[newest];
  if (STANDS_ALONE.includes(status.outcome)) return plain(status.text);
  const origin = originChamber(bill.type);
  const passage = read.findIndex((a) => PASSAGE.includes(a.outcome) && a.chamber === origin);
  if (passage < 0) return plain(inSecond(status, bill) ? `${opening(bill)} ${status.text}` : status.text);
  // What happened since the first chamber passed it, in the other one. A step whose text names no
  // chamber is taken to be there too.
  const since = read.slice(0, passage).find((a) => a.changes && a.chamber !== origin);
  if (!since) {
    // A later failure in the first chamber outranks its earlier passage.
    return plain(status.outcome === 'failed' ? status.text : read[passage].text);
  }
  return plain(`${withDate(opening(bill), read[passage].date, now)} ${since.text}`);
}
