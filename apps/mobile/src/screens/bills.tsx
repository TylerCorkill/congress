import { View } from 'react-native';
import { billStage, sponsorName, sponsorTag, stageText, supportersText, type BillLike, type SponsorLike } from '@congress/core/bills';
import { fmtDate, label, lc } from '@congress/core/format';
import { billHref, memberHref } from '@congress/core/routes';
import { stageClass } from '@congress/core/status';
import { Party, Pill, type PillTone } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { RowLink, rowStyle, TextLink } from './kit';

// Bill pieces shared by the Bills list, the bill screen, search and member screens (the
// web's apps/web/components/bills.tsx).

export const BillStage = ({ stage }: { stage: string }) => <Pill tone={(stageClass(stage) || 'neutral') as PillTone}>{stageText(stage)}</Pill>;

// Sponsor name (a member link unless link is false) and party tag.
export function SponsorLine({ s, link = true }: { s: SponsorLike; link?: boolean }) {
  const name = sponsorName(s);
  const tag = sponsorTag(s);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, flexShrink: 1 }}>
      {link && s.bioguideId ? (
        // the View lets a long name wrap at large text sizes
        <View style={{ flexShrink: 1 }}>
          <TextLink href={memberHref(s.bioguideId)} testID="sponsor-link">
            {name}
          </TextLink>
        </View>
      ) : (
        <Text token="small" tone="muted" style={{ flexShrink: 1 }}>
          {name}
        </Text>
      )}
      {tag ? <Party style={{ alignSelf: 'center' }} party={s.party || tag}>{tag}</Party> : null}
    </View>
  );
}

// Supporters = sponsor + active cosponsors. undefined = still counting, null = unavailable.
export function SupportersChip({ n }: { n: number | null | undefined }) {
  if (n === undefined)
    return (
      <Text token="small" tone="muted" accessibilityLabel="Counting supporters">
        …
      </Text>
    );
  return (
    <View accessible accessibilityLabel={supportersText(n)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <PersonIcon />
      <Text token="small" weight={600} num>
        {n == null ? '–' : n.toLocaleString()}
      </Text>
    </View>
  );
}

// The web's person glyph (a head and shoulders), drawn with Views.
function PersonIcon() {
  const t = useTheme();
  const c = t.colors.muted;
  return (
    <View style={{ width: 12, height: 13, alignItems: 'center' }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, borderWidth: 1.4, borderColor: c }} />
      <View style={{ width: 11, height: 6, marginTop: 1, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderWidth: 1.4, borderBottomWidth: 0, borderColor: c }} />
    </View>
  );
}

// A bill in a plain list (member screens): number, title, latest action, stage.
export function BillItem({ b, first, supporters, showSupporters = false }: { b: BillLike; first: boolean; supporters?: number | null; showSupporters?: boolean }) {
  const t = useTheme();
  const type = lc(b.type);
  const name = label(type, b.number);
  const stage = billStage(b);
  const action = b.latestAction;
  return (
    <RowLink
      href={billHref(b.congress, type, b.number)}
      testID="bill-row"
      label={`${name}: ${b.title}. ${stageText(stage)}.${action ? ` ${fmtDate(action.actionDate)}: ${action.text}` : ''}`}
      style={rowStyle(t, first)}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text weight={700} tone="accent" num>
          {name}
        </Text>
        <View style={{ marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {showSupporters && <SupportersChip n={supporters} />}
          <BillStage stage={stage} />
        </View>
      </View>
      <Text weight={500}>{b.title}</Text>
      {action ? (
        <Text token="small" tone="muted" numberOfLines={3}>
          <Text token="small" weight={700} tone="muted">
            {fmtDate(action.actionDate)}
          </Text>{' '}
          · {action.text}
        </Text>
      ) : null}
    </RowLink>
  );
}
