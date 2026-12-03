import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { byPartyRows, compareBlurb, compareRows, delegationRows, PARTY_COLOR, shareOfAreasRows, stateTiles } from '@congress/core/charts/fingerprint';
import type { Fingerprint, FPBill, FPMember } from '@congress/core/fingerprint';
import { displayName, PARTY_NAME, type PartyKey } from '@congress/core/format';
import { memberHref } from '@congress/core/routes';
import { Avatar, DivergingBars, Party, SegmentedControl, ShareBars, sharePct, StateTileMap } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { photoUrl } from '~/components/common';
import { LegendItems, Panel, PanelHead, RowLink, TextLink } from '../kit';

// The scope-specific panels of /fingerprint/{congress} (apps/web/components/fingerprint/
// panels.tsx): By party and By state (whole Congress), Share of each area (a party),
// Delegation and the comparison (a state). Data from @congress/core/charts/fingerprint.

export function ByParty({ fp, bills, partyHref }: { fp: Fingerprint; bills: FPBill[]; partyHref: (p: PartyKey) => string }) {
  const { rows, independents: ind } = useMemo(() => byPartyRows(fp, bills), [fp, bills]);
  return (
    <Panel label="By party">
      <PanelHead
        title="By party"
        blurb="Bills sponsored in the ten largest policy areas. Pick a side to open that party’s fingerprint."
        aside={
          <>
            <TextLink href={partyHref('D')} token="control" weight={400}>
              Democrats →
            </TextLink>
            <TextLink href={partyHref('R')} token="control" weight={400}>
              Republicans →
            </TextLink>
          </>
        }
      />
      <DivergingBars
        rows={rows}
        leftLabel="Democrats"
        rightLabel="Republicans"
        middleLabel="Policy area"
        leftColor={PARTY_COLOR.D}
        rightColor={PARTY_COLOR.R}
        caption="Bills sponsored by Democrats and Republicans in the ten largest policy areas"
      />
      <Text token="small" tone="muted">
        {ind ? (
          <>
            Independents sponsored {ind.toLocaleString()} bill{ind === 1 ? '' : 's'}, not shown here (
            <TextLink href={partyHref('I')} token="small" weight={400}>
              their fingerprint
            </TextLink>
            ).
          </>
        ) : (
          'No Independent sponsored a bill in this scope.'
        )}
      </Text>
    </Panel>
  );
}

export function ShareOfAreas({ fp, party, bills, all }: { fp: Fingerprint; party: PartyKey; bills: FPBill[]; all: FPBill[] }) {
  const rows = useMemo(() => shareOfAreasRows(fp, bills, all), [fp, bills, all]);
  return (
    <Panel label="Share of each area">
      <PanelHead title="Share of each area" blurb={`Of all bills in a policy area this Congress, the share ${PARTY_NAME[party]} sponsored. The line marks half. Areas with at least 20 bills.`} />
      <ShareBars rows={rows} color={PARTY_COLOR[party]} />
    </Panel>
  );
}

export function StateMap({ fp, members, bills, party, stateHref }: { fp: Fingerprint; members: FPMember[]; bills: FPBill[]; party: PartyKey | ''; stateHref: (s: string) => string }) {
  const [measure, setMeasure] = useState<'per' | 'total'>('per');
  // stateHref is rebuilt each render; the tiles only depend on the scope it encodes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tiles = useMemo(() => stateTiles(fp, members, bills, party, measure, stateHref), [fp, members, bills, party, measure]);
  return (
    <Panel label="By state">
      <PanelHead
        title="By state"
        blurb={
          party
            ? `Bills per ${{ D: 'Democratic', R: 'Republican', I: 'Independent' }[party]} member of each state’s delegation. A dash: none in the delegation. Pick a state for its fingerprint.`
            : measure === 'per'
              ? 'Bills per member of each state’s delegation, so large and small states compare. Pick a state for its fingerprint.'
              : 'Bills sponsored by each state’s delegation. Pick a state for its fingerprint.'
        }
        aside={
          <SegmentedControl
            aria-label="Measure"
            options={[
              ['per', 'Per member'],
              ['total', 'Total'],
            ]}
            value={measure}
            onChange={setMeasure}
          />
        }
      />
      <StateTileMap tiles={tiles} aria-label="States" legend={['Fewer', measure === 'per' ? 'More bills per member' : 'More bills']} />
    </Panel>
  );
}

export function Delegation({ fp, title, members, bills }: { fp: Fingerprint; title: string; members: FPMember[]; bills: FPBill[] }) {
  const t = useTheme();
  const rows = useMemo(() => delegationRows(fp, members, bills), [fp, members, bills]);
  return (
    <Panel padded={false} label={title}>
      <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 12 }}>
        <PanelHead title={title} blurb="Bills and resolutions each sponsored this Congress." />
      </View>
      {rows.map(({ m, n, tag, seat, fill }) => (
        <RowLink
          key={m.bioguideId}
          href={memberHref(m.bioguideId)}
          testID="member-row"
          label={`${displayName(m.name)}, ${tag}, ${seat}: ${n.toLocaleString()} bills`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border, paddingHorizontal: 20, paddingVertical: 12 }}
        >
          <Avatar url={photoUrl(m.bioguideId)} name={displayName(m.name)} />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <Text token="bodyLg" family="serif" weight={600} tone="accent">
                {displayName(m.name)}
              </Text>
              <Party style={{ alignSelf: 'center' }} party={m.party}>{tag}</Party>
            </View>
            <Text token="small" tone="muted">
              {seat}
            </Text>
          </View>
          {t.wide && (
            <View style={{ width: 128, height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: t.colors.surface2 }}>
              <View style={{ width: `${fill * 100}%`, height: '100%', borderRadius: 5, backgroundColor: t.color(PARTY_COLOR[m.party]) }} />
            </View>
          )}
          <Text weight={600} num style={{ width: 44, textAlign: 'right' }}>
            {n.toLocaleString()}
          </Text>
        </RowLink>
      ))}
      {!rows.length && (
        <Text tone="muted" style={{ paddingHorizontal: 24, paddingVertical: 16 }}>
          No one in this scope.
        </Text>
      )}
    </Panel>
  );
}

export function Compare({ fp, title, who, against, bills, base }: { fp: Fingerprint; title: string; who: string; against: string; bills: FPBill[]; base: FPBill[] }) {
  const c = useMemo(() => compareRows(fp, bills, base), [fp, bills, base]);
  const rows = c.rows.map((r) => ({
    ...r,
    text: (
      <Text token="small" tone="muted" num>
        <Text token="small" weight={600} num>
          {sharePct(r.value)}
        </Text>{' '}
        vs {sharePct(r.mark)}
      </Text>
    ),
  }));
  return (
    <Panel label={title}>
      <PanelHead title={title} blurb={compareBlurb(who, against)} />
      <LegendItems
        items={[
          { label: who, color: 'var(--accent)', shape: 'square' },
          { label: against.replace(/^the /, 'The '), color: 'var(--text)', shape: 'diamond' },
        ]}
      />
      <ShareBars rows={rows} color="var(--accent)" scale={c.scale} />
    </Panel>
  );
}
