import { describe, expect, test } from '@jest/globals';
import type { BillAction } from '@congress/api/types';
import { hr11270Actions, hr11270Summary, hr11270Title, hr11270Titles, hr1Actions, hr1Summary, hr1Title, hr1Titles } from '@congress/test-utils/fixtures/billRecords';
import { actionChamber, actionsNewestFirst, billAmendmentOutcome, billVotes, chooseVote, isDecidingVote, officialTitle, summaryExcerpt } from './bill';

const act = (o: Partial<BillAction> & Record<string, unknown>) => o as BillAction;

describe('actionChamber', () => {
  test.each([
    [{ type: 'President' }, 'President'],
    [{ type: 'BecameLaw' }, 'President'],
    [{ type: 'Veto' }, 'President'],
    [{ type: 'Floor', sourceSystem: { name: 'House floor actions' } }, 'House'],
    [{ sourceSystem: { name: 'Senate' } }, 'Senate'],
    [{ sourceSystem: { name: 'Library of Congress' } }, ''],
    [{ sourceSystem: {} }, ''],
    [{}, ''],
  ])('%j', (a, out) => {
    expect(actionChamber(act(a))).toBe(out);
  });
});

describe('actionsNewestFirst', () => {
  test('by date, then time, without changing the input', () => {
    const list = [
      act({ actionDate: '2025-01-01', text: 'a' }),
      act({ actionDate: '2025-02-01', actionTime: '09:00:00', text: 'b' }),
      act({ actionDate: '2025-02-01', actionTime: '15:00:00', text: 'c' }),
      act({ actionDate: '2025-02-01', text: 'd' }),
    ];
    expect(actionsNewestFirst(list).map((a) => a.text)).toEqual(['c', 'b', 'd', 'a']);
    expect(list[0].text).toBe('a');
  });
  test('time ties compare in both directions', () => {
    const timed = act({ actionDate: '2025-02-01', actionTime: '09:00:00', text: 't' });
    const untimed = act({ actionDate: '2025-02-01', text: 'u' });
    expect(actionsNewestFirst([untimed, timed]).map((a) => a.text)).toEqual(['t', 'u']);
    expect(actionsNewestFirst([timed, untimed]).map((a) => a.text)).toEqual(['t', 'u']);
  });
  test('empty', () => {
    expect(actionsNewestFirst([])).toEqual([]);
  });
});

test.each([
  ['Amendment tabled', 'Rejected'],
  ['Amendment fell', 'Rejected'],
  ['Failed', 'Rejected'],
  ['Ruled out of order', 'Rejected'],
  ['Amendment agreed to by voice vote', 'Adopted'],
  ['Adopted', 'Adopted'],
  ['Submitted', 'Other'],
])('billAmendmentOutcome(%s) = %s', (text, out) => {
  expect(billAmendmentOutcome(text)).toBe(out);
});

test('billAmendmentOutcome defaults to Other', () => {
  expect(billAmendmentOutcome()).toBe('Other');
});

const recorded = (list: unknown[]) => billVotes(list as BillAction[], 119);
const name = (v: { chamber: string; roll: number } | undefined) => v && `${v.chamber} ${v.roll}`;

// Worded as the bulk bill status files word actions (see sentences.examples.ts); some numbers are
// stand-ins, and the amendment line is made up.
const DECIDING = [
  'On passage Passed by the Yeas and Nays: 376 - 43 (Roll no. 355). (text: CR H6875-7012)',
  'Passed/agreed to in House: On passage Passed by the Yeas and Nays: 215 - 214, 1 Present (Roll no. 145).',
  'Failed of passage in Senate by Yea-Nay Vote. 49 - 51. Record Vote Number: 1.',
  'Passed Senate with an amendment by Yea-Nay Vote. 51 - 50. Record Vote Number: 372.',
  'Passed Senate without amendment by Yea-Nay Vote. 88 - 9. Record Vote Number: 317.',
  'Received in the Senate, read twice, considered, read the third time, and passed without amendment by Yea-Nay Vote. 88 - 9. Record Vote Number: 1.',
  'On motion to suspend the rules and pass the bill, as amended Agreed to by the Yeas and Nays: (2/3 required): 400 - 1 (Roll no. 1).',
  'Failed of passage/not agreed to in House On motion to suspend the rules and pass Failed by the Yeas and Nays: (2/3 required): 1 - 400 (Roll no. 1).',
  'On motion to suspend the rules and agree to the resolution Agreed to by the Yeas and Nays: (2/3 required): 400 - 1 (Roll no. 1).',
  'On agreeing to the resolution Agreed to by the Yeas and Nays: 220 - 210 (Roll no. 1).',
  'Resolution agreed to in Senate with an amendment by Yea-Nay Vote. 90 - 1. Record Vote Number: 1.',
  'On motion that the House agree to the Senate amendment Agreed to by recorded vote: 218 - 214 (Roll no. 190).',
  'Senate agreed to the House amendment to the Senate amendment to H.R. 1520 by Yea-Nay Vote. 51 - 49. Record Vote Number: 1.',
  'Senate agreed to conference report by Yea-Nay Vote. 86 - 13. Record Vote Number: 343.',
  'On agreeing to the conference report Agreed to by the Yeas and Nays: 310 - 118, 1 Present (Roll no. 238).',
  'On motion to suspend the rules and agree to the conference report Agreed to by the Yeas and Nays: (2/3 required): 350 - 80 (Roll no. 723).',
  'Passed House over veto: Two-thirds of the Members present having voted in the affirmative the bill is passed, the Passed by the Yeas and Nays: (2/3 required): 322 - 87 (Roll no. 253).',
  'Two-thirds of the Members present having voted in the affirmative the bill is passed, the objections of the President to the contrary notwithstanding. Passed by the Yeas and Nays: (2/3 required): 322 - 87 (Roll no. 253).',
  'Failed of passage in House over veto On passage, the objections of the President to the contrary notwithstanding Failed by the Yeas and Nays: (2/3 required): 200 - 200 (Roll no. 1).',
  'Passed Senate over veto by Yea-Nay Vote. 81 - 13. Record Vote Number: 292.',
];
const NOT = [
  'On motion to recommit Failed by the Yeas and Nays: 212 - 216 (Roll no. 144).',
  'Motion by Senator Warnock to commit to Senate Committee on Finance with instructions rejected in Senate by Yea-Nay Vote. 48 - 51. Record Vote Number: 359.',
  'Motion to table the motion to recommit the conference report to accompany H.R. 2670 to the committee on conference with instructions rejected in Senate by Yea-Nay Vote. 45 - 53. Record Vote Number: 340.',
  'On motion to table the measure Agreed to by the Yeas and Nays: 220 - 210 (Roll no. 1).',
  'On motion to table the motion to reconsider Agreed to by the Yeas and Nays: 220 - 210 (Roll no. 370).',
  'Motion to proceed to consideration of measure agreed to in Senate by Yea-Nay Vote. 51 - 49. Record Vote Number: 329.',
  'Motion to proceed to consideration of the conference report to accompany H.R. 2670, agreed to in Senate by Yea-Nay Vote. 80 - 16. Record Vote Number: 334.',
  'Cloture invoked in Senate by Yea-Nay Vote. 92 - 7. Record Vote Number: 315. (CR S6641)',
  'Cloture on the motion to concur in the House amendment to S. 3373 not invoked in Senate by Yea-Nay Vote. 55 - 42. Record Vote Number: 272.',
  'Cloture on the conference report to accompany H.R. 6395 invoked in Senate by Yea-Nay Vote. 85 - 12. Record Vote Number: 263.',
  'Motion to waive section 425(a)(2) of the Congressional Budget Act with respect to the measure agreed to in Senate by Yea-Nay Vote. 51 - 48. Record Vote Number: 334.',
  'S.Amdt. 5 Amendment SA 5 agreed to in Senate by Yea-Nay Vote. 51 - 48. Record Vote Number: 1.',
  'On motion that the House disagree to the Senate amendment, and request a conference Agreed to by the Yeas and Nays: 220 - 210 (Roll no. 395).',
  'On motion that the House instruct conferees Failed by the Yeas and Nays: 200 - 220 (Roll no. 400).',
  'On motion to reconsider the vote Failed by the Yeas and Nays: 200 - 220 (Roll no. 1).',
  'On ordering the previous question Agreed to by the Yeas and Nays: 220 - 210 (Roll no. 1).',
  'Motion to discharge Senate Committee on Foreign Relations rejected by Yea-Nay Vote. 40 - 55. Record Vote Number: 1.',
];

describe('isDecidingVote', () => {
  test.each(DECIDING)('decides the measure: %s', (text) => expect(isDecidingVote(text)).toBe(true));
  test.each(NOT)('does not: %s', (text) => expect(isDecidingVote(text)).toBe(false));
  test('no text', () => expect(isDecidingVote()).toBe(false));
});

describe('billVotes and chooseVote', () => {
  const vote = (roll: number, o: Record<string, unknown> = {}) => ({ chamber: 'House', congress: 119, sessionNumber: 1, rollNumber: roll, ...o });
  const action = (text: string, votes: unknown[], o: Record<string, unknown> = {}) => ({ actionDate: '2025-01-02', text, recordedVotes: votes, ...o });

  test('H.R. 11270: before the Senate voted, House roll 355; since, Senate vote 317', () => {
    const then = chooseVote(recorded(hr11270Actions.filter((a) => a.actionDate <= '2026-12-11')));
    expect(name(then.chosen)).toBe('House 355');
    expect(then.others).toEqual([]);
    const now = chooseVote(recorded(hr11270Actions));
    expect(name(now.chosen)).toBe('Senate 317');
    expect(now.others.map(name)).toEqual(['Senate 315', 'Senate 307', 'House 355']);
  });

  test('H.R. 1: the motion to agree to the Senate amendment, out of 23 votes', () => {
    const { chosen, others } = chooseVote(recorded(hr1Actions));
    expect(name(chosen)).toBe('House 190');
    expect(chosen?.time).toBe('14:31:38');
    expect(others).toHaveLength(22);
    expect(others.slice(0, 2).map(name)).toEqual(['Senate 372', 'Senate 359']);
    expect(name(others.at(-1))).toBe('House 144');
  });

  test('no vote, and one vote of any kind', () => {
    expect(chooseVote([])).toEqual({ chosen: undefined, others: [] });
    const one = chooseVote(recorded([action(NOT[0]!, [vote(1)])]));
    expect(one.chosen).toMatchObject({ roll: 1, deciding: false });
    expect(one.others).toEqual([]);
  });

  test('a vote only on a repeated action is kept, and any of its actions can make it deciding', () => {
    const list = [action('Same text', []), action('Same text', [vote(2)]), action(NOT[0]!, [vote(3)]), action(DECIDING[0]!, [vote(3, { congress: undefined })])];
    expect(recorded(list).map((v) => [v.roll, v.deciding, v.label])).toEqual([[2, false, 'Same text'], [3, true, NOT[0]]]);
  });

  test('ties go by action time, then roll number', () => {
    const list = [
      action(DECIDING[0]!, [vote(9)], { actionTime: '09:00:00' }),
      action(DECIDING[0]!, [vote(3)], { actionTime: '10:00:00' }),
      action(DECIDING[0]!, [vote(4)], { actionTime: '10:00:00' }),
      action(DECIDING[0]!, [vote(12)]),
    ];
    expect(chooseVote(recorded(list)).others.map((v) => v.roll)).toEqual([3, 9, 12]);
    expect(chooseVote(recorded(list)).chosen?.roll).toBe(4);
  });
});

describe('officialTitle', () => {
  const t = (titleType: string, title: string, updateDate = '2025-01-01') => ({ titleType, title, updateDate });
  test('enacted, else amended, else introduced; then the newest', () => {
    const list = [t('Official Title as Introduced', 'intro', '2026-01-01'), t('Official Titles as Amended by House', 'old'), t('Official Title from EH (Engrossed in House) bill text', 'new', '2025-02-01'), t('Display Title', 'x')];
    expect(officialTitle(list)).toBe('new');
    expect(officialTitle([...list, t('Official Title as Enacted', 'law')])).toBe('law');
    expect(officialTitle(list.slice(0, 1))).toBe('intro');
  });
  test('an undated title goes last', () => {
    const undated = (title: string) => ({ titleType: 'Official Title as Introduced', title });
    expect(officialTitle([undated('a'), t('Official Title as Introduced', 'dated'), undated('b')])).toBe('dated');
    expect(officialTitle([undated('a'), undated('b')])).toBe('a');
  });
  test('real titles', () => {
    expect(officialTitle(hr1Titles)).toBe(hr1Title);
    expect(officialTitle(hr11270Titles)).toMatch(/^To provide for the reform and continuation/);
    expect(officialTitle(hr11270Titles)).not.toBe(hr11270Title);
  });
  test('none', () => {
    expect(officialTitle(undefined)).toBeUndefined();
    expect(officialTitle([{ titleType: 'Official Title as Introduced' }, { title: 'x' }])).toBeUndefined();
  });
});

describe('summaryExcerpt', () => {
  test('S. 2040 of the 114th: the CRS "not been amended" note and the heading after it are skipped', () => {
    // The newest summary's first four paragraphs, as govinfo has them.
    const real = `<p>(This measure has not been amended since it was passed by the Senate on May 17, 2016. The summary of that version is repeated here.)</p> <p><b>Justice Against Sponsors of Terrorism Act</b></p> <p>(Sec. 3) This bill amends the federal judicial code to narrow the scope of foreign sovereign immunity (i.e., a foreign state's immunity from the jurisdiction of U.S. courts).</p> <p>Specifically, it authorizes federal court jurisdiction over a civil claim against a foreign state for physical injury to a person or property or death that occurs inside the United States as a result of: (1) an act of international terrorism, and (2) a tort committed anywhere by an official, agent, or employee of a foreign state acting within the scope of employment.</p>`;
    const { text } = summaryExcerpt(real, 'Justice Against Sponsors of Terrorism Act');
    expect(text.startsWith('(Sec. 3) This bill amends the federal judicial code')).toBe(true);
    expect(text).not.toContain('has not been amended');
  });
  test.each([
    'since it was introduced. The summary of that version is repeated here.',
    'since it was introduced. The summary has been expanded because action occurred on the measure.',
    'since it was reported to the House on May 1, 2024. The summary of that version is repeated here.',
    'since it was introduced. The expanded summary of the House reported version is repeated here.',
  ])('the note "%s" is skipped, alone or in the same paragraph', (rest) => {
    const note = `(This measure has not been amended ${rest})`;
    for (const html of [`<p>${note}</p><p>This bill does a thing.</p>`, `<p>${note} This bill does a thing.</p>`, `<p>${note}</p><p>${note}</p><p>This bill does a thing.</p>`])
      expect(summaryExcerpt(html).text).toBe('This bill does a thing.');
  });
  test('a note with nothing after it is all there is to show', () => {
    const note = '(This measure has not been amended since it was introduced. The summary of that version is repeated here.)';
    expect(summaryExcerpt(`<p>${note}</p>`).text).toBe(note);
  });
  test('H.R. 11270: the title heading is skipped and the lists read on', () => {
    const { text, more } = summaryExcerpt(hr11270Summary.text, hr11270Title);
    expect(text.startsWith('This bill (commonly known as the farm bill) reauthorizes through FY2031')).toBe(true);
    expect(text).toContain('address commodity support, conservation,');
    expect(text.length).toBeLessThanOrEqual(600);
    expect(text.endsWith('.')).toBe(true);
    expect(more).toBe(true);
  });
  test('H.R. 1: no heading to skip; "U.S." and the like do not end a sentence', () => {
    const { text, more } = summaryExcerpt(hr1Summary.text, hr1Title);
    expect(text.startsWith('This bill reduces taxes')).toBe(true);
    expect(text.length).toBeLessThanOrEqual(600);
    expect(more).toBe(true);
    expect(summaryExcerpt(`<p>${'word '.repeat(110)}in the U.S. Department of State. Next.</p>`).text).toContain('U.S. Department of State.');
  });
  // H.Res. 1174: one sentence of over 600 characters was cut off at "(H. Res."
  test('a bill cited as "H. Con. Res. 14" does not end a sentence', () => {
    const long = `${'word '.repeat(115)}the resolution (H. Con. Res. 14) and (H. Rept. 119-2) and more.`;
    expect(summaryExcerpt(`<p>${long} Next.</p>`)).toEqual({ text: long, more: true });
  });
  test('a plain first paragraph that repeats the title is skipped; one that is alone stays', () => {
    expect(summaryExcerpt('<p>An  Act Title</p><p>It does<br>things.</p>', 'an act title.')).toEqual({ text: 'It does things.', more: false });
    expect(summaryExcerpt('<p><strong>Only this.</strong></p>')).toEqual({ text: 'Only this.', more: false });
    expect(summaryExcerpt('')).toEqual({ text: '', more: false });
  });
  test('a long first sentence is kept whole', () => {
    const long = `${'word '.repeat(150)}end.`;
    expect(summaryExcerpt(`<p>${long} Short.</p>`)).toEqual({ text: long, more: true });
  });
});
