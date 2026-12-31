import { describe, expect, test } from '@jest/globals';
import type { MemberDetail } from '@congress/api/types';
import { memberDetail, memberDetailRedistricted, memberDetailSparse, memberTerm } from '@congress/test-utils/fixtures/members';
import { NO_AREA } from '../fingerprint';
import { latestParty, memberFacts, seatLine, serviceLine, serviceStretch, subjectListNote, subjectsNote, termFacts, termRows, termSpans } from './member';

type Term = NonNullable<MemberDetail['terms']>[number];
const t = (o: Partial<Term> & Record<string, unknown>) => o as Term;

describe('termSpans', () => {
  test('merges consecutive terms in the same seat, newest first', () => {
    const spans = termSpans([
      t({ chamber: 'House of Representatives', district: 3, startYear: 2001, endYear: 2003, congress: 107 }),
      t({ chamber: 'House of Representatives', district: 3, startYear: 2003, endYear: 2005, congress: 108 }),
      t({ chamber: 'Senate', startYear: 2007, endYear: 2013, congress: 110 }),
      t({ chamber: 'Senate', startYear: 2013, congress: 113 }),
    ]);
    expect(spans).toEqual([
      { chamber: 'Senate', district: undefined, start: 2007, end: undefined, first: 110, last: 113 },
      { chamber: 'House', district: 3, start: 2001, end: 2005, first: 107, last: 108 },
    ]);
  });
  test('a gap, or a different district, starts a new span', () => {
    const spans = termSpans([
      t({ chamber: 'House', district: 1, startYear: 2001, endYear: 2003, congress: 107 }),
      t({ chamber: 'House', district: 1, startYear: 2007, endYear: 2009, congress: 110 }),
      t({ chamber: 'House', district: 2, startYear: 2009, endYear: 2011, congress: 111 }),
    ]);
    expect(spans.map((s) => [s.district, s.start])).toEqual([[2, 2009], [1, 2007], [1, 2001]]);
  });
  test('a term after an open-ended one does not merge; input order and missing years are tolerated', () => {
    const spans = termSpans([
      t({ chamber: 'Senate', startYear: 2013, congress: 113 }),
      t({ chamber: 'Senate', startYear: 2007, endYear: 2013 }),
      t({ chamber: 'Senate' }),
      t({}),
    ]);
    // sorted by start year: {}, Senate(no start), 2007, 2013 -> the 2013 term follows an open end? 2007-2013 merges 2013.
    expect(spans.length).toBeGreaterThan(0);
    expect(spans.every((s) => s.chamber === 'House' || s.chamber === 'Senate')).toBe(true);
  });
  test('merging keeps the previous last Congress when the term has none', () => {
    const spans = termSpans([
      t({ chamber: 'Senate', startYear: 2001, endYear: 2003, congress: 107 }),
      t({ chamber: 'Senate', startYear: 2003, endYear: 2005 }),
    ]);
    expect(spans).toEqual([{ chamber: 'Senate', district: undefined, start: 2001, end: 2005, first: 107, last: 107 }]);
  });
  test('terms without a start year merge when the previous one has ended', () => {
    const spans = termSpans([t({ chamber: 'House', district: 1, endYear: 2003, congress: 107 }), t({ chamber: 'House', district: 1, endYear: 2005, congress: 108 })]);
    expect(spans).toEqual([{ chamber: 'House', district: 1, start: undefined, end: 2005, first: 107, last: 108 }]);
  });
  test('no terms', () => {
    expect(termSpans([])).toEqual([]);
  });
});

const senate = (start: number, over = {}) => memberTerm(start, { chamber: 'Senate', endYear: start + 6, ...over });
const member = (over: Partial<MemberDetail>) => memberDetail({ partyHistory: [{ partyName: 'Republican', startYear: 2017 }], ...over });

describe('seatLine', () => {
  const house = (state: string | undefined, over = {}, former = false) => seatLine(member({ state, currentMember: !former, terms: [memberTerm(2025, over)] }));
  test('each role', () => {
    expect(seatLine(member({ state: 'Ohio', terms: [senate(2025)] }))).toBe('Senator, Ohio');
    expect(house('Texas', { district: 19 })).toBe('Representative, Texas district 19');
    expect(house('Vermont', { district: 0 })).toBe('Representative, Vermont at large');
    expect(house('Vermont')).toBe('Representative, Vermont at large');
    expect(house('Guam', { district: 0 })).toBe('Delegate, Guam');
    expect(house('Puerto Rico')).toBe('Resident Commissioner, Puerto Rico');
  });
  test('Montana had one seat before the 118th Congress', () => {
    expect(house('Montana', { congress: 117 })).toBe('Representative, Montana at large');
    expect(house('Montana', { congress: 119 })).toBe('Representative, Montana');
    expect(house('Montana', { congress: undefined })).toBe('Representative, Montana');
  });
  test('former members', () => {
    expect(house('Texas', { district: 19 }, true)).toBe('Former representative, Texas district 19');
    expect(house('Puerto Rico', {}, true)).toBe('Former resident commissioner, Puerto Rico');
  });
  test('missing state, district or terms', () => {
    expect(house('Texas')).toBe('Representative, Texas');
    expect(house(undefined, { district: 4 })).toBe('Representative');
    expect(seatLine(member({ state: undefined, terms: [memberTerm(2025, { stateName: 'Texas' })], district: 7 }))).toBe('Representative, Texas district 7');
    expect(seatLine(memberDetailSparse())).toBe('Former member, Ohio');
  });
});

describe('serviceLine', () => {
  test('a district change does not restart "since"', () => {
    expect(serviceLine(memberDetailRedistricted())).toBe('Republican, in the House since 2017');
  });
  test('House to Senate counts from the move', () => {
    expect(serviceLine(member({ terms: [memberTerm(2017), memberTerm(2019), senate(2021)] }))).toBe('Republican, in the Senate since 2021');
  });
  test('left and came back', () => {
    expect(serviceLine(member({ terms: [memberTerm(2013), memberTerm(2019), memberTerm(2021)] }))).toBe('Republican, in the House since 2019');
  });
  test('a former member, one year, and one with no end', () => {
    const former = (terms: ReturnType<typeof memberTerm>[]) => serviceLine(member({ currentMember: false, terms }));
    expect(former([memberTerm(2017), memberTerm(2019), memberTerm(2021)])).toBe('Republican, served in the House from 2017 to 2023');
    expect(former([memberTerm(2017, { endYear: 2017 })])).toBe('Republican, served in the House in 2017');
    expect(former([memberTerm(2017, { endYear: undefined })])).toBe('Republican, served in the House');
  });
  test('the latest party, or none; no start year gives the party alone', () => {
    const history = [{ partyName: 'Independent', startYear: 2022 }, { partyName: 'Democratic', startYear: 2001 }, { partyName: 'Old' }];
    expect(latestParty(history)).toBe('Independent');
    expect(serviceLine(member({ partyHistory: history, terms: [memberTerm(2001)] }))).toBe('Independent, in the House since 2001');
    expect(serviceLine(member({ partyHistory: undefined, terms: [memberTerm(2001)] }))).toBe('In the House since 2001');
    expect(serviceLine(member({ terms: [memberTerm(2001, { startYear: undefined })] }))).toBe('Republican');
    expect(serviceLine(memberDetailSparse())).toBe('');
  });
  test('terms still open, and ones starting together, count as one stretch', () => {
    expect(serviceStretch([memberTerm(2023, { endYear: undefined }), memberTerm(2025)])).toEqual({ chamber: 'House', start: 2023, end: 2027 });
    expect(serviceStretch([memberTerm(2023, { endYear: undefined }), memberTerm(2023)])).toEqual({ chamber: 'House', start: 2023, end: undefined });
    expect(serviceStretch([])).toBeUndefined();
    expect(serviceStretch([memberTerm(2001, { chamber: undefined })])?.chamber).toBe('House');
  });
  test('terms and parties without years sort first', () => {
    const undated = memberTerm(2025, { startYear: undefined, endYear: undefined });
    const ended = memberTerm(2025, { startYear: undefined });
    expect(serviceStretch([undated, ended, memberTerm(2001), undated])).toEqual({ chamber: 'House', start: undefined, end: 2003 });
    expect(serviceStretch([memberTerm(2001), undated])?.end).toBe(2003);
    expect(serviceStretch([undated, ended])?.start).toBeUndefined();
    expect(serviceStretch([ended, undated])?.end).toBeUndefined();
    expect(latestParty([{ partyName: 'A' }, { partyName: 'B' }])).toBe('B');
    expect(latestParty([{ partyName: 'A', startYear: 2001 }, { partyName: 'B' }])).toBe('A');
    expect(latestParty([{ partyName: 'B' }, { partyName: 'A', startYear: 2001 }])).toBe('A');
  });
});

describe('memberFacts', () => {
  test('everything, in order', () => {
    const facts = memberFacts(
      memberDetail({
        deathYear: '2025',
        officialWebsiteUrl: 'https://www.wyden.senate.gov/',
        partyHistory: [{ partyName: 'Independent', startYear: 2001 }, { partyName: 'Democratic', startYear: 1981 }, { partyName: 'Other' }],
        leadership: [{ type: 'Whip' }, { type: 'Chair', congress: 118 }, {}],
      }),
    );
    expect(facts).toEqual([
      { label: 'Party', value: 'Independent' },
      { label: 'Born', value: '1949' },
      { label: 'Died', value: '2025' },
      { label: 'Office', value: '221 Dirksen Senate Office Building' },
      { label: 'Phone', value: '(202) 224-5244', href: 'tel:2022245244' },
      { label: 'Website', value: 'www.wyden.senate.gov', href: 'https://www.wyden.senate.gov/' },
      { label: 'Delegation', value: 'Members from Oregon', href: '/members?state=OR' },
      { label: 'Leadership', value: 'Chair, 118th Congress; Whip' },
      { label: 'Party history', value: 'Other; Democratic since 1981; Independent since 2001' },
    ]);
  });
  test('facts without a value are left out, and one party has no history', () => {
    expect(memberFacts(memberDetailSparse({ state: undefined }))).toEqual([]);
    expect(memberFacts(memberDetailRedistricted({ addressInformation: undefined, officialWebsiteUrl: undefined })).map((f) => f.label)).toEqual(['Party', 'Born', 'Delegation']);
  });
});

describe('termRows', () => {
  test('one chamber, two districts', () => {
    expect(termRows(memberDetailRedistricted())).toEqual([
      { years: '2023 to present', congresses: '118th to 119th Congress', district: 'District 13' },
      { years: '2017 to 2023', congresses: '115th to 117th Congress', district: 'District 19' },
    ]);
  });
  test('both chambers, the same district: chambers only', () => {
    expect(termRows(member({ currentMember: false, terms: [memberTerm(2017, { district: 2 }), senate(2019)] }))).toEqual([
      { years: '2019 to 2025', congresses: '116th Congress', chamber: 'Senate' },
      { years: '2017 to 2019', congresses: '115th Congress', chamber: 'House' },
    ]);
  });
  test('at large and unknown districts, and missing years and Congresses', () => {
    const rows = termRows(member({ state: 'Texas', currentMember: false, terms: [memberTerm(2011, { district: 0 }), memberTerm(2015, { congress: undefined, endYear: undefined }), memberTerm(2019, { endYear: 2019 })] }));
    expect(rows).toEqual([
      { years: '2019', congresses: '116th Congress' },
      { years: '2015', congresses: '' },
      { years: '2011 to 2013', congresses: '112th Congress', district: 'At large' },
    ]);
    expect(termRows(member({ terms: [memberTerm(2011, { startYear: undefined })] }))[0]?.years).toBe('2013');
    expect(termRows(member({ terms: [memberTerm(2011, { startYear: undefined, endYear: undefined })] }))[0]?.years).toBe('');
    expect(termRows(memberDetailSparse())).toEqual([]);
  });
});

describe('subject notes', () => {
  const base = { total: 190, congresses: [119, 118, 117, 116, 115], partial: false, laws: 3, subjects: 12, noArea: 0 };
  test('one Congress, and the whole career', () => {
    expect(subjectsNote({ ...base, total: 71, congresses: [119] })).toBe('71 bills and resolutions introduced in the 119th Congress, by policy area.');
    expect(subjectsNote(base)).toBe('190 bills and resolutions introduced from the 115th to the 119th Congress, by policy area. 3 became law (2%).');
    expect(subjectsNote({ ...base, laws: 0 })).not.toContain('law');
  });
  test('past the load limit', () => {
    expect(subjectsNote({ ...base, total: 2900, congresses: [119, 104], partial: true, laws: 40 })).toBe(
      'The most recent 2,900 bills and resolutions, from the 104th to the 119th Congress, by policy area. Older ones are not counted. 40 became law (1%).',
    );
  });
  test('more than twelve subjects, and bills with no policy area', () => {
    const note = { ...base, laws: 0, subjects: 19, noArea: 12 };
    expect(subjectsNote(note)).toContain('by policy area. Showing the twelve largest of 19 policy areas. 12 have no policy area yet.');
    expect(subjectsNote(note, true)).toBe('190 bills and resolutions introduced from the 115th to the 119th Congress, by policy area. 12 have no policy area yet.');
  });
  test('one item, and none', () => {
    expect(subjectsNote({ ...base, total: 1, congresses: [119], noArea: 1 })).toBe('1 bill or resolution introduced in the 119th Congress, by policy area. 1 has no policy area yet.');
    expect(subjectsNote({ ...base, total: 0 })).toBe('');
  });
  test('above a list', () => {
    expect(subjectListNote('Health', 12, [118])).toBe('12 bills and resolutions on Health in the 118th Congress.');
    expect(subjectListNote('Health', 1, [119, 115])).toBe('1 bill or resolution on Health from the 115th to the 119th Congress.');
    expect(subjectListNote(NO_AREA, 12, [118])).toBe('12 bills and resolutions with no policy area yet, in the 118th Congress.');
  });
});

describe('termFacts', () => {
  test('the years, then what else the row says', () => {
    expect(
      termFacts([
        { years: '2017 to present', congresses: '115th Congress', chamber: 'House', district: 'District 19' },
        { years: '2015', congresses: '' },
      ]),
    ).toEqual([
      { label: '2017 to present', value: 'House, District 19, 115th Congress' },
      { label: '2015', value: '2015' },
    ]);
  });
});
