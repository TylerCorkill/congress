import Link from 'next/link';
import type { ReactNode } from 'react';
import { cx } from '@congress/ui';
import type { PartyKey } from '@congress/core/format';

// Members by name in columns, on /members and a state's fingerprint: the name with its party
// and state, then a line about them. No photos.

const focus = 'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent';
const PARTY_TONE: Record<PartyKey, string> = { D: 'text-dem', R: 'text-rep', I: 'text-ind' };

export type NameRow = { key: string; name: ReactNode; href: string; party: PartyKey; tag: string; note: ReactNode };

// Names read down the columns: three from 1100px, two from 700px, one below.
export function NameColumns({ rows }: { rows: NameRow[] }) {
  return (
    <ul className="m-0 list-none columns-1 gap-x-12 p-0 tablet:columns-2 desktop:columns-3">
      {rows.map((r) => (
        <li key={r.key} className="break-inside-avoid border-b border-line py-3">
          <span className="block font-serif text-item">
            <Link href={r.href} className={cx('-my-2.5 inline-block py-2.5 text-ink underline-offset-4', focus)}>
              {r.name}
            </Link>{' '}
            <span className={cx('font-sans text-small font-bold whitespace-nowrap', PARTY_TONE[r.party])}>{r.tag}</span>
          </span>
          <span className="block text-small text-muted">{r.note}</span>
        </li>
      ))}
    </ul>
  );
}
