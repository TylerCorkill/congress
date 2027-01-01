import { describe, expect, test } from '@jest/globals';
import { render, screen, within } from '@congress/test-utils/render';
import { PartyVoteTable, partyVoteRows, type PartyVote } from './PartyVoteTable';

const house: PartyVote[] = [
  { party: 'D', yes: 207, no: 0, notVoting: 6 },
  { party: 'I', yes: 1, no: 0, notVoting: 0 },
  { party: 'R', yes: 168, no: 43, notVoting: 6 },
];
const names = () => screen.getAllByRole('rowheader').map((h) => h.textContent);
const cells = (name: string) =>
  within(screen.getByRole('rowheader', { name }).parentElement!)
    .getAllByRole('cell')
    .map((c) => c.textContent);

describe('PartyVoteTable', () => {
  test('a named table: column and row headers, colored words, larger party first, Total last', () => {
    render(<PartyVoteTable parties={house} className="x" />);
    const table = screen.getByRole('table', { name: 'Votes by party' });
    expect(table).toHaveClass('num', 'table-fixed', 'x');
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Party', 'Yes', 'No', 'Not voting']);
    expect(screen.getByRole('columnheader', { name: 'Yes' })).toHaveClass('text-yes');
    expect(screen.getByRole('columnheader', { name: 'No' })).toHaveClass('text-no');
    expect(names()).toEqual(['Republican', 'Democratic', 'Independent', 'Total']);
    expect(screen.getByRole('rowheader', { name: 'Republican' })).toHaveClass('text-rep');
    expect(screen.getByRole('rowheader', { name: 'Democratic' })).toHaveClass('text-dem');
    expect(screen.getByRole('rowheader', { name: 'Independent' })).toHaveClass('text-ind');
    expect(cells('Republican')).toEqual(['168', '43', '6']);
    expect(cells('Total')).toEqual(['376', '43', '12']);
  });

  test('a Present column after No only when a count is not zero', () => {
    render(<PartyVoteTable parties={[{ ...house[2], present: 2 }, { ...house[0], present: 0 }]} />);
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Party', 'Yes', 'No', 'Present', 'Not voting']);
    expect(screen.getByRole('table')).not.toHaveClass('table-fixed');
    expect(cells('Republican')).toEqual(['168', '43', '2', '6']);
    expect(cells('Total')).toEqual(['375', '43', '2', '12']);
  });

  test('one party still has a Total row; counts are grouped', () => {
    render(<PartyVoteTable parties={[{ party: 'R', yes: 1200, no: 0, notVoting: 0 }]} />);
    expect(names()).toEqual(['Republican', 'Total']);
    expect(cells('Total')).toEqual(['1,200', '0', '0']);
  });
});

describe('partyVoteRows', () => {
  test('orders by members, those not voting included; Republicans first on a tie', () => {
    const order = (parties: PartyVote[]) => partyVoteRows(parties).rows.map((r) => r.name);
    expect(
      order([
        { party: 'D', yes: 50, no: 0, notVoting: 0 },
        { party: 'R', yes: 0, no: 50, notVoting: 0 },
      ]),
    ).toEqual(['Republican', 'Democratic', 'Total']);
    expect(
      order([
        { party: 'R', yes: 50, no: 0, notVoting: 0 },
        { party: 'D', yes: 10, no: 0, notVoting: 41 },
      ]),
    ).toEqual(['Democratic', 'Republican', 'Total']);
  });

  test('the Total row equals the column sums', () => {
    const { columns, rows } = partyVoteRows([{ ...house[0], present: 3 }, house[1], house[2]]);
    const total = rows.at(-1)!;
    columns.forEach((_, i) => expect(total.counts[i]).toBe(rows.slice(0, -1).reduce((n, r) => n + r.counts[i], 0)));
  });

  test('sentences: present after no only when not zero', () => {
    const { rows } = partyVoteRows([{ ...house[2], present: 2 }, house[0]]);
    expect(rows.map((r) => r.label)).toEqual([
      'Republican: 168 yes, 43 no, 2 present, 6 not voting',
      'Democratic: 207 yes, 0 no, 6 not voting',
      'Total: 375 yes, 43 no, 2 present, 12 not voting',
    ]);
  });
});
