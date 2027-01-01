import { type ReactNode } from 'react';
import { View } from 'react-native';
import { toError } from '@congress/core/fetching';
import { useNavigator } from '@congress/core/nav';
import { Button, Notice, RecordSection } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { openExternal } from '~/components/common';
import { Part, type PartState } from '../refreshFailed';

// Building blocks of the Browse screens' lists and charts. A record page's own pieces are in
// pageParts.tsx, the shared ones in ../kit.tsx.

/** Open an href: an app path through the Navigator, an http(s) URL in the browser sheet. */
export function useGo() {
  const nav = useNavigator();
  return (href: string | null | undefined) => {
    if (!href) return;
    if (/^https?:/i.test(href)) openExternal(href);
    else nav.push(href);
  };
}

/** A surface card. */
export function Panel({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <View
      style={[
        { backgroundColor: t.colors.surface, borderColor: t.colors.border, borderWidth: 1, borderRadius: t.radii.card, overflow: 'hidden', padding: t.spacing.group, gap: 12 },
        t.shadow.card,
      ]}
    >
      {children}
    </View>
  );
}

/** A card's title row: heading and muted blurb. */
export function PanelHead({ title, blurb }: { title: string; blurb: string }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 12, rowGap: 6 }}>
      <Text token="heading" accessibilityRole="header">
        {title}
      </Text>
      <Text token="small" tone="muted">
        {blurb}
      </Text>
    </View>
  );
}

/** A request that failed, with a way to try it again when there is one. */
export function Failed({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Notice urgent action={onRetry && <Button onPress={onRetry}>Try again</Button>}>
      {toError(error).message}
    </Notice>
  );
}

/** A section under a rule, for lists (Nominees, Amendments, Text): no card. `blurb` and `aside` sit under the heading. */
export function ListPanel({ title, aside, blurb, children }: { title: string; aside?: ReactNode; blurb?: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ borderTopWidth: 1, borderTopColor: t.colors.borderStrong, paddingTop: 20 }}>
      <RecordSection title={title}>
        {blurb ? (
          <Text token="small" tone="muted">
            {blurb}
          </Text>
        ) : null}
        {aside}
        <View>{children}</View>
      </RecordSection>
    </View>
  );
}

/** A panel's body while its sub-list loads or after it failed. "Try again" reads that list
 * alone when the list can (`state.retry`), else what `onRetry` does. */
export function PanelState({ state, onRetry, children }: { state: PartState & { retry?: () => void }; onRetry?: () => void; children: () => ReactNode }) {
  return (
    <Part state={state} onRetry={state.retry ?? onRetry}>
      {children}
    </Part>
  );
}
