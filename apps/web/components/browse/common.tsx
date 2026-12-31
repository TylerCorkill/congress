'use client';

import { RecordList } from '@congress/ui';
import { useDemoKey } from '@congress/core/store';
import { PARTY_ONE, STATES, day, join, partyKey } from '@congress/core/format';
import { memberHref } from '@congress/core/routes';
import { listRows, meetingStatusTone, recordOf, type RowConfig } from '@congress/core/browse/rows';
import { NameColumns } from '../NameColumns';
import { Empty, Pill } from '../ui';

// The web rendering of a Browse list's rows. The rows themselves (RowModel, RowConfig,
// useRowDetails and the status helpers) are plain data in @congress/core/browse/rows.

export {
  amendmentOutcome,
  cmteNames,
  keyFor,
  nominationId,
  nominationStatus,
  useRowDetails,
  type RowConfig,
  type RowModel,
} from '@congress/core/browse/rows';

// Records as a plain list: what the record pages' sub-lists draw (a collection's own page
// takes its rows, filtered, from useCollectionView).
export function ItemList<T, D>({ items, cfg, details, empty = 'Nothing found.' }: { items: T[]; cfg: RowConfig<T, D>; details: Map<string, D | null>; empty?: string }) {
  const demoKey = useDemoKey();
  const records = listRows(items, cfg, details, demoKey).map(recordOf);
  return records.length ? <RecordList records={records} /> : <Empty>{empty}</Empty>;
}

// ---------- shared row/card pieces ----------

type PersonRef = { bioguideId?: string; fullName?: string; firstName?: string; lastName?: string; state?: string; district?: number; party?: string; sponsorshipDate?: string; sponsorshipWithdrawnDate?: string };
/** Members by name in columns: the party beside the name, then the state and when they joined or withdrew. */
export function MemberCards({ list = [] }: { list?: PersonRef[] }) {
  return (
    <NameColumns
      rows={list.map((c, i) => ({
        key: `${c.bioguideId}-${i}`,
        name: String(c.fullName || `${c.firstName} ${c.lastName}`).replace(/\s*\[.*\]$/, ''),
        href: memberHref(c.bioguideId),
        party: partyKey(c.party),
        // A record with no party says nothing, not "Independent".
        tag: c.party ? PARTY_ONE[partyKey(c.party)] : '',
        note: join(
          c.state && `${STATES[c.state] ?? c.state}${c.district ? `, district ${c.district}` : ''}`,
          c.sponsorshipWithdrawnDate ? `withdrew ${day(c.sponsorshipWithdrawnDate)}` : c.sponsorshipDate && `joined ${day(c.sponsorshipDate)}`,
        ),
      }))}
    />
  );
}

// ---------- status pills ----------

export const MeetingStatusPill = ({ s }: { s?: string }) => <Pill tone={meetingStatusTone(s)}>{s}</Pill>;
