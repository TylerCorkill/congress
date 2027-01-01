import { describe, expect, test } from '@jest/globals';
import { holdDate } from '@congress/test-utils/clock';
import { COLLECTIONS } from './browse/collections';
import { COLLECTION_KEYS } from './browse/keys';
import * as t from './pageTitles';

describe('page titles', () => {
  test('a title ends with the site name', () => {
    expect(t.pageTitle(t.BILLS_NAME)).toBe('Bills | Congress');
  });

  test('every Browse list has the name its page shows', () => {
    for (const [key, c] of Object.entries(COLLECTIONS)) expect(t.COLLECTION_NAMES[key]).toBe(c.title);
    expect(Object.keys(t.COLLECTION_NAMES).sort()).toEqual([...COLLECTION_KEYS].sort());
  });

  test('search', () => {
    expect(t.searchName({ q: '' })).toBe('Search');
    expect(t.searchName({ q: 'water' })).toBe('Search: water');
    expect(t.searchName({ q: 'water', show: 'titles' })).toBe('Bills matching “water”');
  });

  test('a title without the words searched for; any other stays', () => {
    for (const q of ['water', 'a “quoted” | word', 'Search: x']) {
      for (const show of [undefined, 'titles'] as const) expect(t.untypedTitle(t.pageTitle(t.searchName({ q, show })))).toBe('Search | Congress');
    }
    for (const name of [t.searchName({ q: '' }), t.BILLS_NAME, t.PRIVACY_NAME, t.billName({ congress: 119, type: 'hr', number: 1 }, 'Search: the Act')]) {
      expect(t.untypedTitle(t.pageTitle(name))).toBe(t.pageTitle(name));
    }
  });

  test('a bill and a member, before and after their names are known', () => {
    const bill = { congress: 119, type: 'hr', number: 1 } as const;
    expect(t.billName(bill)).toBe('H.R. 1, 119th Congress');
    expect(t.billName(bill, 'A Water Act')).toBe('H.R. 1, 119th Congress: A Water Act');
    expect(t.memberName('P000197')).toBe('Member P000197');
    expect(t.memberName('P000197', 'Nancy Pelosi')).toBe('Nancy Pelosi');
  });

  test('a fingerprint says whose, and the chamber when one is chosen', () => {
    holdDate();
    const scope = { party: '', state: '', chamber: '' } as const;
    expect(t.fingerprintName({ congress: 119, scope })).toBe('What this Congress works on, 119th Congress');
    expect(t.fingerprintName({ congress: 119, scope: { ...scope, state: 'TX', party: 'D' } })).toBe('What Texas Democrats work on, 119th Congress');
    expect(t.fingerprintName({ congress: 118, scope: { ...scope, chamber: 'senate' } })).toBe('What the 118th Congress worked on, Senate');
  });

  test('records', () => {
    expect(t.rollCallName('House', { congress: 119, session: 2, roll: 355 })).toBe('House vote 355, 119th Congress, 2nd session');
    expect(t.amendmentName({ congress: 119, type: 'samdt', number: '5' })).toBe('S.Amdt. 5, 119th Congress');
    expect(t.nominationName({ congress: 119, id: '1272-5' })).toBe('Nomination PN1272-5, 119th Congress');
    expect(t.treatyName({ congress: 119, number: 1 })).toBe('Treaty Doc. 119-1');
    expect(t.treatyName({ congress: 119, number: 1, suffix: 'A' })).toBe('Treaty Doc. 119-1A');
    expect(t.committeeName({ chamber: 'joint', code: 'JSEC00' })).toBe('Joint committee jsec00');
    expect(t.reportName({ congress: 119, type: 'erpt', number: 3 })).toBe('Ex. Rept. 119-3');
    expect(t.printName({ congress: 119, chamber: 'house', jacket: 12 })).toBe('House print 12, 119th Congress');
    expect(t.meetingName({ congress: 119, chamber: 'nochamber', id: '9' })).toBe('Committee meeting 9, 119th Congress');
    expect(t.hearingName({ congress: 119, chamber: 'senate', jacket: 7 })).toBe('Senate hearing 7, 119th Congress');
    expect(t.communicationName({ prefix: 'house-communication', congress: 119, type: 'ec', number: 4 })).toBe('House communication EC 4, 119th Congress');
    expect(t.communicationName({ prefix: 'senate-communication', congress: 119, type: 'pom', number: 4 })).toBe('Senate communication POM 4, 119th Congress');
    expect(t.requirementName({ number: 8070 })).toBe('House reporting requirement 8070');
    expect(t.crsName({ id: 'r47175' })).toBe('CRS report R47175');
    expect(t.dailyRecordName({ volume: 172, issue: 5 })).toBe('Daily Congressional Record, volume 172, issue 5');
    expect(t.boundRecordName({ year: 2024, month: 5, day: 6 })).toBe('Bound Congressional Record, May 6, 2024');
  });
});
