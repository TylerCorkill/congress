import type { HouseVoteMembers } from '@congress/api/generated';
import { describe, expect, it } from 'vitest';
import { congressFixture } from './testing/fixtures';
import {
  VOTE_LABEL, crossedSet, houseRollCall, houseShares, houseVoteRow, measureHref, normName, normalizeVote, partyTotalsOf, senateVoteRow, tallyByParty,
  totalsTiles, voteKey, voteOutcome, withBioguide, type RollCall, type VoteMember,
} from './votes';

const house32 = () => congressFixture<{ houseRollCallVoteMemberVotes: HouseVoteMembers }>('house-vote/118/2/32/members').houseRollCallVoteMemberVotes;
const detail32 = () => congressFixture<{ houseRollCallVote: Parameters<typeof houseVoteRow>[1] }>('house-vote/118/2/32').houseRollCallVote;

const member = (party: string, vote: VoteMember['vote'], name = `${party} ${vote}`, state = 'OR'): VoteMember => ({ name, party, state, vote });

describe('houseRollCall', () => {
  it('maps a recorded House roll call to the shared shape', () => {
    const rc = houseRollCall(house32());
    expect({ ...rc, members: rc.members.length }).toEqual({
      chamber: 'House', congress: 118, session: 2, roll: 32,
      question: 'On Motion to Suspend the Rules and Pass, as Amended', description: '2/3 Yea-And-Nay', result: 'Passed',
      date: '2024-02-05T18:56:00-05:00', source: 'https://clerk.house.gov/evs/2024/roll032.xml', members: 430,
    });
    expect(rc.members[0]).toEqual({ bioguideId: 'A000055', name: 'Robert Aderholt', party: 'R', state: 'AL', vote: 'Yes' });
    const t = tallyByParty(rc);
    expect(t.all).toEqual({ Yes: 350, No: 58, Present: 0, 'Not Voting': 22 });
    expect(t.R.No).toBe(58);
  });

  it('fills in missing fields', () => {
    expect(houseRollCall({} as HouseVoteMembers)).toEqual({
      chamber: 'House', congress: 0, session: 0, roll: 0, question: '', description: '', result: '', date: '', source: '', members: [],
    });
    expect(houseRollCall({ results: [{ lastName: 'Solo' }] } as HouseVoteMembers).members[0]).toEqual({
      bioguideId: undefined, name: 'Solo', party: '', state: '', vote: 'Not Voting',
    });
  });
});

describe('normalizeVote', () => {
  it('reads both chambers', () => {
    expect(['Yea', 'aye', 'Nay', 'NO', 'Present', 'Present, Giving Live Pair', 'Not Voting', undefined].map(normalizeVote)).toEqual([
      'Yes', 'Yes', 'No', 'No', 'Present', 'Present', 'Not Voting', 'Not Voting',
    ]);
  });
});

describe('vote rows', () => {
  it('keys rows by chamber, session and roll', () => {
    expect(voteKey({ chamber: 'House', session: 2, roll: 32 })).toBe('H2-32');
  });

  it.each([
    ['Passed', 'passed'], ['Agreed to', 'passed'], ['Nomination Confirmed', 'passed'], ['Cloture Motion Agreed to', 'passed'],
    ['Veto Overridden', 'passed'], ['Failed', 'failed'], ['Cloture Motion Rejected', 'failed'], ['Not Agreed to', 'failed'],
    ['Veto Sustained', 'failed'], ['Guilty', 'passed'], ['Not Guilty', 'failed'], ['Point of Order Not Well Taken', 'failed'],
    ['Quorum present', 'other'], [undefined, 'other'],
  ] as const)('voteOutcome(%j) is %s', (r, out) => {
    expect(voteOutcome(r)).toBe(out);
  });

  it('makes Senate rows', () => {
    expect(senateVoteRow(118, 2, { roll: 5, date: '2024-01-02', issue: 'S. 1', question: 'On Passage', result: 'Passed', title: 'A bill', yeas: 60, nays: 40 })).toEqual({
      chamber: 'Senate', congress: 118, session: 2, roll: 5, date: '2024-01-02', question: 'On Passage', issue: 'S. 1', title: 'A bill', result: 'Passed', yes: 60, no: 40,
    });
  });

  it('makes House rows from the list, then the detail', () => {
    const d = detail32()!;
    const listItem = { congress: 118, sessionNumber: 2, rollCallNumber: 32, startDate: d.startDate, result: 'Passed', voteType: d.voteType, legislationType: 'HR', legislationNumber: '2882' };
    expect(houseVoteRow(listItem)).toEqual({
      chamber: 'House', congress: 118, session: 2, roll: 32, date: '2024-02-05', question: '', issue: 'HR 2882', leg: ['HR', '2882'], title: '',
      kind: '2/3 Yea-And-Nay', result: 'Passed', yes: undefined, no: undefined,
    });
    expect(houseVoteRow(listItem, d)).toMatchObject({ question: 'On Motion to Suspend the Rules and Pass, as Amended', yes: 350, no: 58 });
    expect(houseVoteRow({}, { result: 'Failed', votePartyTotal: [{}] })).toMatchObject({ congress: 0, session: 0, roll: 0, date: '', issue: '', leg: undefined, result: 'Failed', yes: 0, no: 0 });
    expect(houseVoteRow({ legislationType: 'HRES' }, null)).toMatchObject({ issue: 'HRES', leg: ['HRES', ''] });
  });

  it('computes party Yea shares', () => {
    const s = houseShares(detail32()!.votePartyTotal);
    expect(s.d).toBe(1);
    expect(s.r).toBeCloseTo(148 / 206);
    expect(houseShares(undefined)).toEqual({ D: undefined, R: undefined, d: null, r: null });
    expect(houseShares([{ voteParty: 'D' }, { voteParty: 'R', yeaTotal: 0, nayTotal: 3 }])).toMatchObject({ d: null, r: 0 });
  });
});

describe('measureHref', () => {
  it('links the measure a roll call was on', () => {
    expect(measureHref({ congress: 118, issue: 'HR 2882', leg: ['HR', '2882'] })).toBe('/bill/118/hr/2882');
    expect(measureHref({ congress: 118, issue: 'PN 123-4' })).toBe('/nomination/118/123-4');
    expect(measureHref({ congress: 118, issue: 'pn12' })).toBe('/nomination/118/12');
    expect(measureHref({ congress: 118, issue: 'H.R. 3684' })).toBe('/bill/118/hr/3684');
    expect(measureHref({ congress: 118, issue: 'S.Amdt. 5' })).toBe('/amendment/118/samdt/5');
    expect(measureHref({ congress: 118, issue: 'Treaty Doc. 1' })).toBeNull();
    expect(measureHref({ congress: 118, issue: '' })).toBeNull();
  });
});

describe('totals', () => {
  const members = [
    member('D', 'Yes'), member('D', 'Yes'), member('D', 'No', 'Crosser D'),
    member('R', 'No'), member('R', 'No'), member('R', 'Yes', 'Crosser R'), member('R', 'Present'),
    member('I', 'Yes'), member('I', 'No'), member('Independent', 'Not Voting'),
  ];

  it('totals each party, D, I, R', () => {
    expect(partyTotalsOf(members)).toEqual([
      { party: 'D', yes: 2, no: 1, present: 0, nv: 0 },
      { party: 'I', yes: 1, no: 1, present: 0, nv: 1 },
      { party: 'R', yes: 1, no: 2, present: 1, nv: 0 },
    ]);
    expect(partyTotalsOf([])).toEqual([]);
  });

  it('makes tiles, Present only when someone was', () => {
    expect(totalsTiles(partyTotalsOf(members))).toEqual([
      { n: 4, label: 'Yea', tone: 'yes' }, { n: 4, label: 'Nay', tone: 'no' }, { n: 1, label: 'Present', tone: 'muted' }, { n: 1, label: 'Not voting', tone: 'muted' },
    ]);
    expect(totalsTiles([]).map((t) => t.label)).toEqual(['Yea', 'Nay', 'Not voting']);
    expect(VOTE_LABEL['Not Voting']).toBe('Not voting');
  });

  it('finds who crossed their party (no majority on a tie)', () => {
    expect([...crossedSet(members)].map((m) => m.name)).toEqual(['Crosser D', 'Crosser R']);
  });
});

describe('Senate Bioguide IDs', () => {
  it('folds names', () => {
    expect(normName("Cortez Masto, Catherine-Ñoño O'Neil")).toBe('cortezmastocatherinenonooneil');
  });

  it('matches senators by state and last name', () => {
    const rc: RollCall = {
      chamber: 'Senate', congress: 118, session: 2, roll: 1, question: '', description: '', result: '', date: '', source: '',
      members: [
        member('D', 'Yes', 'Catherine Cortez Masto', 'NV'),
        member('D', 'Yes', 'Ron Wyden', 'OR'),
        member('R', 'No', 'Has Id', 'TX'),
        member('R', 'No', 'Nobody Known', 'TX'),
      ],
    };
    rc.members[2].bioguideId = 'KEEP';
    const ids = new Map([['NV|cortezmasto', 'C001113'], ['OR|wyden', 'W000779']]);
    expect(withBioguide(rc, ids).members.map((m) => m.bioguideId)).toEqual(['C001113', 'W000779', 'KEEP', undefined]);
    expect(withBioguide(rc, new Map())).toBe(rc);
    // A one-word name tries the whole name.
    expect(withBioguide({ ...rc, members: [member('R', 'No', 'Mononym', 'UT')] }, new Map([['UT|mononym', 'M1']])).members[0].bioguideId).toBe('M1');
  });
});
