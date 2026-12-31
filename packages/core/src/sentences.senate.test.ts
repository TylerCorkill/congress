import { describe, expect, it } from '@jest/globals';
import { OFFICIAL } from './sentences.examples';
import { NOMINATION_EXAMPLES, PN11_22, PN1272_16 } from './sentences.senate.examples';
import { nominationAction, nominationStatusSentence } from './sentences';

const NOW = new Date('2026-12-31T12:00:00Z');
const date = '2026-12-10';
// The expected sentences are written with ordinary spaces.
const plainSpaces = (s: string | undefined) => s?.replace(/\u00a0/g, ' ');
const status = (actions: { actionDate?: string; text?: string }[], now = NOW) => plainSpaces(nominationStatusSentence(actions, undefined, now)?.text);

describe('nomination sentences', () => {
  it.each(NOMINATION_EXAMPLES)('$text', ({ text, history, status: want }) => {
    const action = { actionDate: date, text };
    expect(plainSpaces(nominationAction(action)?.text)).toBe(history === OFFICIAL ? text : history);
    expect(nominationAction(action)?.plain).toBe(history !== OFFICIAL);
    expect(status([action])).toBe(want === OFFICIAL ? text : want);
  });

  it('never reads a motion, an agreement to vote or a cloture vote as a confirmation', () => {
    for (const { text } of NOMINATION_EXAMPLES.filter((e) => /^(Motion|By unanimous|Cloture|Upon)/.test(e.text))) {
      expect(nominationStatusSentence([{ actionDate: date, text }], undefined, NOW)?.result).toBeUndefined();
    }
  });

  it('reads PN1272-16, with the year once it has passed', () => {
    expect(status(PN1272_16)).toBe('Confirmed 51 to 46 on December 10.');
    expect(status(PN1272_16, new Date('2027-01-05T12:00:00Z'))).toBe('Confirmed 51 to 46 on December 10, 2026.');
    expect(nominationStatusSentence(PN1272_16, undefined, NOW)).toMatchObject({ plain: true, result: 'Confirmed', action: PN1272_16[0] });
  });

  it('keeps the spaces that must not wrap', () => {
    expect(nominationStatusSentence(PN1272_16, undefined, NOW)?.text).toBe('Confirmed 51\u00a0to\u00a046 on December\u00a010.');
  });

  it('finds PN11-22’s confirmation under the motion that came after it, and not from that motion alone', () => {
    expect(status(PN11_22)).toBe('Confirmed 53 to 47 on February 6, 2025.');
    const latest = PN11_22[0];
    expect(nominationStatusSentence(undefined, latest, NOW)).toMatchObject({ text: latest.text, plain: false });
    expect(nominationStatusSentence([], latest, NOW)?.text).toBe(latest.text);
  });

  it('takes the newest action that moves it, keeping the given order within a day', () => {
    expect(status([...PN1272_16].reverse())).toBe('Confirmed 51 to 46 on December 10.');
    const day = [
      { actionDate: date, text: 'Placed on Senate Executive Calendar. Calendar No. 1.' },
      { actionDate: date, text: 'Reported by Senator Smith, Committee on Finance, without printed report.' },
    ];
    expect(status(day)).toBe('On the Senate calendar since December 10.');
    // An unknown action newer than a known one hides it.
    expect(status([{ actionDate: date, text: 'Something new.' }, { actionDate: '2026-12-01', text: 'Confirmed by the Senate by Voice Vote.' }])).toBe('Something new.');
  });

  it('does without dates, and without anything', () => {
    const one = (text: string) => status([{ text }]);
    expect(one('Confirmed by the Senate by Voice Vote.')).toBe('Confirmed by voice vote.');
    expect(one('Placed on Senate Executive Calendar.')).toBe('On the Senate calendar.');
    expect(one('Received message of withdrawal of nomination from the President.')).toBe('Withdrawn.');
    expect(status([{ text: 'Considered by Senate.' }, { actionDate: date, text: 'Cloture motion presented in Senate.' }])).toBe('Cloture motion presented in Senate.');
    // An undated action counts as the oldest, wherever it is.
    const undated = { text: 'Received message of withdrawal of nomination from the President.' };
    const dated = { actionDate: date, text: 'Confirmed by the Senate by Voice Vote.' };
    expect(status([undated, dated])).toBe(status([dated, undated]));
    expect(nominationStatusSentence(undefined, undefined, NOW)).toBeNull();
    expect(nominationStatusSentence([{ actionDate: date }], { text: ' ' }, NOW)).toBeNull();
    expect(nominationAction({})).toBeNull();
  });

  it('gives the record vote the text cites, and leaves off references to the Record', () => {
    expect(nominationAction(PN1272_16[0])?.vote).toBe(301);
    expect(nominationAction({ text: 'Confirmed by the Senate by Voice Vote. (consideration: CR S1)' })).toMatchObject({ kind: 'voice', text: 'Confirmed by voice vote.', vote: undefined });
    expect(nominationAction({ text: 'Something new.' })).toMatchObject({ kind: 'other', plain: false });
  });
});
