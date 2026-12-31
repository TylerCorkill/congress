import { useState } from 'react';
import { View } from 'react-native';
import { useCitedRollCall } from '@congress/core/browse/details';
import { safeUrl } from '@congress/core/format';
import type { VoteRef } from '@congress/core/votes';
import { Button, LoadingRows, Notice, PartyVoteTable, RecordSection, VoteTotals } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { openExternal } from '~/components/common';
import { RowLink } from '../kit';
import { MemberVoteList } from '../votes/parts';

// The roll calls a record's actions cite (the web's RollCallsPanel in
// components/browse/details/shared.tsx): a link, the Yes and No totals, the party table and, on
// request, how each member voted.

function RollCallSummary({ vref, first }: { vref: VoteRef; first: boolean }) {
  const t = useTheme();
  const { skip, data, error, isLoading, tally, parties, neither, href, title, failure, retry } = useCitedRollCall(vref);
  const [open, setOpen] = useState(false);
  // A roll call with no members could not be read: its zeros would say no one voted.
  const read = !error && !!data?.members.length;
  const note = vref.label || (read && data.question);
  return (
    <View style={{ gap: 16, borderTopWidth: first ? 0 : 1, borderColor: t.colors.border, paddingTop: first ? 0 : 20 }}>
      <RowLink href={href} label={title} style={{ justifyContent: 'center' }}>
        <Text token="item" family="serif" accessibilityRole="header" style={{ textDecorationLine: 'underline' }}>
          {title}
        </Text>
      </RowLink>
      {note ? (
        <Text token="small" tone="muted">
          {note}
        </Text>
      ) : null}
      {skip ? (
        <Text token="small" tone="muted">
          The tally needs a congress.gov API key.
        </Text>
      ) : isLoading ? (
        <LoadingRows rows={2} label="Loading the roll call…" />
      ) : !read ? (
        <>
          <Notice urgent action={retry && <Button onPress={retry}>Try again</Button>}>
            {failure}
          </Notice>
          <OfficialLink url={vref.url} label="Open the official roll call" />
        </>
      ) : (
        <>
          {data.result || neither ? (
            <Text token="small" tone="muted">
              {[data.result && `${data.result.replace(/\.$/, '')}.`, neither].filter(Boolean).join(' ')}
            </Text>
          ) : null}
          {/* A quorum call or a Speaker election has no yes or no. */}
          {tally!.all.Yes || tally!.all.No ? <VoteTotals yes={tally!.all.Yes} no={tally!.all.No} /> : null}
          {parties.some((p) => p.yes || p.no || p.present) && <PartyVoteTable parties={parties.map(({ nv, ...p }) => ({ ...p, notVoting: nv }))} />}
          <Button variant="quiet" onPress={() => setOpen((o) => !o)} aria-expanded={open} style={{ alignSelf: 'flex-start' }}>
            {open ? 'Hide how each member voted' : 'How each member voted'}
          </Button>
          {open && <MemberVoteList members={data.members} />}
          <OfficialLink url={data.source} label="Official roll call" />
        </>
      )}
    </View>
  );
}

// The official record, outside the app; nothing without a usable address.
function OfficialLink({ url, label }: { url?: string; label: string }) {
  const href = safeUrl(url);
  if (!href) return null;
  return (
    <Button variant="quiet" onPress={() => openExternal(href)} accessibilityHint="Opens outside the app" style={{ alignSelf: 'flex-start' }}>
      {`${label} \u2197\uFE0E`}
    </Button>
  );
}

/** The roll calls a record cites; nothing while there are none. */
export function RollCallsPanel({ title, refs, loading, note }: { title: string; refs: VoteRef[]; loading: boolean; note?: string }) {
  if (!loading && !refs.length) return null;
  return (
    <RecordSection title={title} note={note}>
      {loading ? (
        <LoadingRows label="Loading the roll calls…" />
      ) : (
        <View style={{ gap: 20 }}>
          {refs.map((v, i) => (
            <RollCallSummary key={`${v.chamber}-${v.session}-${v.roll}`} vref={v} first={i === 0} />
          ))}
        </View>
      )}
    </RecordSection>
  );
}
