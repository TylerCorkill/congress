import { describe, expect, it } from '@jest/globals';
import { ACTION_EXAMPLES, HISTORY_EXAMPLES, OFFICIAL } from './sentences.examples';
import { actionSentence, billStatus, lawsBorneOut, rowLaws, rowStatus, withDate } from './sentences';
import { showsAmendment } from './wordings';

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
  ['signed', 'Signed by President.', 'Signed by Speaker.'],
  ['law', 'Became Public Law No: 119-1.', 'Became law.'],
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

const spaced = (text?: string) => text?.replaceAll('\u00a0', ' ');

describe('rowStatus against the saved examples', () => {
  it.each(ACTION_EXAMPLES.map((e) => [`${e.congress}/${e.type}/${e.number} ${e.text}`, e] as const))('%s', (_, e) => {
    const row = rowStatus(e, { text: e.text, actionDate: e.date });
    if (e.kind === 'empty') expect(row).toBeNull();
    else if (e.sentence === OFFICIAL) expect(row).toEqual({ text: e.text.trim(), plain: false });
    else expect(row).toEqual({ text: e.row ?? e.sentence, plain: true });
  });
});

describe('a bill’s status against the saved histories', () => {
  it.each(HISTORY_EXAMPLES.map((h) => [`${h.congress}/${h.type}/${h.number}`, h] as const))('%s', (_, h) => {
    const header = billStatus(h, h.actions.map((a) => ({ text: a.text, actionDate: a.date })), new Date(`${h.today}T12:00:00Z`));
    expect(header?.text).toBe(h.sentence);
    // A header is official text when it quotes one of the actions.
    expect(header?.plain).toBe(!h.actions.some((a) => a.text === h.sentence));
    const row = rowStatus(h, h.latestAction);
    expect(row?.text).toBe(h.row === OFFICIAL ? h.latestAction?.text : h.row);
    expect(row?.plain).toBe(h.row !== OFFICIAL);
  });
});

describe('billStatus', () => {
  const bill = { type: 'hr', congress: 119, currentCongress: 119, introducedDate: '2026-01-05' };
  const status = (texts: string[], extra: Partial<typeof bill> & { laws?: unknown[] } = {}) => {
    const actions = texts.map((text, i) => ({ text, actionDate: `2026-03-${String(20 - i).padStart(2, '0')}` }));
    return spaced(billStatus({ ...bill, ...extra }, actions, NOW)?.text);
  };
  const reconsider = 'Motion to reconsider laid on the table Agreed to without objection.';
  const passed = 'On passage Passed by voice vote.';
  const failed = 'On passage Failed by voice vote.';

  it('reads a motion to reconsider as whatever the vote before it was', () => {
    expect(status([reconsider, failed])).toBe('It did not pass the House on March 19.');
    expect(status([reconsider, passed])).toBe('The House passed it on March 19. It now goes to the Senate.');
  });

  it('shows the pocket veto', () => {
    expect(status(['Pocket vetoed by President.', 'Presented to President.'])).toBe(
      'The President did not sign it, so it did not become law.',
    );
  });

  it('says who signed a bill until it has its law number', () => {
    expect(status(['Signed by President.', 'Presented to President.'])).toBe('The President signed it on March 20.');
    expect(status(['Became Public Law No: 119-1.', 'Signed by President.'])).toBe('It became law on March 20.');
    // A signature bears out a law number as much as the law's own action.
    expect(status(['Signed by President.'], { laws: [{}] })).toBe('It became law.');
  });

  it('shows official text for passage or a veto in words it does not know', () => {
    for (const text of ['Passed House over veto by some means.', 'Failed to report favorably.']) {
      expect(status([text, 'Presented to President.'])).toBe(text);
    }
    expect(status(['Rule H. Res. 5 passed House.', 'On motion to recommit Failed by voice vote.', passed])).toBe(
      'The House passed it on March 18. It now goes to the Senate.',
    );
  });

  it('keeps the passage when the first chamber acts again, but not over a failure', () => {
    expect(status(['Laid on the table.', passed])).toBe('The House passed it on March 19. It now goes to the Senate.');
    expect(status([failed, passed])).toBe('It did not pass the House on March 20.');
  });

  it('opens with the passage for a step in the other chamber, even one that names none', () => {
    expect(status(['Referred to the Subcommittee on Health.', 'Received in the Senate.', passed])).toBe(
      'The House passed it on March 18. It was sent to a subcommittee on March 20.',
    );
    expect(status(['Received in the Senate.'])).toBe('The House passed it. The Senate has received it.');
  });

  it('says a law from the laws field only without a history, and over a veto when there was one', () => {
    expect(status(['Became Public Law No: 119-1.', 'Vetoed by President.'])).toBe(
      "It became law over the President's veto on March 20.",
    );
    expect(billStatus(bill, [{ text: 'Became Public Law No: 119-1.' }, {}], NOW)?.text).toBe('It became law.');
    // With no history, the law number is all there is.
    expect(billStatus({ ...bill, laws: [{}] }, [], NOW)?.text).toBe('It became law.');
    expect(rowStatus({ ...bill, laws: [{}] }, { text: passed })?.text).toBe('It became law.');
  });

  it('does not take a law number that no action bears out', () => {
    expect(status([passed], { laws: [{}] })).toBe('The House passed it on March 20. It now goes to the Senate.');
  });

  it('falls back to the newest action, then the introduced date, then nothing', () => {
    expect(billStatus(bill, [{ text: 'Star Print ordered.' }, { text: 'Conference held.' }], NOW)).toEqual({
      text: 'Star Print ordered.',
      plain: false,
    });
    expect(status([])).toBe('It was introduced on January 5.');
    expect(status([''])).toBe('It was introduced on January 5.');
    expect(billStatus({ ...bill, introducedDate: undefined }, [], NOW)).toBeNull();
    expect(rowStatus(bill, null)?.text).toBe('It was introduced.');
    expect(rowStatus({ ...bill, introducedDate: undefined }, undefined)).toBeNull();
  });
});

describe('agreement between the chambers', () => {
  const bill = { type: 'hr', congress: 119, currentCongress: 119 };
  const passed = { text: 'Passed Senate with an amendment by Voice Vote.', actionDate: '2026-03-01' };
  const header = (text: string) => billStatus(bill, [{ text, actionDate: '2026-03-10' }, passed], NOW);

  it.each([
    'On motion that the House agree to the Senate amendment Agreed to by the Yeas and Nays: 216 - 214 (Roll no. 100).',
    'On motion that the House suspend the rules and agree to the Senate amendments Agreed to by voice vote.',
    'On motion that the House agree with an amendment to the Senate amendment Agreed to without objection.',
    'On motion that the House suspend the rules and recede from the House amendment to the Senate amendment to H.R. 7147, and concur in the Senate amendment Agreed to by voice vote.',
    'Senate agreed to the House amendment to S. 1511 by Unanimous Consent.',
    'Senate concurred in the House amendment to S. 2938 with an amendment SA (5), and an amendment to the title by Yea-Nay Vote. 65 - 33. Record Vote Number: 242.',
    'House agreed to Senate amendment with amendment pursuant to H. Res. 1299',
    'Pursuant to the provisions of H.Res. 1512, the House agreed to the Senate amendment with an amendment.',
    'On agreeing to the conference report Agreed to by recorded vote: 1 - 0 (Roll no. 1).',
    'On motion to suspend the rules and agree to the conference report Agreed to by voice vote.',
    'Senate agreed to conference report by Yea-Nay Vote. 87 - 13. Record Vote Number: 343.',
    'Conference report agreed to in Senate: Senate agreed to conference report by Voice Vote.',
  ])('the header moves on: %s', (text) => {
    expect(header(text)).toEqual({ text, plain: false });
  });

  it.each([
    'Amendment SA 1398 agreed to in Senate by Voice Vote.',
    'On agreeing to the Panetta amendment (A015) Agreed to by voice vote.',
    'On motion that the House disagree to the Senate amendment, and request a conference Agreed to without objection.',
    'Motion to table the motion to concur in the House amendment to S. 1 was agreed to in Senate by Voice Vote.',
    'Mr. Arrington moved that the House agree to the Senate amendment.',
    'Motion by Senator Lee to concur in the House amendment to S. 1 was not agreed to by Voice Vote.',
    'Conferees agreed to file conference report.',
  ])('the passage stays: %s', (text) => {
    expect(header(text)?.plain).toBe(true);
  });
});

describe('passage under an order', () => {
  it.each([
    'Passed Senate, under the order of 3/24/2022, having achieved 60 votes in the affirmative, without amendment by Yea-Nay Vote. 1 - 0. Record Vote Number: 1.',
    'Passed/agreed to in Senate: Passed Senate, under the order of 9/15/22, with an amendment by Unanimous Consent.',
    'Resolution agreed to in Senate, under the order of 1/2/2025, having achieved 60 votes in the affirmative, without amendment by Voice Vote.',
  ])('%s', (text) => {
    expect(read(text, 's')).toMatchObject({ outcome: 'passed', plain: true });
  });

  it('is not an order on something else', () => {
    expect(read('Passed Senate, under the order of 3/24/2022, the amendment by Voice Vote.', 's')?.plain).toBe(false);
  });
});

describe('what the rest of the history changes', () => {
  const bill = { type: 's', congress: 119, currentCongress: 119 };
  const read = (actions: [string, string][], type = 's') =>
    spaced(billStatus({ ...bill, type }, actions.map(([actionDate, text]) => ({ actionDate, text })), NOW)?.text);
  const senate: [string, string] = ['2026-02-01', 'Passed Senate without amendment by Unanimous Consent.'];
  const house: [string, string] = ['2026-03-01', 'On passage Passed by the Yeas and Nays: 230 - 190 (Roll no. 1).'];
  const plainly = 'The Senate passed it on February 1. The House passed it on March 1.';
  const changed = 'The Senate passed it on February 1. The House passed it with changes on March 1.';

  it.each([
    'Message on House action received in Senate and at desk: House amendment to Senate bill.',
    'Senate concurred in the House amendment to S. 1301 with an amendment (SA 3847) by Yea-Nay Vote. 50 - 48.',
    'Resolving differences -- Senate actions: Senate agreed to the House amendment to S. 610 by Yea-Nay Vote. 59 - 35.',
  ])('counts as showing the second chamber changed it: %s', (later) => {
    expect(showsAmendment(later, 's')).toBe(true);
    expect(showsAmendment(later, 'hr')).toBe(false);
  });

  it('says "with changes" of the second chamber’s passage when a later action shows it', () => {
    expect(read([['2026-03-02', 'Message on House action received in Senate and at desk: House amendment to Senate bill.'], house, senate])).toBe(changed);
  });

  it.each([
    'Motion by Senator Thune to concur in the House amendment to S. 1071 made in Senate.',
    'On agreeing to the amendment (A001) Failed by voice vote.',
    'Senate disagreed to the House amendment to S. 1 by Voice Vote.',
  ])('not from an amendment only offered or refused: %s', (step) => {
    expect(read([['2026-03-02', step], house, senate])).toBe(plainly);
  });

  it('leaves the first chamber’s passage alone', () => {
    expect(read([['2026-02-01', 'On passage Passed by voice vote. (text of amendment in the nature of a substitute: CR H1)']], 'hr')).toBe(
      'The House passed it on February 1. It now goes to the Senate.',
    );
  });

  it('shows a return or a postponement as written, and never "It now goes"', () => {
    for (const text of [
      'Message received in Senate: Returned to the Senate pursuant to the provisions of H.Res. 212.',
      'Papers returned to Senate pursuant to H. Res. 212',
      'Senate returned papers to the House by Voice Vote.',
      'Indefinitely postponed by Senate by Unanimous Consent.',
    ]) {
      expect(read([['2026-03-02', text], senate])).toBe(text);
    }
  });

  it('lets a later step outrank a return', () => {
    expect(read([['2026-03-01', 'Received in the House.'], ['2026-02-03', 'Papers returned to Senate'], senate])).toBe(
      'The Senate passed it on February 1. The House has received it.',
    );
  });

  it('does not open with a passage that was taken back', () => {
    expect(read([['2026-02-03', 'Read twice and referred to the Committee on Finance.'], ['2026-02-02', 'Senate vitiated previous passage.'], senate])).toBe(
      'The Senate sent it to the Committee on Finance on February 3.',
    );
  });

  it('says a concurrent resolution was agreed to with changes, past actions with no text', () => {
    const actions = [{ actionDate: '2026-03-02' }, { text: 'Message on Senate action received in House and at desk: Senate amendment to House concurrent resolution.' }];
    const agreed = { actionDate: '2026-03-01', text: 'Passed Senate without amendment by Voice Vote.' };
    const house = { actionDate: '2026-02-01', text: 'On agreeing to the resolution Agreed to by voice vote.' };
    expect(spaced(billStatus({ ...bill, type: 'hconres' }, [...actions, agreed, house, {}], NOW)?.text)).toContain('The Senate agreed to it with changes');
  });

  it('shows an agreed article of a resolution as written, not the step before it', () => {
    const article = 'On agreeing to Article II of the resolution Agreed to by recorded vote: 229 - 198, 1 Present (Roll no. 696).';
    expect(read([['2019-12-18', article], ['2019-12-16', 'Placed on the House Calendar, Calendar No. 74.']], 'hres')).toBe(article);
  });

  it('keeps a law number only where an action bears it out', () => {
    expect(lawsBorneOut([1], [], 'hr')).toEqual([1]);
    expect(lawsBorneOut([1], [{ text: 'Became Private Law No: 116-1.' }], 'hr')).toEqual([1]);
    expect(lawsBorneOut([1], [{ text: 'Introduced in House' }, {}], 'hr')).toBeUndefined();
  });
});

describe('a row’s law number (H.R. 766 of the 119th)', () => {
  const bill = { type: 'hr', congress: 119, currentCongress: 119, laws: [{}] };

  it.each([
    'Referred to the House Committee on Energy and Commerce.',
    'Referred to the Committee on Ways and Means, and in addition to the Committee on Rules, for a period to be subsequently determined by the Speaker, in each case for consideration of such provisions as fall within the jurisdiction of the committee concerned.',
    'Introduced in House',
  ])('is not trusted after "%s"', (text) => {
    expect(rowLaws(bill.laws, { text }, 'hr')).toBeUndefined();
    expect(rowStatus(bill, { text })?.text).not.toBe('It became law.');
  });

  it('is trusted after anything that may follow enactment, or with no latest action', () => {
    for (const latest of [{ text: 'Star Print ordered on report 119-147.' }, { text: 'Referred to the Subcommittee on Health.' }, {}, null]) {
      expect(rowStatus(bill, latest)?.text).toBe('It became law.');
    }
  });
});
