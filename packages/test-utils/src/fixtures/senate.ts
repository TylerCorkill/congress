import type { RollCall, SenateVoteList, SenateVoteListItem, VoteMember } from '@congress/core/votes';

// Senate fixtures (apps/web/app/api/vote/senate and votes/senate, apps/web/lib/server/senate.ts):
// a roll call with its members, and a session's vote list. Also a House-shaped RollCall.

export const voteMember = (over: Partial<VoteMember> = {}): VoteMember => ({
  name: 'Wyden',
  lastName: 'Wyden',
  party: 'D',
  state: 'OR',
  vote: 'Yes',
  lisId: 'S247',
  bioguideId: 'W000779',
  ...over,
});

export const rollCall = (over: Partial<RollCall> = {}): RollCall => ({
  chamber: 'Senate',
  congress: 119,
  session: 1,
  roll: 372,
  question: 'On the Nomination',
  description: 'Confirmation: Jane Roe, of Ohio, to be a Judge',
  result: 'Nomination Confirmed',
  date: '2025-07-15',
  source: 'https://www.senate.gov/legislative/LIS/roll_call_votes/vote1191/vote_119_1_00372.xml',
  document: 'PN 100',
  documentTitle: 'Jane Roe, of Ohio, to be a Judge',
  majority: '1/2',
  questionShort: 'On the Nomination',
  resultShort: 'Nomination Confirmed',
  members: [
    voteMember(),
    voteMember({ name: 'Cornyn', lastName: 'Cornyn', party: 'R', state: 'TX', vote: 'Yes', lisId: 'S287', bioguideId: 'C001056' }),
    voteMember({ name: 'Paul', lastName: 'Paul', party: 'R', state: 'KY', vote: 'No', lisId: 'S348', bioguideId: 'P000603' }),
    voteMember({ name: 'Sanders', lastName: 'Sanders', party: 'I', state: 'VT', vote: 'Present', lisId: 'S313', bioguideId: 'S000033' }),
    voteMember({ name: 'Warren', lastName: 'Warren', party: 'D', state: 'MA', vote: 'Not Voting', lisId: 'S366', bioguideId: 'W000817' }),
  ],
  ...over,
});

/** A House roll call: no document, title or majority; members without LIS ids. */
export const rollCallSparse = (over: Partial<RollCall> = {}): RollCall => ({
  chamber: 'House',
  congress: 119,
  session: 1,
  roll: 1,
  question: '',
  description: '',
  result: '',
  date: '',
  source: '',
  members: [],
  ...over,
});

// [party, yes, no, not voting] as members.
const tally = (rows: [string, number, number, number][]) =>
  rows.flatMap(([party, ...counts]) =>
    counts.flatMap((n, i) =>
      Array.from({ length: n }, (_, k) => {
        const lastName = `${party}${i}-${k}`;
        return voteMember({ name: lastName, lastName, party, vote: (['Yes', 'No', 'Not Voting'] as const)[i], lisId: lastName, bioguideId: undefined });
      }),
    ),
  );

/** Senate vote 301 of 2026: the confirmation of PN1272-16, 51 to 46. */
export const senateVote301 = (over: Partial<RollCall> = {}): RollCall =>
  rollCall({
    session: 2,
    roll: 301,
    question: 'On the Nomination PN1272-16',
    description: 'Confirmation: Zachary Paul West, of Oklahoma, to be U.S. District Judge for the Eastern District of Oklahoma',
    result: 'Nomination Confirmed (51-46)',
    date: 'December 10, 2026,  11:50 AM',
    document: 'PN1272-16',
    documentTitle: 'Zachary Paul West, of Oklahoma, to be United States District Judge for the Eastern District of Oklahoma',
    members: tally([['R', 51, 0, 2], ['D', 0, 44, 1], ['I', 0, 2, 0]]),
    ...over,
  });

export const senateVoteListItem = (over: Partial<SenateVoteListItem> = {}): SenateVoteListItem => ({
  roll: 372,
  date: '2025-07-15',
  issue: 'PN100',
  question: 'On the Nomination',
  result: 'Confirmed',
  title: 'Jane Roe, of Ohio, to be a Judge',
  yeas: 52,
  nays: 46,
  ...over,
});

export const senateVoteList = (over: Partial<SenateVoteList> = {}): SenateVoteList => ({
  chamber: 'Senate',
  congress: 119,
  session: 1,
  source: 'https://www.senate.gov/legislative/LIS/roll_call_lists/vote_menu_119_1.xml',
  votes: [
    senateVoteListItem(),
    senateVoteListItem({ roll: 371, date: '2025-07-14', issue: 'H.R. 1', question: 'On Passage of the Bill', result: 'Agreed to', title: 'One Big Beautiful Bill Act', yeas: 51, nays: 50 }),
  ],
  ...over,
});

export const senateVoteListEmpty = (over: Partial<SenateVoteList> = {}): SenateVoteList => senateVoteList({ votes: [], ...over });

/** The shape of House vote 355 of 2026: 431 members, 376 yes, 43 no, 12 not voting. */
export const houseVote355Members = (): VoteMember[] =>
  (
    [
      ['R', 168, 43, 6],
      ['D', 207, 0, 6],
      ['I', 1, 0, 0],
    ] as const
  ).flatMap(([party, ...counts]) =>
    counts.flatMap((n, i) =>
      Array.from({ length: n }, (_, k) => {
        const lastName = `${party}${i}-${String(k).padStart(3, '0')}`;
        return voteMember({ name: `Pat ${lastName}`, lastName, party, state: k % 2 ? 'TX' : 'CA', vote: (['Yes', 'No', 'Not Voting'] as const)[i], lisId: undefined, bioguideId: lastName });
      }),
    ),
  );

/** The real Senate roll calls of December 7 to 11, 2026 (2nd session), from senate.gov's vote menu. */
export const decemberWeekSenateVotes: SenateVoteListItem[] = [
  { roll: 306, date: '2026-12-11', issue: 'PN1478', question: 'On the Cloture Motion', result: 'Agreed to', yeas: 51, nays: 41, title: 'Motion to Invoke Cloture: James Cody Hiland to be U.S. Circuit Judge for the Eighth Circuit' },
  { roll: 305, date: '2026-12-11', issue: 'H.R. 1520', question: 'On the Motion', result: 'Agreed to', yeas: 82, nays: 14, title: 'Motion to Concur in the House Amendment to the Senate Amendment to H.R. 1520; A bill to prohibit discrimination on the basis of mental or physical disability in cases of organ transplants.' },
  { roll: 304, date: '2026-12-11', issue: 'H.R. 1520', question: 'On the Motion', result: 'Agreed to', yeas: 70, nays: 25, title: 'Motion to Waive: All Applicable Budgetary Discipline Re: H.R. 1520; A bill to prohibit discrimination on the basis of mental or physical disability in cases of organ transplants.' },
  { roll: 303, date: '2026-12-11', issue: 'H.R. 1520', question: 'On the Cloture Motion', result: 'Agreed to', yeas: 85, nays: 14, title: 'Motion to Invoke Cloture: Motion to Concur in the House Amendment to the Senate Amendment to H.R. 1520; A bill to prohibit discrimination on the basis of mental or physical disability in cases of organ transplants.' },
  { roll: 302, date: '2026-12-10', issue: 'S.Res. 932', question: 'On the Motion to Discharge', result: 'Rejected', yeas: 46, nays: 50, title: "Motion to Discharge S.Res. 932 from the Committee on Foreign Relations; A resolution requesting information on Venezuela's human rights practices pursuant to section 502B(c) of the Foreign Assistance Act of 1961." },
  { roll: 301, date: '2026-12-10', issue: 'PN1272-16', question: 'On the Nomination', result: 'Confirmed', yeas: 51, nays: 46, title: 'Confirmation: Zachary Paul West, of Oklahoma, to be U.S. District Judge for the Eastern District of Oklahoma' },
  { roll: 300, date: '2026-12-09', issue: 'H.R. 2913', question: 'On Cloture on the Motion to Proceed', result: 'Rejected', yeas: 45, nays: 50, title: 'Motion to Invoke Cloture on the Motion to Proceed to H.R. 2913; A bill to authorize support for Ukraine, and for other purposes.' },
  { roll: 299, date: '2026-12-09', issue: 'S.Con.Res. 40', question: 'On the Motion to Proceed', result: 'Rejected', yeas: 40, nays: 58, title: 'Motion to Proceed to S.Con.Res. 40; A concurrent resolution setting forth the congressional budget for the United States Government for fiscal year 2027 and setting forth the appropriate budgetary levels for fiscal years 2028 through 2036.' },
  { roll: 298, date: '2026-12-08', issue: 'S.J.Res. 221', question: 'On the Motion to Proceed', result: 'Rejected', yeas: 49, nays: 50, title: 'Motion to Proceed to S.J.Res. 221; A joint resolution providing for congressional disapproval of the agreement for civilian nuclear cooperation between the United States and the Kingdom of Saudi Arabia pursuant to section 123 of the Atomic Energy Act of 1954.' },
  { roll: 297, date: '2026-12-08', issue: 'PN1272-16', question: 'On the Cloture Motion', result: 'Agreed to', yeas: 53, nays: 44, title: 'Motion to Invoke Cloture: Zachary Paul West to be U.S. District Judge for the Eastern District of Oklahoma' },
  { roll: 296, date: '2026-12-08', issue: 'PN1272-11', question: 'On the Nomination', result: 'Confirmed', yeas: 53, nays: 43, title: 'Confirmation: Trevor Scott Pemberton, of Oklahoma, to be U.S. District Judge for the Northern District of Oklahoma' },
  { roll: 295, date: '2026-12-08', issue: 'PN1272-11', question: 'On the Cloture Motion', result: 'Agreed to', yeas: 53, nays: 46, title: 'Motion to Invoke Cloture: Trevor Scott Pemberton to be U.S. District Judge for the Northern District of Oklahoma' },
  { roll: 294, date: '2026-12-07', issue: 'S.Res. 979', question: 'On the Resolution', result: 'Agreed to', yeas: 51, nays: 43, title: 'S.Res. 979; An executive resolution authorizing the en bloc consideration in Executive Session of certain nominations on the Executive Calendar.' },
];
