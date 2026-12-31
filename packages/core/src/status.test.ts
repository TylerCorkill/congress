import { describe, expect, test } from '@jest/globals';
import { actionSentence, lawsBorneOut } from './sentences';
import { ACTION_EXAMPLES, HISTORY_EXAMPLES } from './sentences.examples';
import { STAGES, SHORT_STAGE, milestonesFromActions, progressFromActions, stageClass, stageFromLatest, stagesFor, type Stage } from './status';

const act = (text: string, actionCode?: string | number, actionDate = '2025-01-01') => ({ text, actionCode, actionDate });

// One action per rule: by text, and by action code.
const RULE_CASES: [Stage, string, string][] = [
  ['Law', 'Became Public Law No: 119-1.', '36000'],
  ['Vetoed', 'Vetoed by President.', '31000'],
  ['To President', 'Presented to President.', '28000'],
  ['Passed Senate', 'Passed Senate with an amendment', '17000'],
  ['Passed House', 'On passage Passed by the Yeas and Nays', '8000'],
  ['Failed', 'Failed of passage in House', '9000'],
  ['Committee', 'Referred to the Committee on Ways and Means.', '5000'],
  ['Introduced', 'Introduced in House', '1000'],
];

describe('stageFromLatest', () => {
  test.each(RULE_CASES)('%s by text and by code', (stage, text, code) => {
    expect(stageFromLatest({ text }, 'hr')).toBe(stage);
    expect(stageFromLatest({ text: 'zzz', actionCode: code }, 'hr')).toBe(stage);
    expect(stageFromLatest({ text: 'zzz', actionCode: Number.isNaN(Number(code)) ? code : Number(code) }, 'hr')).toBe(stage);
  });
  test('priority: Law beats a mention of the committee', () => {
    expect(stageFromLatest({ text: 'Became Public Law after committee' }, 'hr')).toBe('Law');
  });
  test('defaults to Introduced', () => {
    expect(stageFromLatest(null, 'hr')).toBe('Introduced');
    expect(stageFromLatest(undefined, 'hr')).toBe('Introduced');
    expect(stageFromLatest({}, 'hr')).toBe('Introduced');
    expect(stageFromLatest({ text: 'Something else entirely' }, 'hr')).toBe('Introduced');
  });
});

describe('progressFromActions', () => {
  test('only introduced', () => {
    const p = progressFromActions([], 'hr');
    expect(p.stage).toBe('Introduced');
    expect([...p.reached]).toEqual(['Introduced']);
    expect(p.terminal).toBeNull();
  });
  test('a chamber pass implies committee', () => {
    const p = progressFromActions([act('Passed House')], 'hr');
    expect([...p.reached].sort()).toEqual(['Committee', 'Introduced', 'Passed House']);
    expect(p.stage).toBe('Passed House');
  });
  test('Senate pass implies committee too', () => {
    expect(progressFromActions([act('Passed Senate')], 'hr').reached.has('Committee')).toBe(true);
  });
  test('to president implies both chambers', () => {
    const p = progressFromActions([act('Presented to President')], 'hr');
    expect(p.reached.has('Passed House') && p.reached.has('Passed Senate')).toBe(true);
    expect(p.stage).toBe('To President');
  });
  test('law clears a veto (override)', () => {
    const p = progressFromActions([act('Vetoed by President'), act('Became Public Law')], 'hr');
    expect(p.terminal).toBeNull();
    expect(p.stage).toBe('Law');
  });
  test('a veto or failure is terminal; the first one wins', () => {
    expect(progressFromActions([act('Passed House'), act('Vetoed by President'), act('Failed of passage')], 'hr')).toMatchObject({ stage: 'Vetoed', terminal: 'Vetoed' });
    expect(progressFromActions([act('Failed of passage in Senate')], 'hr')).toMatchObject({ stage: 'Failed', terminal: 'Failed' });
  });
  test('actions matching no rule are ignored', () => {
    expect(progressFromActions([act('Nothing relevant')], 'hr').stage).toBe('Introduced');
  });
  test('an action matches only its first rule', () => {
    // "Presented to President" would also match nothing later; "Became ... law" must not also count as Committee
    const p = progressFromActions([act('Became Public Law, referred to committee')], 'hr');
    expect(p.reached.has('Law')).toBe(true);
  });
});

describe('milestonesFromActions', () => {
  test('first dated action per stage, regardless of input order', () => {
    const later = act('Passed House', undefined, '2025-03-01');
    const earlier = act('Passed House again', undefined, '2025-02-01');
    const m = milestonesFromActions([later, act('Introduced in House', undefined, '2025-01-01'), earlier, act('nothing', undefined, '2025-04-01')], 'hr');
    expect(m.get('Passed House')).toBe(earlier);
    expect(m.get('Introduced')?.actionDate).toBe('2025-01-01');
    expect(m.size).toBe(2);
  });
  test('includes terminal stages', () => {
    expect(milestonesFromActions([act('Vetoed by President')], 'hr').has('Vetoed')).toBe(true);
  });
  test('missing dates sort as text', () => {
    expect(milestonesFromActions([{ text: 'Introduced' }, { text: 'Introduced again' }], 'hr').size).toBe(1);
  });
});

describe('stagesFor', () => {
  test.each([
    ['HR', undefined, ['Introduced', 'Committee', 'Passed House', 'Passed Senate', 'To President', 'Law']],
    ['s', 'Senate', ['Introduced', 'Committee', 'Passed Senate', 'Passed House', 'To President', 'Law']],
    ['hres', 'House', ['Introduced', 'Committee', 'Passed House']],
    ['SRES', 'Senate', ['Introduced', 'Committee', 'Passed Senate']],
    ['hconres', 'House', ['Introduced', 'Committee', 'Passed House', 'Passed Senate']],
    ['sconres', 'Senate', ['Introduced', 'Committee', 'Passed Senate', 'Passed House']],
  ])('%s %s', (type, origin, out) => {
    expect(stagesFor(type, origin)).toEqual(out);
  });
});

test.each([
  ['Law', 'law'], ['To President', 'president'], ['Passed House', 'passed'], ['Passed Senate', 'passed'], ['Vetoed', 'bad'], ['Failed', 'bad'], ['Committee', ''], ['Introduced', ''],
])('stageClass(%s)', (stage, cls) => {
  expect(stageClass(stage)).toBe(cls);
});

test('constants', () => {
  expect(STAGES).toHaveLength(6);
  expect(SHORT_STAGE['To President']).toBe('Pres.');
});

// Wordings whose stage used to contradict what they say. Each: the type, the action, the stage.
const WORDINGS: [string, string, Stage][] = [
  ['sres', 'Submitted in the Senate, considered, and agreed to without amendment and with a preamble by Unanimous Consent.', 'Passed Senate'],
  ['hr', 'Received in the Senate.', 'Passed House'],
  ['s', 'Received in the House.', 'Passed Senate'],
  ['s', 'Held at the desk.', 'Passed Senate'],
  ['sjres', 'Held at the desk.', 'Passed Senate'],
  // A House bill held at the desk is the Senate's: the House passed it, as its sentence says.
  ['hr', 'Held at the desk.', 'Passed House'],
  ['sres', 'Held at the desk.', 'Passed Senate'],
  ['hr', 'Placed on the Union Calendar, Calendar No. 78.', 'Committee'],
  ['hr', 'Read the second time. Placed on Senate Legislative Calendar under General Orders. Calendar No. 1.', 'Passed House'],
  ['s', 'Placed on Senate Legislative Calendar under General Orders. Calendar No. 1.', 'Committee'],
  ['s', 'Placed on the Union Calendar, Calendar No. 821.', 'Passed Senate'],
  ['hconres', 'Ordered to be Reported by Voice Vote.', 'Committee'],
  ['hr', 'Received in the Senate and Read twice and referred to the Committee on the Judiciary.', 'Passed House'],
  ['s', 'Referred to the House Committee on Natural Resources.', 'Passed Senate'],
  ['hr', 'On motion to suspend the rules and pass the bill Failed by the Yeas and Nays: (2/3 required): 1 - 0 (Roll no. 1).', 'Failed'],
  ['hr', 'Rule H. Res. 436 passed House.', 'Introduced'],
  ['hr', 'Rule H. Res. 1042 failed passage of House.', 'Introduced'],
];

describe('a wording and its stage', () => {
  const introduced = (type: string) => act(`Introduced in ${type.startsWith('s') ? 'Senate' : 'House'}`, undefined, '2025-01-01');

  test.each(WORDINGS)('%s: %s', (type, text, stage) => {
    expect(stageFromLatest({ text }, type)).toBe(stage);
    // The whole history, newest first.
    expect(progressFromActions([act(text, undefined, '2025-02-01'), introduced(type)], type).stage).toBe(stage);
  });

  const RECONSIDER = 'Motion to reconsider laid on the table Agreed to without objection.';

  test('a lone motion to reconsider keeps Passed House; in a history it counts for nothing', () => {
    expect(stageFromLatest({ text: RECONSIDER, actionCode: '8000' }, 'hr')).toBe('Passed House');
    const failed = act('On passage Failed by recorded vote: 1 - 2 (Roll no. 1).', undefined, '2025-02-01');
    const p = progressFromActions([act(RECONSIDER, '8000', '2025-02-01'), failed, introduced('hr')], 'hr');
    expect(p.stage).toBe('Failed');
    expect(p.reached.has('Passed House')).toBe(false);
  });

  const failedHouse = act('On passage Failed by recorded vote: 1 - 2 (Roll no. 1).', undefined, '2025-02-01');

  test('a later passage in the same chamber clears a failure, even on the same day', () => {
    const passed = act('On passage Passed by recorded vote: 2 - 1 (Roll no. 2).', undefined, '2025-02-01');
    const p = progressFromActions([passed, failedHouse], 'hr');
    expect(p).toMatchObject({ stage: 'Passed House', terminal: null });
  });

  test('a failure in the other chamber stands', () => {
    const senate = act('Failed of passage in Senate by Yea-Nay Vote. 49 - 50. Record Vote Number: 1.', undefined, '2025-02-01');
    const house = act('On passage Passed by recorded vote: 2 - 1 (Roll no. 2).', undefined, '2025-03-01');
    expect(progressFromActions([house, senate], 'hr')).toMatchObject({ stage: 'Failed', terminal: 'Failed' });
  });

  test.each([
    ['the House', 'On motion that the House agree to the Senate amendment Agreed to by voice vote.', 'hr', 'Passed Senate'],
    ['the Senate', 'Senate agreed to the House amendment to S. 1 by Unanimous Consent.', 's', 'Passed House'],
    ['the Senate, on a report', 'Conference report agreed to in Senate: Senate agreed to conference report by Voice Vote.', 's', 'Passed House'],
  ])('agreement by %s shows both passed and clears its failure', (_, text, type, stage) => {
    expect(stageFromLatest({ text }, type)).toBe(stage);
    const by = text.includes('House agree') ? failedHouse : act('Failed of passage in Senate by Voice Vote.', undefined, '2025-02-01');
    const p = progressFromActions([act(text, undefined, '2025-03-01'), by], type);
    expect(p.terminal).toBeNull();
    expect(p.reached.has('Passed House') && p.reached.has('Passed Senate')).toBe(true);
  });

  test('a failed override stays Vetoed', () => {
    const override = act('Failed of passage in House over veto by the Yeas and Nays: (2/3 required): 1 - 0 (Roll no. 1).', undefined, '2025-03-01');
    expect(stageFromLatest(override, 'hr')).toBe('Vetoed');
    expect(progressFromActions([override, act('Vetoed by President.', undefined, '2025-02-01')], 'hr')).toMatchObject({ stage: 'Vetoed', terminal: 'Vetoed' });
  });

  test('a failure code with no chamber in the text counts against the chamber where it started', () => {
    expect(progressFromActions([act('Passed Senate without amendment by Voice Vote.', undefined, '2025-03-01'), act('zzz', '9000', '2025-02-01')], 's').stage).toBe('Passed Senate');
    expect(progressFromActions([act('zzz', '9000')], 's').terminal).toBe('Failed');
  });

  test('the failure dated is the one that stands', () => {
    const later = act('On passage Failed by recorded vote: 1 - 3 (Roll no. 3).', undefined, '2025-04-01');
    expect(milestonesFromActions([later, failedHouse], 'hr').get('Failed')).toBe(later);
  });
});

// Every saved sentence and the stage beside it. Official text is exempt.
describe('the stage and the sentence agree', () => {
  const origin = (type: string) => (type.startsWith('s') ? 'Senate' : 'House');
  type Said = NonNullable<ReturnType<typeof actionSentence>>;
  type Known = Exclude<Said['outcome'], 'official'>;
  const waiting = (s: Said, type: string): Stage => (s.chamber && s.chamber !== origin(type) ? `Passed ${origin(type)}` : 'Committee');
  const passed = (s: Said): Stage => `Passed ${s.chamber!}`;
  const STAGE_OF: Record<Known, (s: Said, type: string) => Stage> = {
    introduced: () => 'Introduced',
    referred: waiting,
    referredSeveral: waiting,
    subcommittee: waiting,
    hearing: waiting,
    markup: waiting,
    reported: waiting,
    calendar: waiting,
    proceedRejected: waiting,
    dischargeRejected: waiting,
    cloture: waiting,
    clotureProceed: waiting,
    tabled: waiting,
    passed,
    passedWithChanges: passed,
    agreed: passed,
    agreedWithChanges: passed,
    failed: () => 'Failed',
    received: (_, type) => `Passed ${origin(type)}`,
    presented: () => 'To President',
    vetoed: () => 'Vetoed',
    pocketVetoed: () => 'Vetoed',
    overrideFailed: () => 'Vetoed',
    signed: () => 'Law',
    law: () => 'Law',
  };

  test('every single action', () => {
    const wrong = ACTION_EXAMPLES.flatMap((e) => {
      const said = actionSentence({ text: e.text, actionDate: e.date }, e, { dated: false, now: new Date() });
      if (!said || said.outcome === 'official') return [];
      const got = stageFromLatest({ text: e.text, actionCode: e.code }, e.type);
      const want = STAGE_OF[said.outcome as Known](said, e.type);
      return got === want ? [] : [{ text: e.text, type: e.type, got, want }];
    });
    expect(wrong).toEqual([]);
  });

  // The header's sentences, read back: the first that matches.
  const HEADERS: [RegExp, (m: RegExpMatchArray) => Stage][] = [
    [/^It became law/, () => 'Law'],
    [/^The President signed it/, () => 'Law'],
    [/veto/i, () => 'Vetoed'],
    [/^Congress sent it to the President/, () => 'To President'],
    [/did not pass/, () => 'Failed'],
    [/voted not to|set it aside|^The (?:House|Senate) sent it to/, () => 'Committee'],
    // The last chamber to pass it, as the sentence tells it.
    [/(?:^|.*\. )The (House|Senate) (?:passed|agreed to) it/, (m) => `Passed ${m[1] as 'House' | 'Senate'}`],
    [/^It was introduced/, () => 'Introduced'],
  ];

  test.each(HISTORY_EXAMPLES)('$type $number: $sentence', (h) => {
    const actions = h.actions.map((a) => ({ text: a.text, actionCode: a.code, actionDate: a.date }));
    const stage = lawsBorneOut(h.laws, actions, h.type) ? 'Law' : progressFromActions(actions, h.type).stage;
    expect(stage).toBe(h.stage);
    if (h.actions.some((a) => a.text === h.sentence)) return; // official text
    const [re, of] = HEADERS.find(([r]) => r.test(h.sentence))!;
    expect(stage).toBe(of(h.sentence.match(re)!));
  });
});

describe('a passage the chamber takes back', () => {
  const passed = act('Passed Senate without amendment by Voice Vote.', undefined, '2019-04-10');
  const vitiated = act('Senate vitiated previous passage. (CR S2502)', undefined, '2019-04-30');

  test('counts for no stage, step or milestone', () => {
    const p = progressFromActions([vitiated, passed], 's');
    expect([p.stage, p.reached.has('Passed Senate')]).toEqual(['Introduced', false]);
    expect(milestonesFromActions([vitiated, passed], 's').has('Passed Senate')).toBe(false);
  });

  test('a later passage counts, from its own day', () => {
    const again = act('Passed Senate with amendments by Unanimous Consent.', undefined, '2019-05-01');
    expect(progressFromActions([again, vitiated, passed], 's').stage).toBe('Passed Senate');
    expect(milestonesFromActions([again, vitiated, passed], 's').get('Passed Senate')).toBe(again);
  });
});
