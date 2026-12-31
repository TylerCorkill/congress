import { describe, expect, it } from '@jest/globals';
import { OFFICIAL } from './sentences.examples';
import { AMENDMENT_EXAMPLES, NOMINATION_EXAMPLES, NONE, PN11_22, PN1272_16, SENT, TREATY_EXAMPLES } from './sentences.senate.examples';
import { amendmentAction, amendmentStatusSentence, nominationAction, nominationStatusSentence, treatyAction, treatyStatusSentence } from './sentences';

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

const day = '2025-07-01';

describe('treaty sentences', () => {
  const treaty = { transmittedDate: '2025-01-05T00:00:00Z' };
  const sent = 'Sent to the Senate on January 5, 2025.';
  const read = (actions: { actionDate?: string; text?: string }[] | undefined, t: Parameters<typeof treatyStatusSentence>[0] = treaty) =>
    plainSpaces(treatyStatusSentence(t, actions, NOW)?.text);

  it.each(TREATY_EXAMPLES)('$text', ({ text, history, status: want }) => {
    const action = { actionDate: day, text };
    expect(plainSpaces(treatyAction(action)?.text)).toBe(history === OFFICIAL ? text : history);
    expect(treatyAction(action)?.plain).toBe(history !== OFFICIAL);
    expect(read([action])).toBe(want === OFFICIAL ? text : want === SENT ? sent : want);
  });

  it('reads treaty 119-2, sent and not yet acted on', () => {
    const actions = [{ actionDate: '2026-09-14', text: 'Received in the Senate and referred to the Committee on Foreign Relations by unanimous consent removing the injunction of secrecy.' }];
    expect(read(actions, { transmittedDate: '2026-09-14T00:00:00Z' })).toBe('Sent to the Senate on September 14.');
    expect(read(undefined, { transmittedDate: '2026-09-14' })).toBe('Sent to the Senate on September 14.');
  });

  it('keeps an approval under the steps after it, and says in force only with a date', () => {
    const actions = [
      { actionDate: day, text: 'Motion to reconsider laid on the table agreed to in Senate by Unanimous Consent.' },
      { actionDate: day, text: 'Resolution of advice and consent to ratification agreed to in Senate by Division Vote.' },
      { actionDate: '2025-05-01', text: 'Reported by Senator Risch, Committee on Foreign Relations, without printed report.' },
    ];
    expect(treatyStatusSentence(treaty, actions, NOW)).toMatchObject({ result: 'Approved', action: actions[1] });
    expect(read(actions)).toBe('The Senate approved it by division vote on July 1, 2025.');
    expect(treatyStatusSentence({ ...treaty, inForceDate: '2025-08-02T00:00:00Z' }, actions, NOW)).toMatchObject({ result: 'In force', plain: true });
    expect(read(actions, { inForceDate: '2025-08-02' })).toBe('In force since August 2, 2025.');
    for (const e of TREATY_EXAMPLES) expect(read([{ actionDate: day, text: e.text }])).not.toContain('force');
  });

  it('does without a transmitted date, actions or text', () => {
    const referral = { actionDate: day, text: 'Received in the Senate and referred to the Committee on Foreign Relations.' };
    expect(read([referral], {})).toBe(referral.text);
    expect(read([{ actionDate: day, text: 'Considered by Senate.' }], {})).toBe('Considered by Senate.');
    expect(read([], {})).toBeUndefined();
    expect(treatyStatusSentence({}, undefined, NOW)).toBeNull();
    expect(treatyAction({})).toBeNull();
  });
});

describe('amendment sentences', () => {
  it.each(AMENDMENT_EXAMPLES)('$congress $type $number: $text', ({ number, type, text, history, status: want }) => {
    const action = { actionDate: day, text };
    const n = type === 'SAMDT' ? number : undefined;
    expect(plainSpaces(amendmentAction(action, n)?.text)).toBe(history === OFFICIAL ? text : history);
    expect(amendmentAction(action, n)?.plain).toBe(history !== OFFICIAL);
    const got = plainSpaces(amendmentStatusSentence({ number: n }, [action], NOW)?.text);
    expect(got).toBe(want === OFFICIAL ? text : want === NONE ? undefined : want);
  });

  it('never reads a withdrawn, fallen, tabled or out-of-order amendment as rejected or agreed to', () => {
    for (const e of AMENDMENT_EXAMPLES.filter((x) => /withdrawn|fell|table|out of order/i.test(x.text))) {
      const result = amendmentStatusSentence({ number: e.number }, [{ actionDate: day, text: e.text }], NOW)?.result;
      expect(['Agreed to', 'Not agreed to']).not.toContain(result);
    }
  });

  const read = (actions: { actionDate?: string; text?: string }[] | undefined, a: Parameters<typeof amendmentStatusSentence>[0] = { number: '2849' }) =>
    plainSpaces(amendmentStatusSentence(a, actions, NOW)?.text);
  const proposed = { actionDate: day, text: 'Amendment SA 2849 proposed by Senator Klobuchar to Amendment SA 2848.' };
  const failed = { actionDate: day, text: 'Amendment SA 2849 not agreed to in Senate by Yea-Nay Vote. 45 - 55. Record Vote Number: 369.' };

  it('reads Senate amendment 2849, under the lines that offered it', () => {
    expect(read([failed, proposed])).toBe('The Senate rejected it 45 to 55 on July 1, 2025.');
    expect(amendmentStatusSentence({ number: '2849' }, [proposed, failed], NOW)).toMatchObject({ result: 'Not agreed to', action: failed });
    expect(read(undefined, { number: '2849', latestAction: failed })).toBe('The Senate rejected it 45 to 55 on July 1, 2025.');
  });

  it('says when it was proposed, or else submitted, only while nothing has decided it', () => {
    const dates = { number: '2849', proposedDate: '2026-03-02', submittedDate: '2026-03-01' };
    expect(read([proposed], dates)).toBe('Proposed on March 2.');
    expect(read(undefined, dates)).toBe('Proposed on March 2.');
    expect(read([], { submittedDate: '2025-03-01T04:00:00Z' })).toBe('Submitted on March 1, 2025.');
    expect(read([failed], dates)).toBe('The Senate rejected it 45 to 55 on July 1, 2025.');
    expect(read(undefined, {})).toBeUndefined();
  });

  it('prefers the vote to the committee of the whole’s marker, and shows the marker over a date', () => {
    const marker = { actionDate: day, text: 'Amendment agreed to Committee of the Whole' };
    const vote = { actionDate: day, text: 'On agreeing to the amendment Agreed to by voice vote.' };
    expect(read([marker, vote], {})).toBe('The House agreed to it by voice vote on July 1, 2025.');
    expect(read([marker], { proposedDate: day })).toBe(marker.text);
  });

  it('shows a fallen amendment’s own words, and takes any number when it has none', () => {
    const fell = { actionDate: day, text: ' SA 2849 fell when SA 2848 withdrawn. ' };
    expect(amendmentStatusSentence({ number: '2849' }, [fell], NOW)).toMatchObject({ text: 'SA 2849 fell when SA 2848 withdrawn.', plain: false });
    expect(read([failed], {})).toBe('The Senate rejected it 45 to 55 on July 1, 2025.');
    expect(amendmentAction(failed)?.vote).toBe(369);
    expect(amendmentAction({ text: ' ' })).toBeNull();
  });
});
