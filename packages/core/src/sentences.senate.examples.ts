// Actions of nominations, each with the sentences it should give (CR-118). Written by reading the
// text against the ticket's table, never by running code.
//
// No API key was available, so most texts are NOT fetched from api.congress.gov. `from` says where
// each one is from: 'ticket' (quoted or worded by CR-118 itself), 'senate.gov' (in the public
// nomination XML, https://www.senate.gov/legislative/LIS/nominations/), or 'written' (made up to
// stand for a wording, to try a rule's edges). Replace 'written' with real ones when a key exists.
//
// `history` is the action's own sentence and `status` the page's sentence if it were the only
// action, dated 2026-12-10 and read in 2026. OFFICIAL: the official text, word for word.

import { OFFICIAL } from './sentences.examples';

export type NominationExample = { from: 'ticket' | 'senate.gov' | 'written'; text: string; history: string; status: string };

const ex = (from: NominationExample['from'], text: string, history: string, status: string): NominationExample => ({ from, text, history, status });
const official = (from: NominationExample['from'], text: string) => ex(from, text, OFFICIAL, OFFICIAL);

export const NOMINATION_EXAMPLES: NominationExample[] = [
  ex('ticket', 'Confirmed by the Senate by Yea-Nay Vote. 51 - 46. Record Vote Number: 301.', 'Confirmed by a yea-nay vote, 51 to 46.', 'Confirmed 51 to 46 on December 10.'),
  ex('ticket', 'Confirmed by the Senate by Voice Vote.', 'Confirmed by voice vote.', 'Confirmed by voice vote on December 10.'),
  ex('ticket', 'Placed on Senate Executive Calendar. Calendar No. 838.', 'Placed on the Senate calendar.', 'On the Senate calendar since December 10.'),
  ex('ticket', 'Placed on Senate Executive Calendar. Calendar No. DESK.', 'Placed on the Senate calendar.', 'On the Senate calendar since December 10.'),
  ex('ticket', "Placed on Senate Executive Calendar. Calendar No. 12. Subject to nominee's commitment to respond to requests to appear and testify before any duly constituted committee of the Senate.", 'Placed on the Senate calendar.', 'On the Senate calendar since December 10.'),
  ex('senate.gov', 'Received message of withdrawal of nomination from the President.', "The Senate received the President's message withdrawing it.", "Withdrawn. The Senate received the President's message on December 10."),
  ex('ticket', 'Returned to the President under the provisions of Senate Rule XXXI, paragraph 6 of the Standing Rules of the Senate.', 'Returned to the President.', 'Returned to the President on December 10.'),
  ex('ticket', 'Received in the Senate and referred to the Committee on the Judiciary.', 'Received in the Senate and sent to the Committee on the Judiciary.', 'Sent to the Committee on the Judiciary on December 10.'),
  ex('written', 'Received in the Senate and referred to the Committee on Health, Education, Labor, and Pensions.', 'Received in the Senate and sent to the Committee on Health, Education, Labor, and Pensions.', 'Sent to the Committee on Health, Education, Labor, and Pensions on December 10.'),
  ex('written', 'Received in the Senate and referred to the Select Committee on Intelligence.', 'Received in the Senate and sent to the Select Committee on Intelligence.', 'Sent to the Select Committee on Intelligence on December 10.'),
  ex('ticket', 'Referred to the Committee on Finance as requested by Senator Wyden.', OFFICIAL, 'Sent to the Committee on Finance on December 10.'),
  ex('ticket', 'Committee on Armed Services. Hearings held.', 'The Committee on Armed Services held a hearing.', 'The Committee on Armed Services held a hearing on December 10.'),
  ex('ticket', 'Committee on Foreign Relations. Ordered to be reported favorably.', 'The Committee on Foreign Relations voted to report it favorably.', 'The Committee on Foreign Relations voted to report it favorably on December 10.'),
  ex('ticket', 'Reported by Senator Grassley, Committee on the Judiciary, without printed report.', 'The Committee on the Judiciary reported it.', 'The Committee on the Judiciary reported it on December 10.'),
  ex('written', 'Reported by Senator Cassidy, Committee on Health, Education, Labor, and Pensions, with printed Ex. Rept. 119-1.', 'The Committee on Health, Education, Labor, and Pensions reported it.', 'The Committee on Health, Education, Labor, and Pensions reported it on December 10.'),

  // Steps that move nothing: alone, the status is the official text.
  ex('ticket', 'Cloture invoked by Yea-Nay Vote. 53 - 44. Record Vote Number: 297.', 'Agreed to limit debate, 53 to 44.', OFFICIAL),
  ex('written', 'Cloture on the nomination invoked in Senate by Yea-Nay Vote. 60 - 39.', 'Agreed to limit debate, 60 to 39.', OFFICIAL),
  official('written', 'Cloture on the nomination not invoked in Senate by Yea-Nay Vote. 47 - 53.'),
  official('written', 'Upon reconsideration, cloture invoked in Senate by Yea-Nay Vote. 53 - 44.'),
  official('written', 'Cloture motion on the nomination presented in Senate.'),
  official('ticket', 'By unanimous consent agreement, vote 12/2/2026.'),
  official('written', 'By unanimous consent agreement, debate and vote 12/2/2026.'),
  official('ticket', 'Motion by Senator Thune to reconsider tabled in Senate by Yea-Nay Vote. 52 - 47.'),
  official('written', 'Motion by Senator J. Thune to table the motion to reconsider agreed to in Senate by Voice Vote.'),
  official('written', 'Motion to proceed to executive session to consideration of nomination agreed to in Senate by Yea-Nay Vote. 52 - 47. Record Vote Number: 5.'),
  official('written', 'Motion to discharge rejected by the Senate by Yea-Nay Vote. 49 - 50.'),
  official('ticket', 'Committee requested information was received.'),
  official('written', 'Considered by Senate.'),

  // No rule fits: word for word.
  official('ticket', 'Committee on the Judiciary discharged by Unanimous Consent.'),
  official('written', 'Motion to reconsider the vote by which the nomination was confirmed agreed to in Senate by Voice Vote.'),
  official('written', 'Motion by Senator Schumer to recommit the nomination to the Committee on Finance agreed to.'),
  official('written', 'Nomination rejected by the Senate by Yea-Nay Vote. 49 - 50.'),
  official('written', 'Received in the Senate and referred to the Committee on Foreign Relations, then to the Committee on Finance for a period of 30 days.'),
  official('written', 'Received in the Senate and referred jointly to the Committee on Finance and the Committee on the Budget.'),
  official('written', 'Referred to the Committee on Finance as requested by Senator Wyden for a period of 30 days.'),
  official('written', 'Committee on Armed Services. Ordered to be reported adversely.'),
  official('written', 'Committee on the Judiciary. Ordered to be reported without recommendation.'),
  official('written', 'Committee on the Judiciary. Ordered to be reported favorably, then referred to the Committee on Finance.'),
  official('written', 'Subcommittee on Readiness. Hearings held.'),
  official('written', 'Confirmed by the Senate by Voice Vote, then the vote was vitiated.'),
  official('written', 'Placed on Senate Executive Calendar. Calendar No. 3. Then recommitted.'),
];

/** A whole history, newest first as the API lists it, with the status it gives when read in 2026. */
export type NominationHistory = { name: string; actions: { actionDate: string; text: string }[]; status: string };

export const PN1272_16 = [
  { actionDate: '2026-12-10', text: 'Confirmed by the Senate by Yea-Nay Vote. 51 - 46. Record Vote Number: 301.' },
  { actionDate: '2026-12-08', text: 'Cloture invoked by Yea-Nay Vote. 53 - 44. Record Vote Number: 297.' },
  { actionDate: '2026-09-14', text: 'Received in the Senate and referred to the Committee on the Judiciary.' },
];

export const PN11_22 = [
  { actionDate: '2025-02-06', text: 'Motion by Senator Thune to reconsider tabled in Senate by Yea-Nay Vote. 52 - 47.' },
  { actionDate: '2025-02-06', text: 'Confirmed by the Senate by Yea-Nay Vote. 53 - 47.' },
  { actionDate: '2025-01-30', text: 'Placed on Senate Executive Calendar. Calendar No. 1.' },
  { actionDate: '2025-01-20', text: 'Received in the Senate and referred to the Committee on the Budget.' },
];
