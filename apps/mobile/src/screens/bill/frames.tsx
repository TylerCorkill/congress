import { Pressable, View } from 'react-native';
import type { BillFact, BillTab } from '@congress/core/views/bill';
import { AT_A_GLANCE, RELATED_RECORDS } from '@congress/core/views/billWords';
import type { LinkedGroup, LinkedItem } from '@congress/core/ui';
import { FactList, Frame } from '@congress/ui';
import { MIN_TOUCH, Text, useTheme } from '@congress/ui/native';
import { useOpen } from '../kit';

// The frames beside (under, below 1100) the bill's story: "At a glance" (useBillPage().facts)
// and "Related records" (useBillPage().records), as apps/web/components/views/bill/frames.tsx.
// Each is left out when it has nothing.

/** An underlined link in a frame; hitSlop and the row's height give a thumb its 44pt. */
export function FrameLink({ text, name, onPress, testID, row = false, external = false }: { text: string; name?: string; onPress: () => void; testID?: string; row?: boolean; external?: boolean }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={name} accessibilityHint={external ? 'Opens outside the app' : undefined} onPress={onPress} hitSlop={10} testID={testID} style={({ pressed }) => [row && { minHeight: MIN_TOUCH, justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
      <Text tone="accent" style={{ textDecorationLine: 'underline' }}>
        {text}
      </Text>
    </Pressable>
  );
}

function FactValue({ fact, openTab }: { fact: BillFact; openTab: (t: BillTab) => void }) {
  const open = useOpen();
  const press = fact.tab ? () => openTab(fact.tab!) : fact.href ? () => open(fact.href!) : undefined;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 }}>
      {press ? <FrameLink text={fact.value} name={fact.name} onPress={press} testID={fact.label === 'Sponsor' ? 'sponsor-link' : undefined} /> : <Text>{fact.value}</Text>}
      {/* A word joiner keeps "(R-PA)" from breaking at its hyphen. */}
      {fact.note ? <Text>{fact.note.replace('-', '-\u2060')}</Text> : null}
    </View>
  );
}

function Item({ item }: { item: LinkedItem }) {
  const open = useOpen();
  return item.href ? (
    <FrameLink text={item.label} onPress={() => open(item.href!)} external={item.external} row />
  ) : (
    <Text style={{ paddingVertical: 10 }}>{item.label}</Text>
  );
}

export function billFrames({ facts, records, openTab }: { facts: BillFact[]; records: LinkedGroup[]; openTab: (t: BillTab) => void }) {
  if (!facts.length && !records.length) return undefined;
  return (
    <>
      {facts.length > 0 && (
        <Frame title={AT_A_GLANCE}>
          <FactList facts={facts.map((f) => ({ label: f.label, value: <FactValue fact={f} openTab={openTab} /> }))} />
        </Frame>
      )}
      {records.length > 0 && (
        <Frame title={RELATED_RECORDS}>
          {records.map((g) => (
            <Group key={g.section} group={g} />
          ))}
        </Frame>
      )}
    </>
  );
}

function Group({ group }: { group: LinkedGroup }) {
  const t = useTheme();
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: t.colors.border, paddingVertical: 12 }}>
      <Text token="small" tone="muted" accessibilityRole="header">
        {group.section}
      </Text>
      {group.items.map((it, i) => (
        <Item key={i} item={it} />
      ))}
    </View>
  );
}
