import { useCallback, useEffect, useRef, type ComponentRef } from 'react';
import { Pressable, View } from 'react-native';
import type { SponsoredItem } from '@congress/api/types';
import type { billListRow } from '@congress/core/bills';
import { toError } from '@congress/core/fetching';
import { ordinal, type PartyKey } from '@congress/core/format';
import { FILTER_PAGE, termFacts, useMember, useMemberFingerprint, type MemberFact, type MemberParams, type MemberTab } from '@congress/core/views/member';
import { Button, DetailLayout, Empty, FactList, Frame, LinkButton, Loading, LoadingRows, Notice, Pager, partyOf, RecordHero, RecordList, RecordSection, Select, Tab, TabList, TabPanel, Tabs, type ListRecord } from '@congress/ui';
import { Text, useTheme } from '@congress/ui/native';
import { ErrorBox } from '~/components/common';
import { FingerprintCharts } from './fingerprint/shared';
import { KeyRequired, Panel, PanelHead, ScreenScroll, SourceCard, TextLink, useOpen, useScrollTo } from './kit';
import { VoteBody } from './votes/RollCallScreens';

// A member (/member/{id}?tab=&offset=&fp=): useMember / useMemberFingerprint
// (@congress/core/views/member) drawn natively, a record page like the web's MemberView: the
// title band with the portrait, the Sponsored / Cosponsored lists (which a subject of the
// fingerprint swaps for its own), the fingerprint, then the "At a glance" and "Terms" frames
// (beside them from 1100) and the source. Pull to refresh reloads the member and the list.

export function MemberScreen(props: MemberParams) {
  const v = useMember(props);
  const { id } = props;
  const member = v.member;
  return (
    <ScreenScroll
      title={member?.name ?? id}
      share={false}
      band={
        member ? (
          <RecordHero
            number={member.seat}
            title={member.name}
            status={member.service}
            portrait={{ url: member.photo, name: member.name }}
            actions={<LinkButton href={`https://www.congress.gov/member/${id}`}>Open on congress.gov</LinkButton>}
          />
        ) : undefined
      }
      onRefresh={v.refresh}
      refreshing={v.refreshing}
      testID="member-screen"
    >
      {v.status === 'loading' ? <LoadingRows label="Loading member…" /> : !member ? <MemberError error={v.error} onRetry={v.refresh} /> : <MemberBody v={v} />}
    </ScreenScroll>
  );
}

type V = ReturnType<typeof useMember>;

// A member that isn't there has nothing to try again.
function MemberError({ error, onRetry }: { error: V['error']; onRetry: () => void }) {
  const missing = typeof error === 'string' || (!!error && 'status' in error && error.status === 404);
  return (
    <Notice urgent title={missing ? 'Member not found' : 'This member can’t be shown'} action={!missing && <Button onPress={onRetry}>Try again</Button>}>
      {toError(error).message}
    </Notice>
  );
}

const TABS: [MemberTab, string][] = [
  ['sponsored', 'Sponsored'],
  ['cosponsored', 'Cosponsored'],
];

function MemberBody({ v }: { v: V }) {
  const t = useTheme();
  const { id, tab, offset, fp, demoKey, listQ, filtered } = v;
  const { facts, terms, total, sponsoredCount, rows, tabCounts } = v.member!;
  const scrollTo = useScrollTo();
  const listRef = useRef<ComponentRef<typeof View>>(null);
  const shownOffset = useRef(offset);
  const jump = useRef<ReturnType<typeof setTimeout>>(undefined);
  const toList = useCallback(() => scrollTo(listRef, false), [scrollTo]);

  // A new page starts at the top of the list, not where the last one ended.
  useEffect(() => {
    if (shownOffset.current === offset) return;
    shownOffset.current = offset;
    toList();
  }, [offset, toList]);
  useEffect(() => () => clearTimeout(jump.current), []);

  const termList = termFacts(terms);
  const frames =
    facts.length || termList.length ? (
      <>
        {facts.length > 0 && (
          <Frame title="At a glance">
            <FactList facts={facts.map((f) => ({ label: f.label, value: <FactValue {...f} /> }))} />
          </Frame>
        )}
        {termList.length > 0 && (
          <Frame title="Terms">
            <FactList facts={termList} />
          </Frame>
        )}
      </>
    ) : undefined;

  return (
    <VoteBody>
      <DetailLayout aside={frames}>
        <View ref={listRef} collapsable={false}>
          <RecordSection title="Legislation">
            <Tabs selectedKey={filtered ? 'sponsored' : tab} onSelectionChange={(k) => v.setTab(k as MemberTab)}>
              <TabList aria-label="Legislation">
                {TABS.map(([key, label]) => (
                  <Tab key={key} id={key} count={tabCounts[key].toLocaleString()}>
                    {label}
                  </Tab>
                ))}
              </TabList>
              {TABS.map(([key]) => (
                <TabPanel key={key} id={key}>
                  {filtered ? (
                    <View style={{ gap: 12 }}>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12, paddingTop: 12 }}>
                        <View accessibilityLiveRegion="polite" style={{ flexGrow: 1, flexBasis: 200 }}>
                          <Text>{filtered.note}</Text>
                        </View>
                        <Button onPress={v.clearPick} testID="show-all">
                          Show all
                        </Button>
                      </View>
                      <RecordList records={records(filtered.rows.slice(0, filtered.shown))} statusLayout="sentence" />
                      {filtered.rows.length > filtered.shown && (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
                          <Text tone="muted" num style={{ flexGrow: 1 }}>
                            Showing {filtered.shown.toLocaleString()} of {filtered.rows.length.toLocaleString()}
                          </Text>
                          <Button onPress={v.showMore}>{`Show ${Math.min(FILTER_PAGE, filtered.rows.length - filtered.shown).toLocaleString()} more`}</Button>
                        </View>
                      )}
                    </View>
                  ) : listQ.isFetching && !listQ.data ? (
                    <LoadingRows rows={6} label="Loading bills…" />
                  ) : listQ.error ? (
                    <View style={{ paddingTop: 12 }}>
                      <Notice urgent title="These bills can’t be shown" action={<Button onPress={() => void listQ.refetch()}>Try again</Button>}>
                        {toError(listQ.error).message}
                      </Notice>
                    </View>
                  ) : (
                    <View style={{ gap: t.spacing.unit * 3 }}>
                      {rows.length ? <RecordList records={records(rows)} statusLayout="sentence" /> : <Empty>No {key} bills.</Empty>}
                      <Pager offset={offset} size={v.pageSize} total={total} hrefFor={(o) => v.tabHref(tab, o)} labels={['Newer', 'Older']} />
                    </View>
                  )}
                </TabPanel>
              ))}
            </Tabs>
          </RecordSection>
        </View>
        {sponsoredCount > 0 &&
          (demoKey ? (
            <Panel>
              <PanelHead title="Legislative fingerprint" />
              <KeyRequired what="The legislative fingerprint" />
            </Panel>
          ) : (
            <Fingerprint
              id={id}
              total={sponsoredCount}
              state={v.member!.stateCode}
              party={v.member!.partyKey}
              fp={fp}
              onCongress={v.setFingerprintCongress}
              picked={v.fpPick}
              onPick={(k, list, note) => {
                v.pick(k, list, note);
                // once the list is there: jump up to it, at once
                if (k) jump.current = setTimeout(toList, 50);
              }}
            />
          ))}
      </DetailLayout>
      <SourceCard apiPath={`member/${id}`} framed={false} />
    </VoteBody>
  );
}

// A sentence is never cut; official wording stops at three lines.
const records = (rows: ReturnType<typeof billListRow>[]): ListRecord[] =>
  rows.map(({ status, ...row }) => ({
    ...row,
    testID: 'bill-row',
    status: status && (status.plain ? status.text : <Text numberOfLines={3}>{status.text}</Text>),
  }));

// An "At a glance" value: the party in its colour, a link where there is somewhere to go.
const PARTY_TONE = { D: 'dem', R: 'rep', I: 'ind' } as const;

function FactValue({ label, value, href }: MemberFact) {
  const open = useOpen();
  if (label === 'Party')
    return (
      <Text weight={700} tone={PARTY_TONE[partyOf(value)]}>
        {value}
      </Text>
    );
  if (!href) return <Text>{value}</Text>;
  return (
    <Pressable accessibilityRole="link" onPress={() => open(href)} hitSlop={10}>
      <Text tone="accent" style={{ textDecorationLine: 'underline' }}>
        {value}
      </Text>
    </Pressable>
  );
}

// Sponsored bills by policy area, where they stand, and when they were introduced: across
// the whole career (fp = 0, the default) or one Congress.
function Fingerprint({
  id,
  total,
  state,
  party,
  fp,
  onCongress,
  picked,
  onPick,
}: {
  id: string;
  total: number;
  state: string;
  party: PartyKey | null;
  fp: number;
  onCongress: (congress: number) => void;
  picked: string | null;
  onPick: (key: string | null, list: SponsoredItem[], note: string) => void;
}) {
  const f = useMemberFingerprint({ id, total, state, party, fp });
  const { q, usable, congress } = f;
  if (q.loading)
    return (
      <Panel>
        <Loading msg={total > 500 ? `Loading ${total.toLocaleString()} sponsored items…` : 'Loading sponsored bills…'} />
      </Panel>
    );
  if (q.error)
    return (
      <Panel>
        <ErrorBox error={q.error} />
      </Panel>
    );
  if (!usable.length) return null;

  const compare = f.compare ? (
    <Text token="small" tone="muted">
      {f.compare.lead}
      {f.compare.links.map((l, i) => (
        <Text key={l.href} token="small" tone="muted">
          {i > 0 ? ' / ' : ''}
          <TextLink href={l.href} token="small" weight={400}>
            {l.label}
          </TextLink>
        </Text>
      ))}
    </Text>
  ) : null;

  return (
    <Panel label="Legislative fingerprint">
      <PanelHead
        title="Legislative fingerprint"
        blurb={f.blurb.replace('Click a tile', 'Tap a tile')}
        aside={
          usable.length > 1 ? (
            <View style={{ flex: 1 }}>
              <Select aria-label="Congress" options={f.congressOptions} value={congress == null ? 'all' : String(congress)} onChange={(c) => onCongress(c === 'all' ? 0 : Number(c))} />
            </View>
          ) : (
            <Text token="small" tone="muted">
              {ordinal(f.oldest)} Congress
            </Text>
          )
        }
      />
      <FingerprintCharts
        items={f.items}
        congress={congress}
        now={f.now}
        picked={picked}
        extra={compare}
        scopeNote={congress == null ? 'all they sponsored' : undefined}
        onCongress={usable.length > 1 ? onCongress : undefined}
        onPick={(k) => {
          if (picked === k) return onPick(null, [], '');
          const { list, listNote } = f.areaList(k);
          onPick(k, list, listNote);
        }}
      />
    </Panel>
  );
}
