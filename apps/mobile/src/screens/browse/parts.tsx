import { useMemo } from 'react';
import { View } from 'react-native';
import { uniqActions } from '@congress/core/browse/details';
import { shownText, type TextLink } from '@congress/core/browse/committees';
import { day, join, PARTY_ONE, partyKey, STATES } from '@congress/core/format';
import { splitColumns } from '@congress/core/memberList';
import { memberHref } from '@congress/core/routes';
import { ActionList, Empty } from '@congress/ui';
import { Text, useLargeText, useTheme } from '@congress/ui/native';
import { ExtLinks } from '~/components/common';
import { CitedText, RowLink } from '../kit';
import { ListPanel, PanelState } from './kit';

// Pieces several Browse detail screens share (the web's details/shared.tsx and common.tsx).

type ActionItem = {
  actionDate?: string | null;
  actionTime?: string | null;
  text?: string | null;
  type?: string | null;
  committee?: { name?: string | null } | null;
  sourceSystem?: { name?: string | null } | null;
};

/**
 * The Actions panel: date, then the text with its citations linked, newest first as the API gives
 * them; under each, muted: the time, kind, committee and source.
 */
export function ActionsPanel({ state, congress, title = 'Actions', onRetry }: { state: { data?: ActionItem[] | null; loading: boolean; error?: unknown }; congress: number; title?: string; onRetry?: () => void }) {
  const list = useMemo(() => uniqActions(state.data), [state.data]);
  return (
    <ListPanel
      title={title}
      aside={
        list.length ? (
          <Text token="small" tone="muted" num>
            {`${list.length.toLocaleString()} ${list.length === 1 ? 'action' : 'actions'}`}
          </Text>
        ) : null
      }
    >
      <PanelState state={state} onRetry={onRetry}>
        {() =>
          list.length ? (
            <ActionList
              actions={list.map((a) => ({
                date: day(a.actionDate),
                text: <CitedText text={a.text} congress={congress} date={a.actionDate} token="reading" family="serif" />,
                meta: join(a.actionTime?.slice(0, 5), a.type, a.committee?.name, a.sourceSystem?.name) || undefined,
              }))}
            />
          ) : (
            <Empty>No actions recorded.</Empty>
          )
        }
      </PanelState>
    </ListPanel>
  );
}

type PersonRef = { bioguideId?: string; fullName?: string; firstName?: string; lastName?: string; state?: string; district?: number; party?: string; sponsorshipDate?: string; sponsorshipWithdrawnDate?: string };

/**
 * Members by name (the web's MemberCards): the party in words beside the name, then the state
 * and when they joined or withdrew. Read down one column on a phone, two from a tablet up.
 */
export function MemberCards({ list = [] }: { list?: PersonRef[] }) {
  const t = useTheme();
  const large = useLargeText();
  const count = t.step === 'phone' || large ? 1 : 2;
  const rows = list.map((c, i) => ({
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
  }));
  return (
    // Keyed: Android keeps the old widths when the number of columns changes with a rotation.
    <View key={count} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.unit * 6 }}>
      {splitColumns(rows, count).map((column, i) => (
        <View key={i} testID="name-column" style={{ flex: 1, minWidth: 0 }}>
          {column.map((r) => (
            <RowLink
              key={r.key}
              href={r.href}
              label={[r.name, r.tag, r.note].filter(Boolean).join(', ')}
              style={{ borderBottomWidth: 1, borderBottomColor: t.colors.border, paddingVertical: 12 }}
            >
              <Text token="item" family="serif">
                {r.name}
                {r.tag ? (
                  <Text token="small" weight={700} tone={r.party === 'D' ? 'dem' : r.party === 'R' ? 'rep' : 'ind'}>
                    {` ${r.tag}`}
                  </Text>
                ) : null}
              </Text>
              {r.note ? (
                <Text token="small" tone="muted">
                  {r.note}
                </Text>
              ) : null}
            </RowLink>
          ))}
        </View>
      ))}
    </View>
  );
}

/** A record's text links (govinfo, congress.gov), or the line saying none has been published. */
export function TextPanel({ title = 'Text', list, loading = false, error, onRetry }: { title?: string; list: TextLink[]; loading?: boolean; error?: unknown; onRetry?: () => void }) {
  const shown = shownText(list);
  return (
    <ListPanel title={title} blurb={!loading && !error && shown.length ? 'Opens on govinfo or congress.gov' : undefined}>
      <PanelState state={{ loading, error }} onRetry={onRetry}>
        {() => (shown.length ? <ExtLinks list={shown} /> : <Text tone="muted">No text has been published for this record yet.</Text>)}
      </PanelState>
    </ListPanel>
  );
}
