import { describe, expect, it } from '@jest/globals';

import { prepareTitles, searchesTitles, searchTitles, TITLE_SEARCH_MIN, type TitledBill } from './titleSearch';

const bill = (number: number, title: string, introducedDate: string | null = '2025-01-03', type = 'hr') => ({
  type,
  number,
  title,
  introducedDate,
});
const titles = (bills: { title: string }[]) => bills.map((b) => b.title);
const found = (list: string[], query: string) => titles(searchTitles(list.map((t, i) => bill(i + 1, t)), query).bills).sort();

const FARM = [
  'Farm, Food, and National Security Act of 2026',
  'Beginning Farmers Act',
  'Protect American Farmland Act',
  'Farm Credit Adjustment Act',
  'Credit for Family Farms Act',
  'Pharmacy Access Act',
  'Nonfarm Payroll Act',
];

describe('what matches', () => {
  it('matches the start of any word', () => {
    const expected = FARM.filter((t) => t.split(/[^a-z]+/i).some((w) => w.toLowerCase().startsWith('farm'))).sort();
    expect(expected).toHaveLength(5);
    expect(found(FARM, 'farm')).toEqual(expected);
  });

  it('wants every word, in any order', () => {
    const both = ['Credit for Family Farms Act', 'Farm Credit Adjustment Act'];
    expect(found(FARM, 'farm credit')).toEqual(both);
    expect(found(FARM, 'credit farm')).toEqual(both);
  });

  it('ignores punctuation, capitals and accents', () => {
    expect(searchTitles(FARM.map((t, i) => bill(i, t)), 'farm, food')).toEqual(
      searchTitles(FARM.map((t, i) => bill(i, t)), '  FARM Food '),
    );
    expect(found(['Peña Blanca Land Act', 'Penalty Act'], 'PENA blanca')).toEqual(['Peña Blanca Land Act']);
    expect(found(['Pena Act'], 'peña')).toEqual(['Pena Act']);
  });

  it('reads an apostrophe, straight or curly, as nothing', () => {
    const list = ['Veterans Care Act', "Veteran's Home Act", 'Veteran’s Loan Act'];
    for (const query of ["veteran's", 'veteran’s', 'veterans']) expect(found(list, query)).toEqual([...list].sort());
    expect(found(['Hawaiʻi Water Act'], 'hawaii')).toHaveLength(1);
    expect(found(['Providing for the ‘‘Miles City’’ plan'], 'miles city')).toHaveLength(1);
  });

  it('splits at hyphens, dashes and slashes', () => {
    expect(found(['Farm-to-Market Road Repair Act'], 'market farm')).toHaveLength(1);
    expect(found(['DD–214 Modernization Act'], '214')).toHaveLength(1);
    expect(found(['Rural/Tribal Water Act'], 'tribal')).toHaveLength(1);
  });

  it('joins dotted initials', () => {
    const list = ['U.S.-ASEAN Center Act', 'US Territories Act', 'Use of Force Act'];
    for (const query of ['u.s. asean', 'US ASEAN', 'U.S asean']) expect(found(list, query)).toEqual([list[0]]);
    expect(found(list, 'use')).toEqual(['Use of Force Act']);
    expect(found(list, 'us territories')).toEqual(['US Territories Act']);
    expect(found(list, 'u.s. territories')).toEqual(['US Territories Act']);
    // "US" alone is too short to search with.
    expect(found(list, 'U.S.')).toEqual([]);
  });

  it('reads a number with or without its comma', () => {
    const list = ['1,000 New Homes Act', 'Days of September 11,2001 Act'];
    expect(found(list, '1000 homes')).toEqual([list[0]]);
    expect(found(list, '1,000')).toEqual([list[0]]);
    expect(found(list, '2001')).toEqual([list[1]]);
  });

  it('finds nothing for a query under three letters or digits, however it is spaced', () => {
    expect(TITLE_SEARCH_MIN).toBe(3);
    for (const query of ['', '  ', 'fa', 'f a', "a'b", '!!! ,,,']) {
      expect(searchesTitles(query)).toBe(false);
      expect(searchTitles(FARM.map((t, i) => bill(i, t)), query)).toEqual({ bills: [], closest: false });
      expect(prepareTitles([bill(1, 'Fa F A Act')])(query)).toEqual({ bills: [], closest: false });
    }
    // Three in all is enough, even in three words.
    expect(searchesTitles('a b c')).toBe(true);
    expect(searchesTitles('s 5 a')).toBe(true);
  });

  it('answers with an empty list when nothing matches, and never matches a missing title', () => {
    expect(searchTitles([bill(1, 'Farm Act')], 'zebra')).toEqual({ bills: [], closest: false });
    const untitled: TitledBill[] = [
      { type: 'hr', number: 1 },
      { type: 'hr', number: 2, title: null },
      { type: 'hr', number: 3, title: '' },
    ];
    expect(searchTitles(untitled, 'act')).toEqual({ bills: [], closest: false });
  });
});

describe('the order', () => {
  const list = [
    bill(1, 'Farm Bureau Act', '2025-02-01'),
    bill(2, 'Family Farm Act', '2026-09-09'),
    bill(3, 'Farm, Food, and National Security Act', '2026-07-23'),
    bill(4, 'Beginning Farmers Act', '2026-08-01'),
  ];

  it('puts the newest title that begins with the query first, then the newest', () => {
    const { bills, closest } = searchTitles(list, 'farm');
    expect(closest).toBe(true);
    expect(bills.map((b) => b.number)).toEqual([3, 2, 4, 1]);
    // The bill as given comes back, whatever else it holds.
    expect(bills[0]).toBe(list[2]);
    expect(list.map((b) => b.number)).toEqual([1, 2, 3, 4]);
  });

  it('takes the last word as the start of one, and the others whole', () => {
    expect(searchTitles(list, 'farm bur').closest).toBe(true);
    expect(searchTitles(list, 'farm bur').bills[0].number).toBe(1);
    expect(searchTitles(list, 'far bureau')).toEqual({ bills: [list[0]], closest: false });
  });

  it('says there is no closest match when no title begins with the query', () => {
    const { bills, closest } = searchTitles(list, 'act farm');
    expect(closest).toBe(false);
    expect(bills.map((b) => b.number)).toEqual([2, 4, 3, 1]);
  });

  it('breaks a tie by type, then by the higher number, and puts a bill with no date last', () => {
    const tied = [
      bill(9, 'Water Act', null),
      bill(9, 'Water Act', '2025-03-01', 'S'),
      bill(9, 'Water Act', '2025-03-01'),
      bill(100, 'Water Act', '2025-03-01'),
      bill(20, 'Water Act', '2025-03-01', 'hjres'),
      { ...bill(5, 'Water Act'), introducedDate: undefined },
    ];
    const order = (b: TitledBill[]) => searchTitles(b, 'act water').bills.map((x) => `${x.type}${x.number}`);
    expect(order(tied)).toEqual(['hjres20', 'hr100', 'hr9', 'S9', 'hr9', 'hr5']);
    expect(order([...tied].reverse())).toEqual(order(tied));
  });
});

it('searches 25,000 titles it has not seen, and keeps them for the next search', () => {
  const nouns = ['Farm', 'Water', 'Veterans’', 'Rural', 'U.S.', 'Health', 'Tax', 'Border', 'School', 'Energy'];
  const many = Array.from({ length: 25000 }, (_, i) =>
    bill(
      i + 1,
      `${nouns[i % 10]} ${nouns[(i >> 4) % 10]} and ${nouns[(i >> 8) % 10]}-Related Improvement Act of 2025, Part ${i}`,
      `2025-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
    ),
  );
  // Timed by hand for CR-154 (its limit is 100 ms): one unprepared search of these takes about 50 ms
  // in Node on a laptop, and about 100 ms the first time. A clock here would fail on a slow runner.
  const search = prepareTitles(many);
  expect(search('farm').bills.length).toBeGreaterThan(5000);
  expect(search('farm')).toEqual(searchTitles(many, 'farm'));
});
