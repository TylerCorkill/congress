// Actions of nominations, treaties and amendments, each with the sentences it should give (CR-118,
// CR-119). Written by reading the
// text against the ticket's table, never by running code.
//
// No API key was available, so most texts are NOT fetched from api.congress.gov. `from` says where
// each one is from: 'ticket' (quoted or worded by the tickets), 'senate.gov' (in the public
// nomination XML, https://www.senate.gov/legislative/LIS/nominations/), or 'written' (made up to
// stand for a wording, to try a rule's edges). Replace 'written' with real ones when a key exists.
//
// 'govinfo' (amendments: the BILLSTATUS bulk files) and 'LoC docs' (the API's own documentation).
//
// `history` is the action's own sentence and `status` the page's sentence if it were the only
// action, read in 2026: a nomination's dated 2026-12-10, the others 2025-07-01. OFFICIAL: the official text, word for word.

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

/** Treaty actions. `status` is SENT when the action leaves it at "Sent to the Senate on ...". */
export const SENT = '(sent)';
/** No sentence: an amendment with this action alone and no dates of its own. */
export const NONE = '(none)';

export type TreatyExample = { from: 'ticket' | 'senate.gov' | 'LoC docs' | 'written'; text: string; history: string; status: string };

const tr = (from: TreatyExample['from'], text: string, history: string, status: string): TreatyExample => ({ from, text, history, status });

export const TREATY_EXAMPLES: TreatyExample[] = [
  tr("senate.gov", "Resolution of advice and consent to ratification agreed to in Senate by Yea-Nay Vote. 95 - 2. Record Vote Number: 172.", "The Senate approved it by a yea-nay vote, 95 to 2.", "The Senate approved it 95 to 2 on July 1, 2025."),
  tr("ticket", "Resolution of advice and consent to ratification agreed to in Senate by Yea-Nay Vote. 91 - 2.", "The Senate approved it by a yea-nay vote, 91 to 2.", "The Senate approved it 91 to 2 on July 1, 2025."),
  tr("written", "Resolution of advice and consent to ratification agreed to in Senate by Division Vote.", "The Senate approved it by division vote.", "The Senate approved it by division vote on July 1, 2025."),
  tr("written", "Resolution of advice and consent to ratification with 2 reservations and 2 declarations agreed to in Senate by Voice Vote.", "The Senate approved it by voice vote, with 2 reservations and 2 declarations.", "The Senate approved it by voice vote on July 1, 2025, with 2 reservations and 2 declarations."),
  tr("senate.gov", "Reported by Senator Menendez, Committee on Foreign Relations with printed Ex. Rept. 118-1 and a resolution of advice and consent to ratification with 2 reservations and 2 declarations. Executive Calendar No. 1.", "The Committee on Foreign Relations reported it.", "The committee reported it on July 1, 2025."),
  tr("written", "Reported by Senator Risch, Committee on Foreign Relations, without printed report.", "The Committee on Foreign Relations reported it.", "The committee reported it on July 1, 2025."),
  tr("LoC docs", "Received in the Senate and referred to the Committee on Foreign Relations by unanimous consent removing the injunction of secrecy.", "Received in the Senate and sent to the Committee on Foreign Relations.", SENT),
  tr("written", "Received in the Senate and referred to the Committee on Foreign Relations.", "Received in the Senate and sent to the Committee on Foreign Relations.", SENT),
  tr("senate.gov", "Cloture invoked in Senate by Yea-Nay Vote. 97 - 2. Record Vote Number: 170.", "Agreed to limit debate, 97 to 2.", SENT),
  tr("senate.gov", "By unanimous consent agreement, debate 6/22/2023.", OFFICIAL, SENT),
  tr("senate.gov", "By unanimous consent agreement, mandatory quorum required under Rule XXII waived.", OFFICIAL, SENT),
  tr("senate.gov", "Cloture motion presented in Senate.", OFFICIAL, SENT),
  tr("senate.gov", "Considered by Senate.", OFFICIAL, SENT),
  tr("senate.gov", "Motion to proceed to executive session to consideration of treaty agreed to in Senate by Voice Vote.", OFFICIAL, SENT),
  tr("senate.gov", "Treaty moved through its parliamentary stages up to and including presentation of the resolution of advice and consent to ratification.", OFFICIAL, SENT),
  tr("written", "By unanimous consent agreement, debate and vote 12/2/2026.", OFFICIAL, SENT),
  tr("written", "Committee on Foreign Relations. Hearings held.", OFFICIAL, SENT),
  tr("written", "Amendment SA 12 agreed to in Senate by Voice Vote.", OFFICIAL, SENT),
  tr("written", "Committee on Foreign Relations. Ordered to be reported favorably.", OFFICIAL, OFFICIAL),
  tr("written", "Resolution of advice and consent to ratification not agreed to in Senate by Yea-Nay Vote. 49 - 48.", OFFICIAL, OFFICIAL),
  tr("written", "Resolution of advice and consent to ratification with 1 declaration not agreed to in Senate by Voice Vote.", OFFICIAL, OFFICIAL),
  tr("written", "Resolution of advice and consent to ratification agreed to in Senate by Voice Vote, then returned.", OFFICIAL, OFFICIAL),
  tr("written", "Returned to the President.", OFFICIAL, OFFICIAL),
  tr("written", "Motion to reconsider the vote by which the resolution of ratification was agreed to in Senate agreed to.", OFFICIAL, OFFICIAL),
  tr("written", "Resolution of advice and consent to ratification failed of passage in Senate by Yea-Nay Vote. 61 - 38.", OFFICIAL, OFFICIAL),
];

/** Amendment actions. govinfo: the public BILLSTATUS bulk files, amendment `number` of that Congress. */
export type AmendmentExample = { from: 'govinfo' | 'written'; type: 'SAMDT' | 'HAMDT'; congress: string; number?: string; text: string; history: string; status: string };

const am = (from: AmendmentExample['from'], type: AmendmentExample['type'], congress: string, number: string | undefined, text: string, history: string, status: string): AmendmentExample => ({ from, type, congress, number, text, history, status });

export const AMENDMENT_EXAMPLES: AmendmentExample[] = [
  am("govinfo", "SAMDT", "119", "2849", "Amendment SA 2849 not agreed to in Senate by Yea-Nay Vote. 45 - 55. Record Vote Number: 369.", "Not agreed to in the Senate by a yea-nay vote, 45 to 55.", "The Senate rejected it 45 to 55 on July 1, 2025."),
  am("govinfo", "SAMDT", "119", "2849", "Senate amendment not agreed to: Amendment SA 2849 not agreed to in Senate by Yea-Nay Vote. 45 - 55. Record Vote Number: 369.", "Not agreed to in the Senate by a yea-nay vote, 45 to 55.", "The Senate rejected it 45 to 55 on July 1, 2025."),
  am("govinfo", "SAMDT", "119", "2849", "Roll call votes on amendments in Senate: Amendment SA 2849 not agreed to in Senate by Yea-Nay Vote. 45 - 55. Record Vote Number: 369.", "Not agreed to in the Senate by a yea-nay vote, 45 to 55.", "The Senate rejected it 45 to 55 on July 1, 2025."),
  am("govinfo", "SAMDT", "119", "2848", "Amendment SA 2848 agreed to in Senate by Yea-Nay Vote. 51 - 50. Record Vote Number: 370.", "Agreed to in the Senate by a yea-nay vote, 51 to 50.", "The Senate agreed to it 51 to 50 on July 1, 2025."),
  am("govinfo", "SAMDT", "119", "2360", "Amendment SA 2360, as amended, agreed to in Senate by Yea-Nay Vote. 51 - 50. Record Vote Number: 371.", "Agreed to in the Senate by a yea-nay vote, 51 to 50.", "The Senate agreed to it 51 to 50 on July 1, 2025."),
  am("govinfo", "SAMDT", "111", "3298", "Amendment SA 3298 agreed to in Senate by Unanimous Consent.", "Agreed to in the Senate by unanimous consent.", "The Senate agreed to it by unanimous consent on July 1, 2025."),
  am("govinfo", "SAMDT", "111", "4146", "Amendment SA 4146 agreed to in Senate by Voice Vote.", "Agreed to in the Senate by voice vote.", "The Senate agreed to it by voice vote on July 1, 2025."),
  am("govinfo", "SAMDT", "114", "130", "Amendment SA 130 not agreed to in Senate by Voice Vote.", "Not agreed to in the Senate by voice vote.", "The Senate rejected it by voice vote on July 1, 2025."),
  am("govinfo", "SAMDT", "111", "3928", "Amendment SA 3928 agreed to in Senate by Voice.", "Agreed to in the Senate by voice vote.", "The Senate agreed to it by voice vote on July 1, 2025."),
  am("govinfo", "SAMDT", "111", "3962", "Amendment SA 3962 agreed to in Senate by Yea-Nay. 63 - 36. Record Vote Number: 141.", "Agreed to in the Senate by a yea-nay vote, 63 to 36.", "The Senate agreed to it 63 to 36 on July 1, 2025."),
  am("govinfo", "SAMDT", "111", "3774", "Amendment SA 3774 as modified agreed to in Senate by Yea-Nay Vote. 61 - 38. Record Vote Number: 147. (text as modified: CR S3675)", "Agreed to in the Senate by a yea-nay vote, 61 to 38.", "The Senate agreed to it 61 to 38 on July 1, 2025."),
  am("govinfo", "SAMDT", "113", "1228", "Amendment SA 1228, under the order of 6/17/2013, not having achieved 60 votes in the affirmative, was not agreed to in Senate by Yea-Nay Vote. 36 - 58. Record Vote Number: 152.", "Not agreed to in the Senate by a yea-nay vote, 36 to 58. It needed 60 votes.", "The Senate rejected it 36 to 58 on July 1, 2025. It needed 60 votes."),
  am("govinfo", "SAMDT", "118", "1347", "Amendment SA 1347, under the order of 10/24/23, having not achieved 60 votes in the affirmative, was not agreed to in Senate by Yea-Nay Vote. 23 - 74. Record Vote Number: 281.", "Not agreed to in the Senate by a yea-nay vote, 23 to 74. It needed 60 votes.", "The Senate rejected it 23 to 74 on July 1, 2025. It needed 60 votes."),
  am("govinfo", "SAMDT", "111", "3183", "Amendment SA 3183 under the order of 12/14/2009, having achieved 60 votes in the affirmative, the amendment was agreed to in Senate by Yea-Nay Vote. 97 - 1. Record Vote Number: 375.", "Agreed to in the Senate by a yea-nay vote, 97 to 1. It needed 60 votes.", "The Senate agreed to it 97 to 1 on July 1, 2025. It needed 60 votes."),
  am("govinfo", "SAMDT", "117", "4983", "Amendment SA 4983, under the order of 3/10/2022, not having achieved 60 votes in the affirmative, not agreed to in Senate by Yea-Nay Vote. 35 - 64. Record Vote Number: 77.", "Not agreed to in the Senate by a yea-nay vote, 35 to 64. It needed 60 votes.", "The Senate rejected it 35 to 64 on July 1, 2025. It needed 60 votes."),
  am("govinfo", "SAMDT", "111", "3277", "Proposed amendment SA 3277 withdrawn in Senate. (consideration: CR S13715-13716)", "Withdrawn.", "Withdrawn on July 1, 2025."),
  am("govinfo", "SAMDT", "111", "3156", "Proposed amendment SA 3156 under the order of 12/15/2009, not having achieved 60 votes in the affirmative, the amendment was withdrawn in Senate. (consideration: CR S13239)", "Withdrawn after falling short of the 60 votes it needed.", "Withdrawn on July 1, 2025 after falling short of the 60 votes it needed."),
  am("govinfo", "SAMDT", "111", "4051", "Proposed amendment SA 4051, pursuant to the order of 5/18/2010, having failed to achieve the required 60 votes for the adoption of the amendment, was withdrawn in Senate. (consideration: CR S3862)", "Withdrawn after falling short of the 60 votes it needed.", "Withdrawn on July 1, 2025 after falling short of the 60 votes it needed."),
  am("govinfo", "SAMDT", "119", "3864", "Proposed amendment SA 3864 to language proposed to be stricken by SA 3748 withdrawn in Senate.", "Withdrawn.", "Withdrawn on July 1, 2025."),
  am("govinfo", "HAMDT", "117", "71", "By unanimous consent, the Cammack amendment was withdrawn. (consideration: CR H3561)", "Withdrawn.", "Withdrawn on July 1, 2025."),
  am("govinfo", "SAMDT", "111", "4020", "Amendment SA 4020 ruled out of order by the chair.", "Ruled out of order.", "Ruled out of order on July 1, 2025."),
  am("govinfo", "SAMDT", "114", "940", "Amendment SA 940, as modified, ruled out of order by the chair.", "Ruled out of order.", "Ruled out of order on July 1, 2025."),
  am("govinfo", "SAMDT", "111", "2786", "The point of order against amendment SA 2786 ruled out of order by the Chair.", OFFICIAL, NONE),
  am("govinfo", "SAMDT", "117", "5194", "Amendment SA 5194, as modified, 4 points of order en bloc that: page 43, lines 3-8, page 1, lines 3-5, and page 547, line 18 through page 548, line 25, violates section 313(b)(1)(A), and page 689, lines 8-16 violates section 313(b)(1)(D) ruled out of order by the chair.", OFFICIAL, OFFICIAL),
  am("govinfo", "SAMDT", "111", "3278", "Motion to table amendment SA 3278 agreed to in Senate by Yea-Nay Vote. 60 - 39. Record Vote Number: 386.", OFFICIAL, "The Senate tabled it 60 to 39 on July 1, 2025, which ended it."),
  am("govinfo", "SAMDT", "118", "1579", "Motion to table amendment SA 1579 agreed to in Senate by Voice Vote.", OFFICIAL, "The Senate tabled it by voice vote on July 1, 2025, which ended it."),
  am("govinfo", "SAMDT", "118", "1373", "Motion to table amendment SA 1373 rejected in Senate by Yea-Nay Vote. 47 - 53. Record Vote Number: 339. (consideration: CR S5912)", OFFICIAL, NONE),
  am("govinfo", "SAMDT", "111", "3282", "SA 3282 fell when SA 3281 fell.", OFFICIAL, OFFICIAL),
  am("govinfo", "SAMDT", "111", "3292", "SA 3292 fell when SA 2878 withdrawn.", OFFICIAL, OFFICIAL),
  am("govinfo", "SAMDT", "111", "3280", "SA 3280 fell when cloture invoked on amendment SA 3276.", OFFICIAL, OFFICIAL),
  am("govinfo", "SAMDT", "114", "944", "Motion to waive all applicable budgetary discipline with respect to amendment SA 944 rejected in Senate by Yea-Nay Vote. 51 - 49. Record Vote Number: 123. (consideration: CR S2007)", OFFICIAL, NONE),
  am("govinfo", "SAMDT", "117", "2137", "Motion to waive all applicable budgetary discipline with respect to amendment SA 2137 agreed to in Senate by Yea-Nay Vote. 64 - 33. Record Vote Number: 311.", OFFICIAL, NONE),
  am("govinfo", "SAMDT", "111", "3276", "Cloture on amendment SA 3276 invoked in Senate by Yea-Nay Vote. 60 - 40. Record Vote Number: 385. (consideration: CR S13646; text: CR S13646)", "Agreed to limit debate, 60 to 40.", NONE),
  am("govinfo", "SAMDT", "111", "3739", "Cloture on amendment SA 3739 not invoked in Senate by Yea-Nay Vote. 57 - 42. Record Vote Number: 158. (consideration: CR S3964; text: CR S3964)", OFFICIAL, NONE),
  am("govinfo", "SAMDT", "111", "3739", "Motion by Senator Reid to reconsider the vote by which cloture was not invoked on amendment SA 3739 (Record vote No. 158) agreed to in Senate by Unanimous Consent. (consideration: CR S4042)", OFFICIAL, NONE),
  am("govinfo", "HAMDT", "115", "192", "On agreeing to the McGovern amendment (A033) Agreed to by recorded vote: 424 - 0 (Roll no. 376).", "Agreed to in the House by a recorded vote, 424 to 0.", "The House agreed to it 424 to 0 on July 1, 2025."),
  am("govinfo", "HAMDT", "118", "243", "On agreeing to the Greene (GA) amendment (A028) Failed by recorded vote: 147 - 276, 2 Present (Roll no. 317).", "Not agreed to in the House by a recorded vote, 147 to 276.", "The House rejected it 147 to 276 on July 1, 2025."),
  am("govinfo", "HAMDT", "115", "197", "On agreeing to the Tenney amendment (A038) Failed by voice vote.", "Not agreed to in the House by voice vote.", "The House rejected it by voice vote on July 1, 2025."),
  am("govinfo", "HAMDT", "115", "196", "On agreeing to the Thornberry amendments (A037) Agreed to by voice vote.", "Agreed to in the House by voice vote.", "The House agreed to it by voice vote on July 1, 2025."),
  am("govinfo", "HAMDT", "117", "14", "On agreeing to the Rules amendment (A001) Agreed to without objection.", "Agreed to in the House without objection.", "The House agreed to it without objection on July 1, 2025."),
  am("govinfo", "HAMDT", "117", "69", "On agreeing to the DeFazio amendments (A004) Failed by the Yeas and Nays: 180 - 226 (Roll no. 202).", "Not agreed to in the House by a yea-nay vote, 180 to 226.", "The House rejected it 180 to 226 on July 1, 2025."),
  am("govinfo", "HAMDT", "117", "74", "Amendment agreed to by House: On agreeing to the Lee (NV) amendment (A009) Agreed to by the Yeas and Nays: 220 - 200 (Roll no. 206).", "Agreed to in the House by a yea-nay vote, 220 to 200.", "The House agreed to it 220 to 200 on July 1, 2025."),
  am("govinfo", "HAMDT", "119", "6", "House amendment considered as adopted: On agreeing to the Rules amendment (A001) Agreed to without objection.", "Agreed to in the House without objection.", "The House agreed to it without objection on July 1, 2025."),
  am("govinfo", "HAMDT", "115", "197", "Amendment failed in Committee of the Whole", OFFICIAL, OFFICIAL),
  am("govinfo", "SAMDT", "116", "1318", "Referred to the Committee on Foreign Relations.", OFFICIAL, OFFICIAL),
  am("govinfo", "SAMDT", "115", "545", "Notwithstanding the passage of H.R. 2810, as amended, amendment SA 545 agreed to in Senate by Unanimous Consent.", OFFICIAL, OFFICIAL),
  am("govinfo", "HAMDT", "118", "235", "Pursuant to the provisions of clause 6(h) of rule XVIII of the rules of the House, the votes of the Delegates and Resident Commissioner were decisive on the previous vote and a separate vote in the House was required.", OFFICIAL, OFFICIAL),
  am("govinfo", "SAMDT", "114", "2", "Amendment SA 2 as amended, considered as original text for purposes of further amendment, agreed to in Senate by Unanimous Consent. (consideration: CR S573)", OFFICIAL, OFFICIAL),
  am("govinfo", "SAMDT", "119", "2849", "Amendment SA 2849 proposed by Senator Klobuchar to Amendment SA 2848. (consideration: CR S4072-4073) To strike a provision relating to delayed implementation of the supplemental nutrition assistance program matching funds requirements.", OFFICIAL, NONE),
  am("govinfo", "SAMDT", "119", "2849", "Senate amendment proposed (on the floor): Amendment SA 2849 proposed by Senator Klobuchar to Amendment SA 2848.", OFFICIAL, NONE),
  am("govinfo", "SAMDT", "119", "2849", "Senate amendment submitted", OFFICIAL, NONE),
  am("govinfo", "SAMDT", "117", "2137", "Point of order that the amendment violates section 306 of the CBA raised in Senate with respect to amendment SA 2137.", OFFICIAL, NONE),
  am("govinfo", "SAMDT", "119", "2848", "Ruling of the Chair that the point of order raised by Senator Schumer that page 1 lines 3-5 of amendment SA 2848 violates section 313(b)(1)(A) of the Congressional Budget Act sustained by the Chair and the text is stricken.", OFFICIAL, NONE),
  am("govinfo", "SAMDT", "117", "2137", "Considered by Senate. (consideration: CR S6034, S6056-6057)", OFFICIAL, NONE),
  am("written", "SAMDT", "119", "1", "Amendment SA 2 agreed to in Senate by Voice Vote.", OFFICIAL, OFFICIAL),
  am("written", "SAMDT", "119", "1", "Amendment SA 12 agreed to in Senate by Voice Vote.", OFFICIAL, OFFICIAL),
  am("written", "SAMDT", "119", "1", "Proposed amendment SA 12 withdrawn in Senate.", OFFICIAL, OFFICIAL),
  am("written", "SAMDT", "119", "1", "Motion to table amendment SA 2 agreed to in Senate by Voice Vote.", OFFICIAL, OFFICIAL),
  am("written", "SAMDT", "119", "1", "Amendment SA 1, under the order of 1/1/2025, not having achieved 60 votes in the affirmative, was agreed to in Senate by Yea-Nay Vote. 59 - 41.", OFFICIAL, OFFICIAL),
  am("written", "SAMDT", "119", "1", "Amendment SA 1, under the order of 1/1/2025, having achieved 60 votes in the affirmative, was not agreed to in Senate by Yea-Nay Vote. 59 - 41.", OFFICIAL, OFFICIAL),
  am("written", "SAMDT", "119", "1", "Amendment SA 1 agreed to in Senate by Voice Vote. Subsequently vitiated.", OFFICIAL, OFFICIAL),
  am("written", "SAMDT", "119", "1", "Motion to reconsider the vote by which amendment SA 1 was agreed to in Senate agreed to.", OFFICIAL, OFFICIAL),
  am("written", "HAMDT", "119", undefined, "On agreeing to the motion to table the Smith amendment (A001) Agreed to by voice vote.", OFFICIAL, OFFICIAL),
  am("written", "HAMDT", "119", undefined, "On agreeing to the Motion to reconsider the Smith amendment (A001) Agreed to by voice vote.", OFFICIAL, OFFICIAL),
  am("written", "HAMDT", "119", undefined, "On agreeing to the amendment to the Smith amendment (A001) Agreed to by voice vote.", OFFICIAL, OFFICIAL),
  am("written", "HAMDT", "119", undefined, "On agreeing to the Smith amendment (A001) Agreed to by voice vote. Vote vacated.", OFFICIAL, OFFICIAL),
];
