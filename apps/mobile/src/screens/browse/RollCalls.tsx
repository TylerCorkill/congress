import { useState } from 'react';
import { View } from 'react-native';
import { useCitedRollCall } from '@congress/core/browse/details';
import { safeUrl } from '@congress/core/format';
import { memberHref } from '@congress/core/routes';
import { VOTE_LABEL, type RollCall, type VoteCast, type VoteRef } from '@congress/core/votes';
import { Button, Loading, Party } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { LinkText, Panel, PanelHead } from './kit';

// The roll calls a record's actions cite (the web's RollCallsPanel in
// components/browse/details/shared.tsx): a link, Yea/Nay totals, a bar by party and,
// on demand, how each member voted.

const PARTY_COLOR = { D: 'var(--c-D)', R: 'var(--c-R)', I: 'var(--c-I)' } as const;
const ORDER: VoteCast[] = ['Yes', 'No', 'Present', 'Not Voting'];

function Breakdown({ data }: { data: RollCall }) {
  const t = useTheme();
  return (
    <View style={{ gap: 12 }}>
      {ORDER.map((v) => {
        const list = data.members.filter((m) => m.vote === v).sort((a, b) => a.name.localeCompare(b.name));
        if (!list.length) return null;
        return (
          <View key={v} style={{ gap: 4 }}>
            <Text token="label" tone={v === 'Yes' ? 'yes' : v === 'No' ? 'no' : 'muted'} caps accessibilityRole="header">
              {`${VOTE_LABEL[v]} · ${list.length}`}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 14 }}>
              {list.map((m) => (
                <View key={`${m.name}-${m.state}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexBasis: t.wide ? 220 : 150, flexGrow: 1 }}>
                  <Party party={m.party} />
                  {m.bioguideId ? (
                    <LinkText href={memberHref(m.bioguideId)} token="small">{`${m.name} (${m.state})`}</LinkText>
                  ) : (
                    <Text token="small" style={{ paddingVertical: 6 }}>{`${m.name} (${m.state})`}</Text>
                  )}
                </View>
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function RollCallSummary({ vref, first }: { vref: VoteRef; first: boolean }) {
  const t = useTheme();
  const { skip, data, error, isLoading, tally, bar, total, href, title, failure } = useCitedRollCall(vref);
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 8, borderTopWidth: first ? 0 : 1, borderColor: t.colors.border, paddingTop: first ? 0 : 12 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12 }}>
        <LinkText href={href}>{title}</LinkText>
        {tally && (
          <Text token="control" num style={{ marginLeft: 'auto' }}>
            <Text token="control" weight={700} tone="yes">{`${tally.all.Yes} Yea`}</Text>
            {' · '}
            <Text token="control" weight={700} tone="no">{`${tally.all.No} Nay`}</Text>
          </Text>
        )}
      </View>
      {vref.label ? (
        <Text token="control" tone="muted">
          {vref.label}
        </Text>
      ) : null}
      {skip ? (
        <Text token="small" tone="muted">
          The tally needs a congress.gov API key.
        </Text>
      ) : isLoading ? (
        <Loading msg="Loading the roll call…" />
      ) : error || !data ? (
        <View>
          <Text token="small" tone="muted">
            {failure}
          </Text>
          {safeUrl(vref.url) ? <LinkText href={vref.url}>Open the official roll call</LinkText> : null}
        </View>
      ) : (
        <>
          <View accessible accessibilityRole="image" accessibilityLabel={bar!.map((s) => s.label).join(', ')} style={{ flexDirection: 'row', height: 14, borderRadius: t.radii.tag, overflow: 'hidden', backgroundColor: t.colors.surface2 }}>
            {bar!.map((s) => (
              <View key={s.k} style={{ width: `${(s.n / total) * 100}%`, backgroundColor: s.party ? t.color(PARTY_COLOR[s.party]) : 'transparent', opacity: s.faint ? 0.35 : 1 }} />
            ))}
          </View>
          <Text token="small" tone="muted">
            Yea by party, then present or not voting, then Nay (lighter). {data.result}.
          </Text>
          <Button variant="quiet" onPress={() => setOpen((o) => !o)} style={{ alignSelf: 'flex-start' }}>
            {open ? 'Hide how each member voted' : 'How each member voted'}
          </Button>
          {open && <Breakdown data={data} />}
        </>
      )}
    </View>
  );
}

/** The roll calls a record cites; nothing while there are none. */
export function RollCallsPanel({ title, refs, loading, note }: { title: string; refs: VoteRef[]; loading: boolean; note?: string }) {
  if (!loading && !refs.length) return null;
  return (
    <Panel>
      <PanelHead title={title} blurb={note} />
      {loading ? <Loading /> : refs.map((v, i) => <RollCallSummary key={`${v.chamber}-${v.session}-${v.roll}`} vref={v} first={i === 0} />)}
    </Panel>
  );
}
