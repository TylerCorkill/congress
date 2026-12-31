import { describe, expect, test } from '@jest/globals';
import type { FPItem, FPScope } from './fingerprint';
import {
  builtFrom,
  congressOption,
  fingerprintSections,
  fingerprintSentence,
  fingerprintSummary,
  fingerprintTiles,
  fingerprintTitle,
  independentsNote,
  memberBillsLine,
  outcomeCounts,
  partyLinkLabel,
  sectionWords,
  STAGE_PHRASE,
  stageBars,
  subjectBars,
  type FingerprintTotals,
} from './fingerprintWords';
import type { Stage } from './status';

const scope = (over: Partial<FPScope> = {}): FPScope => ({ party: '', state: '', chamber: '', ...over });
const item = (stage: Stage = 'Introduced', area = 'Health'): FPItem => ({ area, stage, introduced: '2025-01-15' });

describe('fingerprintTitle', () => {
  test.each([
    [{}, 'What this Congress works on', 'What the 118th Congress worked on'],
    [{ chamber: 'senate' as const }, 'What this Congress works on', 'What the 118th Congress worked on'],
    [{ state: 'TX' }, 'What Texas works on', 'What Texas worked on'],
    [{ state: 'DC' }, 'What the District of Columbia works on', 'What the District of Columbia worked on'],
    [{ state: 'VI' }, 'What the Virgin Islands work on', 'What the Virgin Islands worked on'],
    [{ state: 'MP', chamber: 'house' as const }, 'What the Northern Mariana Islands work on', 'What the Northern Mariana Islands worked on'],
    [{ party: 'D' as const }, 'What Democrats work on', 'What Democrats worked on'],
    [{ party: 'I' as const, chamber: 'house' as const }, 'What Independents work on', 'What Independents worked on'],
    [{ state: 'TX', party: 'D' as const }, 'What Texas Democrats work on', 'What Texas Democrats worked on'],
    [{ state: 'VI', party: 'R' as const }, 'What Virgin Islands Republicans work on', 'What Virgin Islands Republicans worked on'],
  ])('%j', (s, now, past) => {
    expect(fingerprintTitle(119, scope(s), 119)).toBe(now);
    expect(fingerprintTitle(118, scope(s), 119)).toBe(past);
  });
});

describe('fingerprintSentence', () => {
  const by = 'Bills and resolutions introduced';
  test.each<[Partial<FPScope>, string]>([
    [{}, 'Every bill and resolution introduced in the 119th Congress, sorted by subject, state and party.'],
    [{ chamber: 'house' }, 'Every bill and resolution introduced in the House in the 119th Congress, sorted by subject, state and party.'],
    [{ chamber: 'senate' }, 'Every bill and resolution introduced in the Senate in the 119th Congress, sorted by subject, state and party.'],
    [{ party: 'D' }, `${by} by Democratic members of the 119th Congress, sorted by subject and state.`],
    [{ party: 'R', chamber: 'senate' }, `${by} in the Senate by Republican members of the 119th Congress, sorted by subject and state.`],
    [{ state: 'TX' }, `${by} by Texas’s senators and representatives in the 119th Congress, sorted by subject and member.`],
    [{ state: 'TX', chamber: 'house' }, `${by} by Texas’s representatives in the 119th Congress, sorted by subject and member.`],
    [{ state: 'TX', chamber: 'senate' }, `${by} by Texas’s senators in the 119th Congress, sorted by subject and member.`],
    [{ state: 'TX', party: 'D' }, `${by} by Texas’s Democratic senators and representatives in the 119th Congress, sorted by subject and member.`],
    [{ state: 'TX', party: 'R', chamber: 'senate' }, `${by} by Texas’s Republican senators in the 119th Congress, sorted by subject and member.`],
    [{ state: 'DC' }, `${by} by the District of Columbia’s delegate in the 119th Congress, sorted by subject and member.`],
    [{ state: 'VI', party: 'D' }, `${by} by the Virgin Islands’ Democratic delegate in the 119th Congress, sorted by subject and member.`],
    [{ state: 'PR', chamber: 'house' }, `${by} by Puerto Rico’s delegate in the 119th Congress, sorted by subject and member.`],
    [{ state: 'GU', chamber: 'senate' }, 'Guam has no senators.'],
    [{ state: 'DC', chamber: 'senate' }, 'The District of Columbia has no senators.'],
    [{ state: 'MP', chamber: 'senate' }, 'The Northern Mariana Islands have no senators.'],
  ])('%j', (s, want) => {
    expect(fingerprintSentence(119, scope(s))).toBe(want);
    expect(fingerprintSentence(118, scope(s))).toBe(want.replace('119th', '118th'));
  });
});

const totals = (over: Partial<FingerprintTotals> = {}): FingerprintTotals => ({ total: 1000, congressTotal: 12000, sponsors: 36, served: 40, passed: 16, law: 8, ...over });

test('tiles follow the choice', () => {
  expect(fingerprintTiles(scope(), totals({ total: 20654 }))).toEqual([
    { label: 'Bills and resolutions', value: '20,654' },
    { label: 'Members who introduced one', value: '36' },
    { label: 'Passed a chamber', value: '16' },
    { label: 'Became law', value: '8' },
  ]);
  for (const [party, name] of [['D', 'Democrats'], ['R', 'Republicans'], ['I', 'Independents']] as const)
    expect(fingerprintTiles(scope({ party, state: 'TX', chamber: 'house' }), totals())[1]!.label).toBe(`${name} who introduced one`);
});

describe('fingerprintSummary', () => {
  const sum = (s: Partial<FPScope>, t: Partial<FingerprintTotals> = {}, o: Partial<{ congress: number; filling: boolean; items: FPItem[] }> = {}) =>
    fingerprintSummary(o.congress ?? 119, scope(s), totals(t), { items: o.items ?? [item()], current: 119, filling: o.filling ?? false });
  const rest = '1.6% of the bills passed a chamber and 0.8% became law.';

  test('the whole Congress, current and past', () => {
    for (const congress of [119, 118])
      expect(sum({}, { sponsors: 551, served: 556 }, { congress })).toBe(`551 of the 556 members who served introduced one. ${rest}`);
    expect(sum({ chamber: 'senate' })).toBe(`36 of the 40 members who served introduced one. ${rest}`);
  });
  test('a party says its share of the Congress’s or the chamber’s bills', () => {
    expect(sum({ party: 'D' }, { sponsors: 1200, served: 1250 })).toBe(`That is 8.3% of the Congress’s bills. 1,200 of the 1,250 Democrats who served introduced one. ${rest}`);
    expect(sum({ party: 'R', chamber: 'house' })).toContain('That is 8.3% of the House’s bills. 36 of the 40 Republicans who served');
    expect(sum({ party: 'I', chamber: 'senate' }, { sponsors: 1, served: 1 })).toBe(`That is 8.3% of the Senate’s bills. The one Independent who served introduced one. ${rest}`);
  });
  test('a state and a party in a state speak of the delegation', () => {
    expect(sum({ state: 'TX' })).toBe(`That is 8.3% of the Congress’s bills. 36 of the 40 in the delegation introduced one. ${rest}`);
    expect(sum({ state: 'TX', party: 'D', chamber: 'senate' }, { sponsors: 2, served: 2 })).toBe(`That is 8.3% of the Senate’s bills. The whole delegation introduced one. ${rest}`);
  });
  test('a member list still filling in claims nothing about who served or the whole delegation', () => {
    expect(sum({}, {}, { filling: true })).toBe(`36 of the 40 members congress.gov lists so far introduced one. ${rest}`);
    expect(sum({ party: 'D' }, { sponsors: 1, served: 1 }, { filling: true })).toContain('The one Democrat congress.gov lists so far introduced one.');
    expect(sum({ state: 'TX' }, { sponsors: 3, served: 3 }, { filling: true })).toContain('3 of the 3 in the delegation listed so far introduced one.');
    expect(sum({ state: 'TX' }, { sponsors: 1, served: 1 }, { filling: true })).toContain('The one member of the delegation listed so far introduced one.');
  });
  test('no bills: no sentence', () => expect(sum({}, { total: 0 })).toBeNull());
  test('a count above zero is never 0%', () => {
    expect(sum({}, { total: 20000, passed: 3, law: 0 })).toContain('Less than 0.1% of the bills passed a chamber and 0% became law.');
    expect(sum({ party: 'D' }, { total: 1, congressTotal: 20000, sponsors: 1, served: 5, passed: 0, law: 0 })).toContain('That is less than 0.1% of the Congress’s bills.');
  });
  test.each<[Stage, number, number, number, string]>([
    ['Law', 1, 1, 119, 'became law'],
    ['Passed House', 1, 0, 119, 'passed a chamber'],
    ['To President', 1, 0, 119, 'passed a chamber'],
    ['Vetoed', 0, 0, 119, 'was vetoed'],
    ['Failed', 0, 0, 119, 'failed to pass'],
    ['Committee', 0, 0, 119, 'has not passed a chamber'],
    ['Introduced', 0, 0, 118, 'did not pass a chamber'],
  ])('one bill, %s', (stage, passed, law, congress, did) => {
    expect(sum({}, { total: 1, sponsors: 1, served: 4, passed, law }, { congress, items: [item(stage)] })).toBe(`1 of the 4 members who served introduced one. The one bill or resolution ${did}.`);
  });
});

test('stage phrases and outcome counts', () => {
  expect(Object.values(STAGE_PHRASE)).toEqual(['Introduced', 'In committee', 'Passed the House', 'Passed the Senate', 'Sent to the President', 'Became law', 'Vetoed', 'Failed to pass']);
  const all = (Object.keys(STAGE_PHRASE) as Stage[]).map((s) => item(s));
  expect(outcomeCounts(all)).toEqual({ passed: 4, law: 1 });
});

describe('subjectBars', () => {
  const items = (areas: number, noArea = 0) => [
    ...Array.from({ length: areas }, (_, i) => Array.from({ length: areas - i }, () => item('Introduced', `Area ${String(i).padStart(2, '0')}`))).flat(),
    ...Array.from({ length: noArea }, () => item('Introduced', 'No policy area yet')),
  ];
  const href = (a: string) => `?area=${a}`;

  test('more than twelve: largest first, the note, and open when the chosen one is after the twelfth', () => {
    const s = subjectBars(items(31, 433), href, null);
    expect(s.items).toHaveLength(31);
    expect(s.items[0]).toEqual({ id: 'Area 00', label: 'Area 00', value: 31, href: '?area=Area 00' });
    expect(s).toMatchObject({ more: true, startOpen: false });
    expect(s.note).toEqual({ areas: 'The twelve largest of 31 policy areas.', areasOpen: 'All 31 policy areas.', noArea: { text: '433 bills have no area yet.', href: '?area=No policy area yet' } });
    expect(subjectBars(items(13), href, 'Area 11').startOpen).toBe(false);
    expect(subjectBars(items(13), href, 'Area 12').startOpen).toBe(true);
    const all = items(14, 5);
    expect(subjectBars(all, href, null).items.reduce((n, r) => n + r.value, 0) + 5).toBe(all.length);
  });
  test('twelve or fewer, one, and none', () => {
    expect(subjectBars(items(12), href, null)).toMatchObject({ more: false, note: { areas: 'All 12 policy areas.', noArea: null } });
    expect(subjectBars(items(1, 1), href, null).note).toMatchObject({ areas: 'One policy area.', noArea: { text: '1 bill has no area yet.' } });
    expect(subjectBars(items(0, 2), href, null)).toMatchObject({ items: [], note: { areas: '', areasOpen: '' } });
    expect(subjectBars([], href, null).note).toEqual({ areas: '', areasOpen: '', noArea: null });
  });
});

test('stage rows keep the labels and zeros, in the order a bill moves, with no colour', () => {
  expect(stageBars([item('Failed'), item('Law')])).toEqual([
    { id: 'Passed', label: 'Passed a chamber', value: 0 },
    { id: 'Law', label: 'Became law', value: 1 },
    { id: 'Stopped', label: 'Vetoed or failed', value: 1 },
  ]);
  const all = (['Vetoed', 'Law', 'To President', 'Passed Senate', 'Committee', 'Introduced'] as const).map((s) => item(s));
  expect(stageBars(all).map((r) => r.label)).toEqual(['Introduced only', 'In committee', 'Passed a chamber', 'Sent to the President', 'Became law', 'Vetoed or failed']);
});

describe('the sections below', () => {
  test('their order for each choice', () => {
    expect(fingerprintSections(scope())).toEqual(['map', 'partySplit', 'bothParties']);
    expect(fingerprintSections(scope({ chamber: 'house' }))).toEqual(['map', 'partySplit', 'bothParties']);
    expect(fingerprintSections(scope({ party: 'D' }))).toEqual(['map', 'share']);
    expect(fingerprintSections(scope({ state: 'TX' }))).toEqual(['compare', 'bothParties']);
    expect(fingerprintSections(scope({ state: 'TX', party: 'R' }))).toEqual(['compare']);
  });
  test('words', () => {
    const whole = sectionWords(scope(), false);
    expect(whole.map.measures[0]).toEqual(['total', 'Total']);
    expect(whole.map.blurb.total).toBe('Bills sponsored by each state’s delegation. Pick a state for its fingerprint.');
    expect(whole.map.blurb.per).toContain('per member');
    expect(whole.share.blurb).toBe('');
    const party = sectionWords(scope({ party: 'D' }), false);
    expect(party.map.blurb.total).toContain('each state’s Democrats. A dash');
    expect(party.map.blurb.per).toContain('per Democratic member');
    expect(party.share.blurb).toContain('the share Democrats sponsored');
    const state = sectionWords(scope({ state: 'TX' }), false);
    expect(state.compare).toEqual({ title: 'Compared with the whole Congress', who: 'Texas', against: 'the whole Congress', againstLabel: 'The whole Congress' });
    expect(state.members).toMatchObject({ title: 'Delegation', empty: 'No one in this scope.' });
    expect(sectionWords(scope({ state: 'TX', chamber: 'senate' }), false).compare.against).toBe('the whole Senate');
    const both = sectionWords(scope({ state: 'TX', party: 'R' }), true);
    expect(both.compare).toMatchObject({ title: 'Compared with all Republicans', who: 'Texas Republicans', againstLabel: 'All Republicans' });
    expect(both.members).toMatchObject({ title: 'Texas Republicans', empty: 'No members listed yet.' });
  });
  test('links, independents, filters and the last line', () => {
    expect(memberBillsLine(1, 'Senate')).toBe('1 bill, Senate');
    expect(memberBillsLine(1200, 'House, At-large')).toBe('1,200 bills, House, At-large');
    expect(partyLinkLabel('D')).toBe('Democrats’ fingerprint');
    expect(independentsNote(1)).toBe('Independents sponsored 1 bill, not shown here.');
    expect(independentsNote(1200)).toBe('Independents sponsored 1,200 bills, not shown here.');
    expect(independentsNote(0)).toBe('No Independent sponsored a bill in this scope.');
    expect(congressOption(119)).toEqual({ id: '119', label: '119th, 2025 to 2026' });
    expect(builtFrom('2 hours ago')).toContain('congress.gov · updated 2 hours ago.');
    expect(builtFrom('')).toContain('congress.gov. Each bill');
  });
});
