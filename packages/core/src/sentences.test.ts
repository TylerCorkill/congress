import { describe, expect, it } from '@jest/globals';
import { ACTION_EXAMPLES, OFFICIAL } from './sentences.examples';
import { actionSentence, withDate } from './sentences';

const NOW = new Date('2026-12-31T12:00:00Z');

describe('actionSentence against the saved examples', () => {
  it.each(ACTION_EXAMPLES.map((e) => [`${e.congress}/${e.type}/${e.number} ${e.text}`, e] as const))('%s', (_, e) => {
    const action = { text: e.text, actionDate: e.date };
    const short = actionSentence(action, e);
    const long = actionSentence(action, e, { dated: true, now: new Date(`${e.today}T12:00:00Z`) });
    if (e.kind === 'empty') {
      expect([short, long]).toEqual([null, null]);
      return;
    }
    const official = e.sentence === OFFICIAL;
    expect(short).toMatchObject({
      text: official ? e.text.trim() : e.sentence,
      plain: !official,
      changes: !official,
      outcome: e.kind,
    });
    expect(long?.text).toBe(official ? e.text.trim() : e.dated);
  });
});

const read = (text: string, type = 'hr', congress = 119) => actionSentence({ text }, { type, congress, currentCongress: 119 });
const HOW = 'by Yea-Nay Vote. 51 - 48. Record Vote Number: 12.';

// Each pattern: a wording it matches, and one close to it that it must leave alone.
const PATTERNS: [string, string, string, string?][] = [
  ['introduced', 'Introduced in House', 'Introduced in House, referred elsewhere'],
  ['referred', 'Referred to the House Committee on Rules.', 'Referred to the House Committee on Rules, with instructions to report back.'],
  ['referred', 'Read twice and referred to the Special Committee on Aging.', 'Motion to refer to the Committee on Finance rejected.', 's'],
  ['referredSeveral', 'Referred to the Committee on Rules, and in addition to the Committee on the Budget, for a period.', 'Rules, and in addition to the Committee on the Budget'],
  ['referredSeveral', 'Read twice and referred jointly to the Committees on Appropriations; the Budget.', 'Amendment referred jointly to the Committees on Appropriations.', 's'],
  ['subcommittee', 'Referred to the Subcommittee on Health.', 'Forwarded by Subcommittee to Full Committee.'],
  ['hearing', 'Committee Hearings Held', 'Hearings held on the subject prior to introduction.'],
  ['hearing', 'Committee on the Budget. Hearings held.', 'Committee on the Budget. Hearings cancelled.'],
  ['markup', 'Committee Consideration and Mark-up Session Held', 'Committee Consideration and Mark-up Session Postponed'],
  ['reported', 'Ordered to be Reported by Voice Vote.', 'Ordered to be Reported Unfavorably by the Yeas and Nays: 23 - 23.'],
  ['reported', 'Committee on Finance. Ordered to be reported with amendments favorably.', 'Committee on Rules and Administration. Failed to report favorably.', 's'],
  ['reported', 'Reported by the Committee on Judiciary. H. Rept. 119-1.', 'Conference report reported by the Committee on Judiciary.'],
  ['reported', 'The House Committee on the Budget reported an original measure, H. Rept. 119-4, by Mr. Arrington.', 'The House Committee on the Budget reported an amendment.'],
  ['reported', 'Committee on Finance. Reported by Senator Crapo without amendment.', 'Committee on Finance. Reported by Senator Crapo, then recommitted.', 's'],
  ['calendar', 'Placed on the Union Calendar, Calendar No. 1.', 'Returned to the Calendar. Calendar No. 144.'],
  ['passed', 'On passage Passed by voice vote.', 'On passage of the rule Passed by voice vote.'],
  ['passed', 'Passed Senate without amendment by Unanimous Consent.', 'Passed Senate over veto by Unanimous Consent.', 's'],
  ['passed', 'Introduced in the Senate, read twice, considered, read the third time, and passed without amendment by Voice Vote.', 'Introduced in the Senate, read twice, considered, and held.', 's'],
  ['passed', 'On motion to suspend the rules and pass the bill Agreed to by voice vote.', 'On motion to suspend the rules and agree to the Senate amendment Agreed to by voice vote.'],
  ['agreed', 'On agreeing to the resolution Agreed to without objection.', 'On agreeing to the amendment Agreed to without objection.', 'hres'],
  ['agreed', 'Submitted in the Senate, considered, and agreed to without amendment by Unanimous Consent.', 'Submitted in the Senate, considered, and laid over under the rule.', 'sres'],
  ['failed', 'On passage Failed by voice vote.', 'On agreeing to the amendment Failed by voice vote.'],
  ['failed', `Failed of passage in Senate ${HOW}`, `Amendment SA 1 failed of passage in Senate ${HOW}`],
  ['proceedRejected', `Motion to proceed to consideration of measure rejected in Senate ${HOW}`, `Motion to proceed to the House message to accompany S. 1 rejected in Senate ${HOW}`],
  ['dischargeRejected', `Motion to discharge Senate Committee on Finance rejected ${HOW}`, `Motion to table the motion to discharge S. Res. 1 agreed to in Senate ${HOW}`],
  ['clotureProceed', `Cloture on the motion to proceed to the measure not invoked in Senate ${HOW}`, `Cloture on the motion to proceed to the House message not invoked in Senate ${HOW}`],
  ['cloture', `Cloture on the measure not invoked in Senate ${HOW}`, `Cloture on the motion to concur in the House amendment to S. 1 not invoked in Senate ${HOW}`],
  ['tabled', 'On motion to table the measure Agreed to by voice vote.', 'On motion to table the motion to reconsider Agreed to by voice vote.'],
  ['tabled', 'Laid on the table.', 'Motion to reconsider laid on the table Agreed to without objection.'],
  ['received', 'Received in the Senate.', 'Message on House action received in Senate and at desk.'],
  ['received', 'Held at the desk.', 'Conference papers held at the desk in Senate.', 's'],
  ['presented', 'Presented to President.', 'Cleared for White House.'],
  ['vetoed', 'Vetoed by President.', 'Veto message received in Senate.'],
  ['pocketVetoed', 'Pocket vetoed by President.', 'Pocket veto discussed.'],
  ['overrideFailed', `Failed of passage in Senate over veto ${HOW}`, `Passed Senate over veto ${HOW}`],
  ['law', 'Became Public Law No: 119-1.', 'Signed by President.'],
];

describe('each pattern and its near miss', () => {
  it.each(PATTERNS.map(([outcome, match, miss, type = 'hr']) => [outcome, match, miss, type] as const))('%s: %s', (outcome, match, miss, type) => {
    expect(read(match, type)).toMatchObject({ outcome, plain: true, changes: true });
    expect(read(miss, type)).toEqual({ text: miss, plain: false, changes: false, outcome: 'official' });
  });
});

describe('official text', () => {
  it.each([
    'Rule H. Res. 5 passed House.',
    'Rule H. Res. 5 failed passage of House.',
    'Failed to report favorably.',
    'On motion to reconsider the vote Failed by the Yeas and Nays: 1 - 2 (Roll no. 3).',
    `Motion to proceed to consideration of the House message to accompany S. 1318 rejected in Senate ${HOW}`,
    `Cloture on the motion to concur in the House amendment to H.R. 1 not invoked in Senate ${HOW}`,
    `Cloture on the conference report to accompany H.R. 1 not invoked in Senate ${HOW}`,
    'Discharged from House Calendar.',
    'Returned to the Calendar. Calendar No. 144.',
    'Conference papers: message on House action held at the desk in Senate.',
    `Amendment SA 2 agreed to in Senate ${HOW}`,
  ])('%s', (text) => {
    expect(read(text)).toMatchObject({ text, plain: false });
  });

  it('never reads a motion to table, reconsider, proceed, discharge or recommit as passage', () => {
    const motions = ['table', 'reconsider', 'proceed', 'discharge', 'recommit'];
    const texts = motions.flatMap((m) => [
      `Motion to ${m} agreed to in Senate ${HOW}`,
      `Motion to ${m} the measure agreed to in Senate ${HOW}`,
      `On motion to ${m} Agreed to by voice vote.`,
      `Motion to ${m} laid on the table Agreed to without objection.`,
    ]);
    for (const text of [...texts, `Motion to table the motion to discharge S. Res. 504 agreed to in Senate ${HOW}`]) {
      expect(['official', 'tabled']).toContain(read(text)?.outcome);
    }
  });

  it('will not send a House bill to a committee only the Senate has', () => {
    expect(read('Referred to the Committee on Environment and Public Works.')?.plain).toBe(false);
    expect(read('Referred to the Committee on Environment and Public Works.', 's')?.plain).toBe(true);
  });

  it('takes "received" only from the second chamber', () => {
    expect(read('Received in the House.', 'hr')?.plain).toBe(false);
    expect(read('Received in the House.', 'sres')?.plain).toBe(false);
    expect(read('Held at the desk.', 'sres')?.plain).toBe(false);
    expect(read('Held at the desk.', 'hr')?.text).toBe('The Senate has received it.');
  });
});

describe('the words', () => {
  it('returns nothing for an action with no text', () => {
    expect(actionSentence({}, { type: 'hr', congress: 119, currentCongress: 119 })).toBeNull();
    expect(read('  ')).toBeNull();
  });

  it('says where it goes next only from the first chamber of the current Congress', () => {
    const text = 'On passage Passed by voice vote.';
    expect(read(text)?.text).toBe('The House passed it. It now goes to the Senate.');
    expect(read(text, 'HR')?.text).toBe('The House passed it. It now goes to the Senate.');
    expect(read(text, 's')?.text).toBe('The House passed it.');
    expect(read(text, 'hr', 118)?.text).toBe('The House passed it.');
  });

  it('leaves the date out when there is none', () => {
    const bill = { type: 'hr', congress: 119, currentCongress: 119 };
    const now = new Date('2026-12-31T12:00:00Z');
    expect(actionSentence({ text: 'Presented to President.' }, bill, { dated: true, now })?.text).toBe('Congress sent it to the President.');
    expect(withDate('It became law.', '2025-07-04T00:00:00Z', now)).toBe('It became law on July\u00a04, 2025.');
    expect(withDate('It became law.', '2026-07-04', NOW)).toBe('It became law on July\u00a04.');
  });
});
