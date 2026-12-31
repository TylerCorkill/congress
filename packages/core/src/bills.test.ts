import { describe, expect, test } from '@jest/globals';
import { billCountLine, billRowMeta, billStage, countingSupportersText, sponsorName, sponsorTag, stageText, supportersText, withStatus } from './bills';

test('stageText renames only Committee and Law', () => {
  expect(stageText('Committee')).toBe('In committee');
  expect(stageText('Law')).toBe('Became law');
  expect(stageText('Passed House')).toBe('Passed House');
});

describe('sponsorName', () => {
  test.each([
    [{ fullName: 'Rep. DeFazio, Peter A. [D-OR-4]' }, 'Rep. DeFazio, Peter A.'],
    [{ fullName: 'Sen. Wyden, Ron' }, 'Sen. Wyden, Ron'],
    [{ firstName: 'Ron', lastName: 'Wyden' }, 'Ron Wyden'],
    [{ lastName: 'Wyden' }, 'Wyden'],
    [{}, ''],
  ])('%j', (s, out) => {
    expect(sponsorName(s)).toBe(out);
  });
});

describe('sponsorTag', () => {
  test.each([
    [{ party: 'D', state: 'OR', district: 4 }, 'D-OR-4'],
    [{ party: 'R', state: 'TX', district: null }, 'R-TX'],
    [{ party: 'R', state: 'TX', district: '0' }, 'R-TX-0'],
    [{ fullName: 'Rep. X [D-OR-4]' }, 'D-OR-4'],
    [{ fullName: 'Rep. X', party: 'D' }, 'D'],
    [{ fullName: 'Rep. X [I-VT]', party: 'I' }, 'I-VT'],
    [{ fullName: 'Rep. X' }, ''],
    [{}, ''],
  ])('%j', (s, out) => {
    expect(sponsorTag(s)).toBe(out);
  });
});

test('supportersText', () => {
  expect(supportersText(null)).toBe('Supporter count unavailable');
  expect(supportersText(1)).toBe('1 supporter: sponsor + 0 cosponsors');
  expect(supportersText(2)).toBe('2 supporters: sponsor + 1 cosponsor');
  expect(supportersText(5)).toBe('5 supporters: sponsor + 4 cosponsors');
  expect(supportersText(0)).toBe('0 supporters: sponsor + 0 cosponsors');
});

test('billStage', () => {
  expect(billStage({ laws: [{}] })).toBe('Law');
  expect(billStage({ laws: [], latestAction: { text: 'Passed House' } })).toBe('Passed House');
  expect(billStage({})).toBe('Introduced');
});

test('withStatus adds the row sentence, from what the row has', () => {
  expect(withStatus({ type: 'HR', congress: 119, laws: [{}] }).status).toEqual({ text: 'It became law.', plain: true });
  expect(withStatus({ latestAction: { text: 'Star Print ordered.' } }).status).toEqual({ text: 'Star Print ordered.', plain: false });
  expect(withStatus({}).status).toBeNull();
});

describe('billRowMeta', () => {
  const sponsor = { firstName: 'Glenn', lastName: 'Thompson', fullName: 'Rep. Thompson, Glenn [R-PA-15]', party: 'R', state: 'PA', district: 15 };
  test.each([
    [{ sponsor, supporters: 12 }, 'Glenn Thompson (R-PA), 12 supporters'],
    [{ sponsor: { ...sponsor, middleName: 'W.' }, supporters: 1 }, 'Glenn W. Thompson (R-PA), 1 supporter'],
    [{ sponsor: { fullName: 'Rep. Thompson, Glenn [R-PA-15]' }, supporters: 1234 }, 'Rep. Thompson, Glenn (R-PA), 1,234 supporters'],
    [{ sponsor: { firstName: 'Only', fullName: 'Committee on Rules' }, supporters: 0 }, 'Committee on Rules'],
    [{ sponsor: { ...sponsor, firstName: 'EDDIE', lastName: 'JOHNSON', fullName: 'Rep. Johnson, Eddie Bernice [D-TX-30]', party: 'D', state: 'TX' }, supporters: 0 }, 'Eddie Bernice Johnson (D-TX)'],
    [{ sponsor: { firstName: 'DONALD', lastName: 'PAYNE', fullName: 'Rep. Payne, Donald M., Jr. [D-NJ-10]' }, supporters: 0 }, 'Donald M. Payne, Jr. (D-NJ)'],
    [{ sponsor: { firstName: 'JANE', lastName: 'DOE' }, supporters: 0 }, 'JANE DOE'],
    [{ sponsor: { firstName: 'JANE', lastName: 'DOE', fullName: 'Rep. Jane Doe' }, supporters: 0 }, 'Jane Doe'],
    [{ sponsor: { firstName: 'J. D.', lastName: 'Vance', fullName: 'Sen. Vance, J. D. [R-OH]', party: 'R', state: 'OH' }, supporters: 0 }, 'J. D. Vance (R-OH)'],
    [{ supporters: 3 }, '3 supporters'],
    [{ supporters: 0 }, ''],
  ])('%j', (detail, out) => {
    expect(billRowMeta(detail)).toBe(out);
  });
});

describe('billCountLine', () => {
  const page = { loaded: 50, total: 20654, offset: 0, law: false };
  test.each([
    [page, 'Showing 50 of 20,654 bills'],
    [{ ...page, offset: 50 }, 'Showing 51 to 100 of 20,654 bills'],
    [{ ...page, offset: 1000 }, 'Showing 1,001 to 1,050 of 20,654 bills'],
    [{ ...page, loaded: 0, offset: 50, total: 10 }, ''],
    [{ ...page, loaded: 0, total: 0 }, ''],
    [{ ...page, loaded: 1, total: 1 }, 'Showing 1 of 1 bill'],
    [{ ...page, law: true }, 'Showing 50 of 20,654 laws'],
    [{ ...page, loaded: 1, total: 1, law: true }, 'Showing 1 of 1 law'],
    [{ ...page, matches: 3 }, '3 matches on this page'],
    [{ ...page, matches: 1 }, '1 match on this page'],
    [{ ...page, matches: 0 }, '0 matches on this page'],
  ])('%j', (p, out) => {
    expect(billCountLine(p)).toBe(out);
  });
});

test('countingSupportersText', () => {
  expect(countingSupportersText(12, 50)).toBe('Counting supporters… 12 of 50');
});
