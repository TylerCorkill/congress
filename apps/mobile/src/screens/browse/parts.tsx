import { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { uniqActions } from '@congress/core/browse/details';
import { shownText, type TextLink } from '@congress/core/browse/committees';
import { day, join } from '@congress/core/format';
import { memberHref } from '@congress/core/routes';
import { Empty, Party } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { ExtLinks } from '~/components/common';
import { CitedText, ListPanel, ListRow, NothingPublished, Panel, PanelHead, PanelState, useGo } from './kit';

// Pieces several Browse detail screens share (the web's details/shared.tsx and common.tsx).

type ActionItem = {
  actionDate?: string | null;
  actionTime?: string | null;
  text?: string | null;
  type?: string | null;
  committee?: { name?: string | null } | null;
  sourceSystem?: { name?: string | null } | null;
};

/** The Actions panel: date, then the text with its citations linked, newest first. */
export function ActionsPanel({ state, congress, title = 'Actions' }: { state: { data?: ActionItem[] | null; loading: boolean; error?: unknown }; congress: number; title?: string }) {
  const list = useMemo(() => uniqActions(state.data), [state.data]);
  return (
    <ListPanel
      title={title}
      aside={
        list.length ? (
          <Text token="small" tone="muted" num>
            {list.length.toLocaleString()}
          </Text>
        ) : null
      }
    >
      <PanelState state={state}>
        {() =>
          list.length ? (
            list.map((a, i) => {
              const sub = join(a.type, a.committee?.name, a.sourceSystem?.name);
              return (
                <ListRow key={i} first={i === 0}>
                  <Text token="control" tone="muted" num>
                    {day(a.actionDate)}
                    {a.actionTime ? ' · ' + a.actionTime.slice(0, 5) : ''}
                  </Text>
                  <CitedText text={a.text} congress={congress} date={a.actionDate} />
                  {sub ? (
                    <Text token="small" tone="muted">
                      {sub}
                    </Text>
                  ) : null}
                </ListRow>
              );
            })
          ) : (
            <Empty>No actions recorded.</Empty>
          )
        }
      </PanelState>
    </ListPanel>
  );
}

type PersonRef = { bioguideId?: string; fullName?: string; firstName?: string; lastName?: string; state?: string; district?: number; party?: string; sponsorshipDate?: string; sponsorshipWithdrawnDate?: string };

/** Cosponsors as member cards (party tag, name, state, when they joined). */
export function MemberCards({ list = [] }: { list?: PersonRef[] }) {
  const t = useTheme();
  const go = useGo();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {list.map((c, i) => {
        const name = String(c.fullName || `${c.firstName} ${c.lastName}`).replace(/\s*\[.*\]$/, '');
        const sub = join(
          c.state && `${c.state}${c.district ? '-' + c.district : ''}`,
          c.sponsorshipWithdrawnDate ? `withdrew ${day(c.sponsorshipWithdrawnDate)}` : c.sponsorshipDate && `joined ${day(c.sponsorshipDate)}`,
        );
        return (
          <Pressable
            key={`${c.bioguideId}-${i}`}
            accessibilityRole="link"
            accessibilityLabel={`${name}, ${c.party || ''}, ${sub}`}
            onPress={() => go(memberHref(c.bioguideId))}
            style={({ pressed }) => ({
              flexGrow: 1,
              flexBasis: t.wide ? 220 : 160,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              padding: 12,
              borderWidth: 1,
              borderColor: t.colors.border,
              borderRadius: t.radii.card,
              backgroundColor: pressed ? t.colors.surface2 : t.colors.surface,
            })}
          >
            <Party party={c.party} />
            <View style={{ flex: 1 }}>
              <Text token="control" weight={600} family="serif">
                {name}
              </Text>
              <Text token="small" tone="muted">
                {sub}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A record's text links (govinfo, congress.gov); "nothing published" when there are none. */
export function TextPanel({ title = 'Text', list, loading }: { title?: string; list: TextLink[]; loading?: boolean }) {
  const shown = shownText(list);
  if (loading) return null;
  if (!shown.length) return <NothingPublished what="No text has been published for this record yet." />;
  return (
    <Panel>
      <PanelHead title={title} blurb="Opens on govinfo or congress.gov" />
      <ExtLinks list={shown} />
    </Panel>
  );
}
