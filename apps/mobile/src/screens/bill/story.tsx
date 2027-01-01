import { createRef, useRef, useState, type ComponentRef, type RefObject } from 'react';
import { View } from 'react-native';
import { toError } from '@congress/core/fetching';
import { safeUrl } from '@congress/core/format';
import { useDemoKey } from '@congress/core/store';
import {
  allActionsLabel,
  BILL_SECTIONS,
  FEWER_ACTIONS,
  FIRST_ACTIONS,
  hasPartyVotes,
  HIDE_OTHER_VOTES,
  MORE_SUMMARY_LINK,
  NO_ACTIONS,
  otherVotesLabel,
  VOTE_COUNT,
  VOTE_MEMBERS_LINK,
  voteLine,
  voteListItem,
  WOULD_SOURCE,
  type BillActionRow,
  type BillVoteRow,
  type useBillVoteSection,
  type WhatItWouldDo,
} from '@congress/core/views/bill';
import {
  ACTIONS_FAILED,
  LOADING_ROLL_CALLS,
  OFFICIAL_ROLL_CALL,
  sectionLoading,
  SUMMARY_FAILED,
  VOTES_FAILED,
  YES_SHARE_CHART,
  YES_SHARE_NOTE,
  YES_SHARE_TITLE,
} from '@congress/core/views/billWords';
import { ActionList, Button, Loading, LoadingRows, Notice, PartyVoteTable, RecordSection, VoteListRow } from '@congress/ui';
import { MIN_TOUCH, Text, useTheme } from '@congress/ui/native';
import { VoteChart } from '~/charts';
import { openExternal } from '~/components/common';
import { CitedText, KeyRequired, useOpen, useScrollTo } from '../kit';
import { Part } from '../refreshFailed';

// The bill screen's three sections: "What it would do", "The vote" and "How it got here"
// (apps/web/components/views/bill/story.tsx). What they say and when comes from
// @congress/core/views/bill and views/billWords.

type ViewRef = RefObject<ComponentRef<typeof View> | null>;

// A link on its own line: underlined, at least 44pt tall.
export function LineLink({ text, onPress, testID, weight }: { text: string; onPress: () => void; testID?: string; weight?: 700 }) {
  return (
    <Text
      accessibilityRole="link"
      onPress={onPress}
      testID={testID}
      tone="accent"
      weight={weight}
      style={{ alignSelf: 'flex-start', minHeight: MIN_TOUCH, paddingVertical: 10, textDecorationLine: 'underline' }}
    >
      {text}
    </Text>
  );
}

// A section that didn't load: its own message, and a way to try again.
function Failed({ title, error, onRetry }: { title: string; error?: unknown; onRetry: () => void }) {
  return (
    <Notice urgent title={title} action={<Button onPress={onRetry}>Try again</Button>}>
      {toError(error).message}
    </Notice>
  );
}

// The screen leaves a section out when it has nothing to say.
export function WouldSection({ would, onSummaries, onRetry }: { would: WhatItWouldDo; onSummaries: () => void; onRetry: () => void }) {
  return (
    <RecordSection title={BILL_SECTIONS.would}>
      <Part
        state={{ loading: would.status === 'loading', error: would.status === 'error' ? would.error : would.refreshError, data: would.status === 'ready' ? would.text : undefined }}
        title={SUMMARY_FAILED}
        label={sectionLoading(BILL_SECTIONS.would)}
        onRetry={would.retry ?? onRetry}
      >
        {() => (
        <View style={{ gap: 12 }}>
          <Text token="reading" family="serif">
            {would.text}
          </Text>
          <Text token="small" tone="muted">
            {WOULD_SOURCE[would.source!]}
          </Text>
          {would.more && <LineLink text={MORE_SUMMARY_LINK} onPress={onSummaries} />}
        </View>
        )}
      </Part>
    </RecordSection>
  );
}

// The chosen roll call: which it is, how the parties split and the way to each member's vote.
function ChosenVote({ row }: { row: BillVoteRow }) {
  const open = useOpen();
  const official = safeUrl(row.officialHref);
  return (
    <View style={{ gap: 16 }}>
      <Text token="small" tone="muted" num>
        {voteLine(row)}
      </Text>
      {row.status === 'loading' && <LoadingRows label={`Loading ${row.number}`} />}
      {row.status === 'error' && <Notice urgent>{row.failedText}</Notice>}
      {/* 'link' is the demo key: no counts are fetched. */}
      {row.status === 'link' && <KeyRequired what={VOTE_COUNT} />}
      {row.splitSentence ? (
        <Text token="lede" family="serif">
          {row.splitSentence}
        </Text>
      ) : null}
      {row.parties && hasPartyVotes(row.parties) && <PartyVoteTable parties={row.parties.map(({ nv, ...p }) => ({ ...p, notVoting: nv }))} />}
      {!row.noPage && <LineLink text={VOTE_MEMBERS_LINK} onPress={() => open(row.href)} testID="vote-link" />}
      {official && <LineLink text={OFFICIAL_ROLL_CALL} onPress={() => openExternal(official)} />}
    </View>
  );
}

export function VoteSection({
  section,
  unrecorded,
  status,
  error,
  onRetry,
  open,
  setOpen,
  scrollTo,
}: {
  section: ReturnType<typeof useBillVoteSection>;
  /** Said when a chamber passed the bill without a recorded vote. */
  unrecorded?: string;
  status: 'loading' | 'error' | 'ready';
  error?: unknown;
  onRetry: () => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  scrollTo: (ref: ViewRef) => void;
}) {
  const t = useTheme();
  const demoKey = useDemoKey();
  const { chosen, others, chart } = section;
  // One view per vote, for the chart's "scroll to it".
  const [refs] = useState(() => new Map<string, ViewRef>());
  const refOf = (key: string) => {
    let ref = refs.get(key);
    if (!ref) refs.set(key, (ref = createRef<ComponentRef<typeof View>>()));
    return ref;
  };
  return (
    <RecordSection title={BILL_SECTIONS.vote}>
      {status === 'loading' ? (
        <LoadingRows label={sectionLoading(BILL_SECTIONS.vote)} />
      ) : status === 'error' ? (
        <Failed title={VOTES_FAILED} error={error} onRetry={onRetry} />
      ) : !chosen ? (
        <Text token="lede" family="serif">
          {unrecorded}
        </Text>
      ) : (
        <View style={{ gap: 20 }}>
          <View ref={refOf(chosen.key)} collapsable={false}>
            <ChosenVote row={chosen} />
          </View>
          {others.length > 0 && (
            <View style={{ alignSelf: 'flex-start' }}>
              <Button onPress={() => setOpen(!open)} testID="other-votes" aria-expanded={open}>
                {open ? HIDE_OTHER_VOTES : otherVotesLabel(others.length)}
              </Button>
            </View>
          )}
          {open && others.length > 0 && (
            <>
              {demoKey ? (
                <KeyRequired what={YES_SHARE_CHART} />
              ) : chart.rows.length >= 2 ? (
                <View style={{ gap: 8 }}>
                  <Text weight={700} accessibilityRole="header">
                    {YES_SHARE_TITLE}
                  </Text>
                  <Text token="small" tone="muted">
                    {YES_SHARE_NOTE}
                  </Text>
                  <VoteChart votes={chart.rows} onSelect={(i) => scrollTo(refOf(chart.keys[i]))} />
                </View>
              ) : (
                chart.loading && <Loading msg={LOADING_ROLL_CALLS} />
              )}
              <View role="list" style={{ borderBottomWidth: 1, borderBottomColor: t.colors.border }}>
                {others.map((row) => {
                  const { key, ...item } = voteListItem(row);
                  return (
                    <View key={key} ref={refOf(key)} collapsable={false}>
                      <VoteListRow {...item} testID="vote-link" />
                    </View>
                  );
                })}
              </View>
            </>
          )}
        </View>
      )}
    </RecordSection>
  );
}

function CommitteeLinks({ committees }: { committees: BillActionRow['committees'] }) {
  const open = useOpen();
  return (
    <Text token="small" tone="muted">
      {committees.map((c, i) => (
        <Text key={i} token="small" tone={c.href ? 'accent' : 'muted'} accessibilityRole={c.href ? 'link' : undefined} onPress={c.href ? () => open(c.href!) : undefined}>
          {i > 0 ? ', ' : ''}
          {c.name}
        </Text>
      ))}
    </Text>
  );
}

export function StorySection({
  status,
  error,
  onRetry,
  rows,
  congress,
  before,
  after,
}: {
  status: 'loading' | 'error' | 'ready';
  error?: unknown;
  onRetry: () => void;
  rows: BillActionRow[];
  congress: number;
  /** The progress strip, above the list, and the chart, below it. */
  before: React.ReactNode;
  after: React.ReactNode;
}) {
  const [all, setAll] = useState(false);
  const scrollTo = useScrollTo();
  const list = useRef<ComponentRef<typeof View>>(null);
  // Closing the list takes its height from above the reader, who would be left that much
  // further down the page: go back to where the list starts.
  const toggle = () => {
    if (all) scrollTo(list, false);
    setAll(!all);
  };
  return (
    <RecordSection title={BILL_SECTIONS.story}>
      <Part state={{ loading: status === 'loading', error, data: status === 'ready' || undefined }} title={ACTIONS_FAILED} label={sectionLoading(BILL_SECTIONS.story)} onRetry={onRetry}>
        {() => (
        <View style={{ gap: 24 }}>
          {before}
          {rows.length ? (
            <View ref={list} collapsable={false}>
              <ActionList
                actions={(all ? rows : rows.slice(0, FIRST_ACTIONS)).map((a) => ({
                  date: a.date,
                  text: <CitedText key="text" text={a.text} congress={congress} date={a.isoDate} token="reading" family="serif" />,
                  official: a.official && <CitedText text={a.official} congress={congress} date={a.isoDate} token="small" tone="muted" />,
                  chamber: a.chamber,
                  meta: a.committees.length ? <CommitteeLinks key="meta" committees={a.committees} /> : null,
                }))}
              />
            </View>
          ) : (
            <Text tone="muted">{NO_ACTIONS}</Text>
          )}
          {rows.length > FIRST_ACTIONS && (
            <View style={{ alignSelf: 'flex-start' }}>
              <Button variant="quiet" onPress={toggle} testID="all-actions" aria-expanded={all}>
                {all ? FEWER_ACTIONS : allActionsLabel(rows.length)}
              </Button>
            </View>
          )}
          {after}
        </View>
        )}
      </Part>
    </RecordSection>
  );
}
