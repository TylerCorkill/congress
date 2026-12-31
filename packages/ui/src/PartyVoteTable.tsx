import { cx } from './cx';
import { partyVoteRows, type PartyVote, type PartyVoteTableProps } from './PartyVoteTable.types';
import { voteCount } from './VoteTotals.types';

// How each party voted on a roll call, with a Total row. A party's color and the Yes and
// No colors only ever sit on their own words.
export { partyVoteRows };
export type { PartyVote, PartyVoteTableProps };

const TONE = { D: 'text-dem', R: 'text-rep', I: 'text-ind' };
const HEAD: Record<string, string> = { Yes: 'text-yes', No: 'text-no' };

export function PartyVoteTable({ parties, className }: PartyVoteTableProps) {
  const { columns, rows } = partyVoteRows(parties);
  const present = columns.includes('Present');
  // Three count columns share the width equally; a fourth sizes them to their words, so
  // "Present" fits on a phone.
  const cell = 'border-line py-3 align-bottom';
  const count = cx(cell, 'text-right', present && 'pl-2');
  return (
    <table className={cx('num w-full border-collapse text-small', !present && 'table-fixed', className)}>
      <caption className="sr-only">Votes by party</caption>
      <thead>
        <tr>
          <th scope="col" className={cx(cell, 'w-2/5 border-b text-left font-bold')}>
            Party
          </th>
          {columns.map((c) => (
            <th key={c} scope="col" className={cx(count, 'border-b font-bold', HEAD[c])}>
              {c === 'Not voting' ? (
                <>
                  Not <br />
                  voting
                </>
              ) : (
                c
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const line = r.party ? 'border-b' : 'font-bold';
          return (
            <tr key={r.name}>
              <th scope="row" className={cx(cell, line, 'text-left font-bold', r.party && TONE[r.party])}>
                {r.name}
              </th>
              {r.counts.map((n, i) => (
                <td key={columns[i]} className={cx(count, line)}>
                  {voteCount(n)}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
