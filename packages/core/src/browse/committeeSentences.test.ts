import { describe, expect, test } from '@jest/globals';
import {
  addressLine,
  chamberName,
  committeeSentence,
  fullDate,
  hearingDates,
  hearingSentence,
  meetingPlace,
  meetingSentence,
  meetingWhen,
  printSentence,
  readLinks,
  reportSentence,
  type CommitteeFacts,
} from './committeeSentences';

const NOW = new Date('2026-12-20T12:00:00Z');
// The sentences hold dates and times together with no-break spaces.
const plain = (s: string) => s.replace(/\u00a0/g, ' ');

describe('committeeSentence', () => {
  const start = '1816-12-10T05:00:00Z';
  const end = '1946-01-02T05:00:00Z';
  test.each<[CommitteeFacts, string]>([
    [{ type: 'Standing', start }, 'A standing committee since December 10, 1816.'],
    [{ type: 'Select', start }, 'A select committee since December 10, 1816.'],
    [{ type: 'Special Committee', start }, 'A special committee since December 10, 1816.'],
    [{ type: 'Joint', start: '2026-01-06' }, 'A joint committee since January 6.'],
    [{ type: 'Task Force', start }, 'Established December 10, 1816.'],
    [{ start }, 'Established December 10, 1816.'],
    [{ type: 'Standing' }, 'A standing committee.'],
    [{ type: 'Other' }, ''],
    [{}, ''],
    [{ subcommittee: true, parent: 'Committee on the Judiciary', start }, 'A subcommittee of the Committee on the Judiciary since December 10, 1816.'],
    [{ subcommittee: true, parent: 'The Budget Committee' }, 'A subcommittee of The Budget Committee.'],
    [{ subcommittee: true }, 'A subcommittee.'],
    [{ former: true, type: 'Standing', start, end }, 'A former standing committee, from December 10, 1816 to January 2, 1946.'],
    [{ former: true, type: 'Select', start }, 'A former select committee, established December 10, 1816.'],
    [{ former: true, subcommittee: true, parent: 'Judiciary Committee', start, end }, 'A former subcommittee of the Judiciary Committee, from December 10, 1816 to January 2, 1946.'],
    [{ former: true, type: 'Other', start, end }, 'A former committee, from December 10, 1816 to January 2, 1946.'],
    [{ former: true, end }, 'A former committee, until January 2, 1946.'],
    [{ former: true, type: 'Joint' }, 'A former joint committee.'],
  ])('%j', (facts, want) => {
    expect(plain(committeeSentence(facts, NOW))).toBe(want);
  });
});

describe('reportSentence', () => {
  const issued = '2026-12-09T05:00:00Z';
  test.each<[Parameters<typeof reportSentence>[0], string]>([
    [{ committees: ['Rules Committee'], issued, parts: 1 }, 'The Rules Committee filed it on December 9.'],
    [{ committees: ['Rules Committee'], issued: '2025-12-09', parts: 1 }, 'The Rules Committee filed it on December 9, 2025.'],
    [{ committees: [], issued, parts: 1 }, 'Filed on December 9.'],
    [{ committees: ['Rules Committee'], parts: 1 }, 'Filed by the Rules Committee.'],
    [{ committees: ['The Select Committee'], parts: 1 }, 'Filed by the Select Committee.'],
    [{ committees: ['Agriculture Committee', 'Natural Resources Committee'], issued, parts: 1 }, 'The Agriculture Committee and the Natural Resources Committee filed it on December 9.'],
    [{ committees: ['A', 'B', 'C'], issued, parts: 1 }, 'The A, the B and the C filed it on December 9.'],
    [{ committees: ['A'], issued, parts: 2 }, 'Filed in two parts.'],
    [{ committees: [], parts: 12 }, 'Filed in 12 parts.'],
    [{ committees: [], issued, parts: 1, conference: true }, 'Filed on December 9. A conference report.'],
    [{ committees: [], parts: 1, conference: true }, 'A conference report.'],
    [{ committees: [], parts: 1 }, ''],
  ])('%j', (facts, want) => {
    expect(plain(reportSentence(facts, NOW))).toBe(want);
  });
});

test.each([
  [{ chamber: 'House', congress: '119th' }, 'Printed for the House in the 119th Congress.'],
  [{ chamber: 'Senate', congress: '119th' }, 'Printed for the Senate in the 119th Congress.'],
  [{ chamber: 'Joint', congress: '119th' }, 'Printed in the 119th Congress.'],
  [{ chamber: 'NoChamber', congress: '119th' }, 'Printed in the 119th Congress.'],
  [{ congress: '119th' }, 'Printed in the 119th Congress.'],
  [{ chamber: 'House' }, 'Printed for the House.'],
  [{}, ''],
])('printSentence %j', (facts, want) => {
  expect(printSentence(facts)).toBe(want);
});

test('chamberName and fullDate', () => {
  expect(['house', 'SENATE', 'Joint', 'NoChamber', '', undefined].map(chamberName)).toEqual(['House', 'Senate', 'Joint', 'Joint', '', '']);
  expect(fullDate('2026-12-09T05:00:00Z')).toBe('December 9, 2026');
  expect(fullDate('soon')).toBe('');
  expect(fullDate(undefined)).toBe('');
});

describe('meetingPlace', () => {
  test('the building in the sentence, the room in the frame', () => {
    expect(meetingPlace({ building: 'Capitol', room: 'HVC 210' })).toEqual({ where: 'in the Capitol', label: 'Room', value: 'Capitol, HVC 210' });
    expect(meetingPlace({ building: 'The Capitol' }).where).toBe('in The Capitol');
    expect(meetingPlace({ building: 'Capitol Visitor Center (Senate side)', room: '200' }).where).toBe('in the Capitol Visitor Center');
    expect(meetingPlace({ building: 'Capitol Visitor Center (Senate side', room: '----' })).toEqual({ where: 'in the Capitol Visitor Center', label: 'Room', value: 'Capitol Visitor Center' });
    expect(meetingPlace({ building: '---', room: '2123' })).toEqual({ where: '', label: 'Room', value: '2123' });
    expect(meetingPlace(undefined)).toEqual({ where: '', label: 'Place', value: '' });
  });

  const field = JSON.stringify({ building_name: 'Town Hall', 'street-address': '10 E. Church St.', city: 'Bethlehem', state: 'PA', postal_code: '18018' });
  test('away from Washington the address is read, never shown raw', () => {
    expect(meetingPlace({ address: field })).toEqual({ where: 'in Bethlehem, PA', label: 'Place', value: 'Town Hall, 10 E. Church St.' });
    expect(meetingPlace({ address: { city: 'Bethlehem' } })).toEqual({ where: 'in Bethlehem', label: 'Place', value: 'Bethlehem' });
    expect(meetingPlace({ address: '{"state":"PA"}' })).toEqual({ where: '', label: 'Place', value: 'PA' });
    expect(meetingPlace({ address: '{not json' })).toEqual({ where: '', label: 'Place', value: '' });
    expect(meetingPlace({ address: '1 Main St' })).toEqual({ where: '', label: 'Place', value: '1 Main St' });
    expect(addressLine(field)).toBe('Town Hall, 10 E. Church St., Bethlehem, PA 18018');
    expect(addressLine('{not json')).toBe('');
    expect(addressLine(undefined)).toBe('');
  });
});

describe('meetingSentence', () => {
  const location = { building: 'Capitol', room: 'HVC 210' };
  const date = '2026-12-16T15:00:00Z';
  test.each<[Parameters<typeof meetingSentence>[0], string]>([
    [{ date, location, status: 'Scheduled' }, 'December 16 at 10:00 a.m., in the Capitol.'],
    [{ date: '2025-12-16T15:00:00Z', location }, 'December 16, 2025 at 10:00 a.m., in the Capitol.'],
    [{ date: '2026-12-02T18:00:00Z', location, status: 'Canceled' }, 'Canceled. It was set for December 2 at 1:00 p.m.'],
    [{ date: '2025-12-02T18:00:00Z', status: 'Postponed' }, 'Postponed. It was set for December 2, 2025 at 1:00 p.m.'],
    [{ date: '2026-12-02', status: 'Canceled' }, 'Canceled. It was set for December 2.'],
    [{ status: 'Canceled' }, 'Canceled.'],
    [{ date, location, status: 'Rescheduled' }, 'December 16 at 10:00 a.m., in the Capitol. Rescheduled.'],
    [{ date, status: 'Rescheduled' }, 'December 16 at 10:00 a.m. Rescheduled.'],
    [{ status: 'Rescheduled' }, 'Rescheduled.'],
    [{ location }, 'In the Capitol.'],
    [{ date: 'soon' }, ''],
    [{}, ''],
  ])('%j', (meeting, want) => {
    expect(plain(meetingSentence(meeting, NOW))).toBe(want);
  });

  test('the day is Washington’s', () => {
    expect(meetingWhen('2026-12-17T03:30:00Z').day).toBe('2026-12-16');
  });
});

describe('hearings', () => {
  test.each([
    [['2025-01-22'], 'January 22, 2025', false],
    [['2025-01-23', '2025-01-22', '2025-01-22'], 'January 22 and 23, 2025', false],
    [['2025-01-22', '2025-01-23', '2025-01-25'], 'January 22 to 25, 2025', true],
    [['2025-01-31', '2025-02-01'], 'January 31 and February 1, 2025', false],
    [['2024-12-31', '2025-01-01'], 'December 31, 2024 and January 1, 2025', false],
    [['2026-01-22'], 'January 22', false],
    [[], '', false],
  ])('%j', (dates, text, range) => {
    const got = hearingDates(dates, NOW);
    expect({ ...got, text: plain(got.text) }).toEqual({ text, range });
  });
  test('with no "now" the year stays', () => {
    expect(plain(hearingDates(['2026-01-22']).text)).toBe('January 22, 2026');
  });
  test.each([
    [['Energy and Commerce Committee'], ['2026-01-22'], 'The Energy and Commerce Committee held it on January 22.'],
    [['A', 'B'], ['2025-01-22', '2025-01-23'], 'The A and the B held it on January 22 and 23, 2025.'],
    [['A'], ['2025-01-22', '2025-01-23', '2025-01-25'], 'The A held it from January 22 to 25, 2025.'],
    [[], ['2025-01-22'], 'Held on January 22, 2025.'],
    [[], ['2025-01-22', '2025-01-23', '2025-01-25'], 'Held from January 22 to 25, 2025.'],
    [['Rules Committee'], [], 'Held by the Rules Committee.'],
    [[], [], ''],
  ])('%j on %j', (committees, dates, want) => {
    expect(plain(hearingSentence({ committees, dates }, NOW))).toBe(want);
  });
});

test('readLinks: text, PDF, the others, then errata', () => {
  expect(
    readLinks([
      { type: 'PDF', url: 'https://x/e.pdf', isErrata: 'Y' },
      { type: 'Generated HTML', url: 'https://x/g' },
      { type: 'PDF', url: 'https://x/a.pdf' },
      { type: 'Formatted Text', url: 'https://x/t' },
      { type: 'PDF', url: 'https://x/b.pdf' },
      { url: 'https://x/u' },
      { url: 'https://x/v', isErrata: 'Y' },
      { type: 'PDF', url: 'ftp://no' },
    ]),
  ).toEqual([
    { label: 'Read the text', url: 'https://x/t' },
    { label: 'Open the PDF', url: 'https://x/a.pdf' },
    { label: 'Generated HTML', url: 'https://x/g' },
    { label: 'PDF', url: 'https://x/b.pdf' },
    { label: 'Text', url: 'https://x/u' },
    { label: 'PDF (errata)', url: 'https://x/e.pdf' },
    { label: 'Text (errata)', url: 'https://x/v' },
  ]);
});
