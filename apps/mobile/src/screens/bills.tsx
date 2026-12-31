import { View } from 'react-native';
import { sponsorName, sponsorTag, stageText, supportersText, type BillLike, type SponsorLike, type WithStatus } from '@congress/core/bills';
import { fmtDate, label, lc } from '@congress/core/format';
import { billHref, memberHref } from '@congress/core/routes';
import type { BillStatus } from '@congress/core/sentences';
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

// What a row reads out, in order, without doubled full stops.
export const rowLabel = (parts: (string | false | null | undefined)[]) =>
  parts
    .filter(Boolean)
    .map((p) => (p as string).replace(/\.$/, ''))
    .join('. ');

// A row's status sentence after its date. Our sentences are never cut; official text stops at
// `lines`. No status, no line.
export function StatusLine({ status, date, lines, dateWeight }: { status: BillStatus | null; date?: string; lines?: number; dateWeight?: 700 }) {
  if (!status) return null;
  return (
    <Text token="small" tone="muted" numberOfLines={status.plain ? undefined : lines}>
      {date ? (
        <>
          <Text token="small" tone="muted" weight={dateWeight} num>
            {fmtDate(date)}
          </Text>
          {' · '}
        </>
      ) : null}
      {status.text}
    </Text>
  );
}

// A bill in a plain list (member screens): number, title, status sentence.
export function BillItem({ b, first, supporters, showSupporters = false }: { b: WithStatus<BillLike>; first: boolean; supporters?: number | null; showSupporters?: boolean }) {
  const t = useTheme();
  const type = lc(b.type);
  const name = label(type, b.number);
  const date = b.latestAction?.actionDate;
  return (
    <RowLink
      href={billHref(b.congress, type, b.number)}
      testID="bill-row"
      label={rowLabel([`${name}: ${b.title}`, b.status?.text, showSupporters && supporters !== undefined && supportersText(supporters), b.status && date && fmtDate(date)])}
      style={rowStyle(t, first)}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <Text weight={700} tone="accent" num>
          {name}
        </Text>
        {showSupporters && (
          <View style={{ marginLeft: 'auto' }}>
            <SupportersChip n={supporters} />
          </View>
        )}
      </View>
      <Text weight={500}>{b.title}</Text>
      <StatusLine status={b.status} date={date} lines={3} dateWeight={700} />
    </RowLink>
  );
}
