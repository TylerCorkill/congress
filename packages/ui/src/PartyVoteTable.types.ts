import { seatTable } from '@congress/core/charts/seats';
import type { PartyKey } from '@congress/core/format';
import { voteCount } from './VoteTotals.types';

// PartyVoteTable props and rows on every platform (PartyVoteTable.tsx / .native.tsx).
export type PartyVote = {
  party: PartyKey;
  yes: number;
  no: number;
  present?: number;
  notVoting: number;
};

export type PartyVoteTableProps = {
  parties: PartyVote[];
  /** Web only (Tailwind classes). */
  className?: string;
};

export type PartyVoteRow = {
  name: string;
  /** Absent on the Total row. */
  party?: PartyKey;
  /** One count for each column. */
  counts: number[];
  /** The row as a sentence: "Republican: 168 yes, 43 no, 6 not voting". */
  label: string;
};

const KEYS: Record<string, PartyKey> = { Democratic: 'D', Republican: 'R', Independent: 'I' };

/** The count columns and the rows, Total last. The seat chart's table gives the rules:
 *  the larger party first (Republicans on a tie), parties with no member left out, and a
 *  Present column only when someone voted present. */
export function partyVoteRows(parties: PartyVote[]): { columns: string[]; rows: PartyVoteRow[] } {
  const table = seatTable(parties.map((p) => ({ party: p.party, yes: p.yes, no: p.no, present: p.present ?? 0, nv: p.notVoting })));
  const columns = table.columns.slice(1);
  const rows = table.rows.map(([first, ...rest]) => {
    const name = String(first);
    const counts = rest.map(Number);
    const said = counts.flatMap((n, i) => (columns[i] === 'Present' && !n ? [] : [`${voteCount(n)} ${columns[i].toLowerCase()}`]));
    return { name, party: KEYS[name], counts, label: `${name}: ${said.join(', ')}` };
  });
  return { columns, rows };
}
