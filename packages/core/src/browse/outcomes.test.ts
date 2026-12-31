import { describe, expect, test } from '@jest/globals';
import { amendmentPhrase, nominationPhrase, nominationStage } from './outcomes';

describe('amendmentPhrase', () => {
  test.each([
    ['Amendment SA 1398 agreed to in Senate by Voice Vote.', 'Agreed to'],
    ['Amendment SA 2 agreed to in Senate by Unanimous Consent.', 'Agreed to'],
    ['Amendment SA 2848 agreed to in Senate by Yea-Nay Vote. 51 - 50. Record Vote Number: 360.', 'Agreed to, 51 to 50'],
    ['Amendment SA 2360, as modified, agreed to in Senate by Voice Vote.', 'Agreed to'],
    ['Amendment SA 2849 not agreed to in Senate by Yea-Nay Vote. 45 - 55. Record Vote Number: 367.', 'Not agreed to, 45 to 55'],
    ['Amendment SA 2847 not agreed to in Senate by Yea-Nay Vote. 50 - 50. Record Vote Number: 366.', 'Not agreed to, 50 to 50'],
    ['Amendment SA 1 failed of passage in Senate by Voice Vote.', 'Not agreed to'],
    ['On agreeing to the amendment Agreed to by voice vote.', 'Agreed to'],
    ['On agreeing to the amendment Agreed to without objection.', 'Agreed to'],
    ['On agreeing to the amendment Agreed to by recorded vote: 218 - 213 (Roll no. 145).', 'Agreed to, 218 to 213'],
    ['On agreeing to the Biggs amendment (A001) Failed by voice vote.', 'Not agreed to'],
    ['On agreeing to the Massie amendment; Failed by the Yeas and Nays: 100 - 325 (Roll no. 7).', 'Not agreed to, 100 to 325'],
    ['Amendment SA 2812 ruled out of order by the chair.', 'Ruled out of order'],
    ['Proposed amendment SA 2723 withdrawn in Senate.', 'Withdrawn'],
    ['By unanimous consent, the Smith amendment was withdrawn.', 'Withdrawn'],
    ['Motion to table amendment SA 5 agreed to in Senate by Yea-Nay Vote. 52 - 48. Record Vote Number: 12.', 'Tabled'],
    ['Motion to table agreed to; amendment not agreed to', 'Tabled'],
  ])('%s', (text, phrase) => {
    expect(amendmentPhrase(text)).toBe(phrase);
  });

  // None of these says how the amendment itself went.
  test.each([
    'Motion to table amendment SA 5 rejected in Senate by Yea-Nay Vote. 45 - 53. Record Vote Number: 340.',
    'Motion to table amendment SA 5 not agreed to.',
    'Motion to table the motion to proceed to the measure agreed to in Senate by Voice Vote.',
    'Motion to reconsider the vote by which amendment SA 5 was agreed to tabled in Senate.',
    'Cloture motion on amendment SA 2360 withdrawn by unanimous consent in Senate.',
    'On motion to recommit with instructions Failed by the Yeas and Nays: 210 - 220.',
    'Amendment SA 2360 proposed by Senator Graham.',
    'POSTPONED PROCEEDINGS - At the conclusion of debate, the Chair put the question and by voice vote announced that the noes had prevailed.',
  ])('shows the official text: %s', (text) => {
    expect(amendmentPhrase(text)).toBe(text);
  });

  test('an amendment not agreed to never reads as agreed to', () => {
    for (const t of ['Amendment SA 9 not agreed to in Senate by Voice Vote.', 'On agreeing to the amendment Failed by recorded vote: 1 - 2.', 'Amendment SA 9, as modified, not agreed to in Senate.'])
      expect(amendmentPhrase(t)).toMatch(/^Not agreed to/);
  });

  test('no text, no status', () => {
    expect(amendmentPhrase()).toBeUndefined();
    expect(amendmentPhrase('')).toBeUndefined();
  });
});

describe('nominations', () => {
  test.each([
    ['Confirmed by the Senate by Yea-Nay Vote. 52 - 46. Record Vote Number: 274.', 'confirmed', 'Confirmed'],
    ['Received message of withdrawal of nomination from the President.', 'withdrawn', 'Withdrawn'],
    ['Returned to the President under the provisions of Senate Rule XXXI, paragraph 6, of the Standing Rules of the Senate.', 'returned', 'Returned'],
    ['Nomination rejected by the Senate by Yea-Nay Vote. 49 - 50.', 'rejected', 'Rejected'],
    ['Placed on Senate Executive Calendar. Calendar No. 1.', 'calendar', 'On the calendar'],
    ['By unanimous consent agreement, vote to be determined.', 'calendar', 'On the calendar'],
    ['Received in the Senate and referred sequentially to the Committee on Armed Services; when reported by the Committee, to the Committee on Homeland Security and Governmental Affairs.', 'committee', 'In committee'],
    ['Committee on Foreign Relations. Hearings held.', 'hearing', 'Hearing held'],
    ['Committee on the Judiciary. Reported by Senator Grassley without printed report.', 'reported', 'Reported'],
    ['Committee on Armed Services. Discharged by Unanimous Consent.', 'reported', 'Committee on Armed Services. Discharged by Unanimous Consent.'],
    ['Received in the Senate and referred to the Committee on Foreign Relations.', 'committee', 'In committee'],
  ])('%s', (text, stage, phrase) => {
    expect(nominationStage(text)).toBe(stage);
    expect(nominationPhrase(text)).toBe(phrase);
  });

  test.each([
    'Motion to reconsider tabled.',
    'Motion to proceed to executive session to consider the nomination agreed to in Senate.',
    'Cloture on the nomination not invoked in Senate by Yea-Nay Vote. 48 - 50.',
    'Cloture motion on the nomination rejected in Senate.',
    'On the Cloture Motion: rejected.',
    'Committee on Finance. Ordered not to be reported.',
    'Considered by Senate.',
  ])('shows the official text: %s', (text) => {
    expect(nominationStage(text)).toBe('other');
    expect(nominationPhrase(text)).toBe(text);
  });

  test('no action: counted in committee, shown as nothing', () => {
    expect(nominationStage()).toBe('committee');
    expect(nominationStage(null)).toBe('committee');
    expect(nominationPhrase()).toBeUndefined();
    expect(nominationPhrase('')).toBeUndefined();
  });
});
