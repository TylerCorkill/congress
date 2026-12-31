import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { byPartyRows, compareBlurb, compareLineNote, compareRows, HALF_LINE_NOTE, PARTY_COLOR, shareOfAreasRows, stateTiles } from '@congress/core/charts/fingerprint';
import { displayName, PARTY_ONE } from '@congress/core/format';
import { stateName } from '@congress/core/fingerprint';
import { memberBillsLine } from '@congress/core/fingerprintWords';
import { partyState } from '@congress/core/memberList';
import { memberHref } from '@congress/core/routes';
import type { useFingerprintView } from '@congress/core/views/fingerprint';
import { DivergingBars, LinkButton, PartySplit, RadioGroup, RecordSection, ShareBars, sharePct, StateTileMap } from '@congress/ui';
import { keepTags, Text, useTheme } from '@congress/ui/native';
import { RowLink } from '../kit';

// The state, party and comparison sections of /fingerprint/{congress}, and a state's
// members (the website draws its own in apps/web/components/fingerprint/). Which sections,
// in what order and with what words come from useFingerprintView; the rows from
// @congress/core/charts/fingerprint.

type View_ = ReturnType<typeof useFingerprintView>;
export type FingerprintSectionsProps = Pick<View_, 'scope' | 'href'> & { view: NonNullable<View_['view']> };

const PARTY_TONE = { D: 'dem', R: 'rep', I: 'ind' } as const;

/** The sections of a choice, in order, each under a plain heading. */
export function FingerprintSections(props: FingerprintSectionsProps) {
  const { sections } = props.view;
  return (
    <View style={{ gap: 32 }}>
      {sections.map((section) => {
        if (section === 'map') return <StateSection key={section} {...props} />;
        // the party split and the two-sided bars are one section, "By party"
        if (section === 'partySplit') return null;
        if (section === 'bothParties') return <PartySection key={section} {...props} split={sections.includes('partySplit')} />;
        if (section === 'share') return <ShareSection key={section} {...props} />;
        return <CompareSection key={section} {...props} />;
      })}
    </View>
  );
}

function StateSection({ view, scope, href }: FingerprintSectionsProps) {
  const [measure, setMeasure] = useState<'total' | 'per'>('total');
  const { fp, members, bills, words } = view;
  // on a phone the tiles are too small for their numbers, which are read and in the legend
  const phone = useTheme().step === 'phone';
  // href is rebuilt each render; the tiles only depend on the scope it encodes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tiles = useMemo(() => stateTiles(fp, members, bills, scope.party, measure, (state) => href({ state, area: '', offset: 0 })), [fp, members, bills, scope.party, measure]);
  return (
    <RecordSection title={words.map.title} note={words.map.blurb[measure]}>
      <RadioGroup label={words.map.measureLabel} options={words.map.measures} value={measure} onChange={setMeasure} />
      <StateTileMap tiles={tiles} aria-label="States" unit={words.map.units[measure]} numbers={!phone} />
    </RecordSection>
  );
}

function PartySection({ view, split }: FingerprintSectionsProps & { split: boolean }) {
  const { fp, bills, words, partyCounts, partyLinks, independents } = view;
  const rows = useMemo(() => byPartyRows(fp, bills).rows, [fp, bills]);
  return (
    <RecordSection title={words.bothParties.title}>
      {split ? <PartySplit counts={partyCounts} /> : null}
      <Text token="small" tone="muted">
        {words.bothParties.blurb}
      </Text>
      <DivergingBars
        rows={rows}
        leftLabel="Democrats"
        rightLabel="Republicans"
        middleLabel="Policy area"
        leftColor={PARTY_COLOR.D}
        rightColor={PARTY_COLOR.R}
        caption="Bills sponsored by Democrats and Republicans in the ten largest policy areas"
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 }}>
        {partyLinks.map((l) => (
          <LinkButton key={l.party} variant="quiet" href={l.href}>
            {l.label}
          </LinkButton>
        ))}
      </View>
      <View style={{ alignItems: 'flex-start' }}>
        <Text token="small" tone="muted">
          {independents.text}
        </Text>
        {independents.link ? (
          <LinkButton variant="quiet" href={independents.link.href}>
            {independents.link.label}
          </LinkButton>
        ) : null}
      </View>
    </RecordSection>
  );
}

function ShareSection({ view, scope }: FingerprintSectionsProps) {
  const { fp, bills, congressBills, words } = view;
  const rows = useMemo(() => shareOfAreasRows(fp, bills, congressBills), [fp, bills, congressBills]);
  return (
    <RecordSection title={words.share.title} note={words.share.blurb}>
      {/* a share of each area is only shown for a party */}
      <ShareBars rows={rows} color={PARTY_COLOR[scope.party as keyof typeof PARTY_COLOR]} lineNote={HALF_LINE_NOTE} />
    </RecordSection>
  );
}

function CompareSection({ view }: FingerprintSectionsProps) {
  const { fp, bills, partyBase, words } = view;
  const { title, who, against } = words.compare;
  const c = useMemo(() => compareRows(fp, bills, partyBase), [fp, bills, partyBase]);
  const rows = c.rows.map((r) => ({
    ...r,
    text: (
      <Text token="small" tone="muted" num>
        <Text token="small" weight={700} num>
          {sharePct(r.value)}
        </Text>{' '}
        vs {sharePct(r.mark)}
      </Text>
    ),
  }));
  return (
    <RecordSection title={title} note={compareBlurb(who, against)}>
      <ShareBars rows={rows} color="var(--mark)" barLabel={who} lineNote={compareLineNote(against)} scale={c.scale} />
    </RecordSection>
  );
}

/** A state's members, most bills first: names without photos, the whole row opens the member.
 *  Nothing for the other choices. It goes below the chosen subject's bills. */
export function FingerprintMembers({ view }: Pick<FingerprintSectionsProps, 'view'>) {
  const t = useTheme();
  const { delegation, words } = view;
  if (!delegation) return null;
  return (
    <RecordSection title={words.members.title} note={words.members.blurb}>
      <View>
        {delegation.map(({ m, n, line }) => {
          const name = displayName(m.name);
          const tag = partyState(m);
          const second = memberBillsLine(n, line);
          return (
            <RowLink
              key={m.bioguideId}
              href={memberHref(m.bioguideId)}
              testID="member-row"
              label={[name, PARTY_ONE[m.party], stateName(m.state), second].join(', ')}
              style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.colors.border, paddingVertical: t.spacing.unit * 3 }}
            >
              <Text token="item" family="serif">
                {name}{' '}
                <Text token="small" weight={700} tone={PARTY_TONE[m.party]}>
                  {keepTags(tag)}
                </Text>
              </Text>
              <Text token="small" tone="muted">
                {second}
              </Text>
            </RowLink>
          );
        })}
      </View>
      {!delegation.length ? <Text tone="muted">{words.members.empty}</Text> : null}
    </RecordSection>
  );
}
