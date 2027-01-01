import { Fragment, useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { toError } from '@congress/core/fetching';
import { ordinal } from '@congress/core/format';
import { citation, congressGovSearch, describe, type Reading } from '@congress/core/search';
import { useDemoKey } from '@congress/core/store';
import {
  billSectionTitle,
  congressGovLabel,
  demoBillRow,
  exampleText,
  listedNote,
  membersTitle,
  memberSummary,
  NEEDS_KEY,
  noMatch,
  noMemberMatch,
  NOT_A_PAGE,
  OTHER_WAYS,
  recentCongresses,
  SEARCH_EXAMPLES,
  searchSections,
  TITLE_SEARCH_LABEL,
  useBillLookup,
  useMemberMatches,
  useSearch,
  useTitleMatches,
  type TitleMatchesView,
} from '@congress/core/views/search';
import { Button, DetailLayout, Frame, LinkButton, LoadingRows, Notice, PageTitle, Pager, RecordList, RecordSection, SearchField, partyOf, type ListRecord } from '@congress/ui';
import { MIN_TOUCH, Text, useTheme } from '@congress/ui/native';
import { useAnnounce } from '~/announce';
import { useKeptUnder } from '~/navigation';
import { CongressPicker, NothingYet, PreviousLink, ScreenScroll, TextLink, useKeepPlace, useOpen, useScrollTo } from './kit';

// /search?q=&congress=: the query is read as the records it could name
// (@congress/core/search), and, when it reads as a member, a state or nothing, matched against
// bill titles (&show=titles&offset= is the full list). The hooks and words of
// @congress/core/views/search drawn natively, at parity with
// apps/web/components/views/SearchView.tsx. One record with its Congress opens directly.

const testID = 'search-row';
const PARTY_TONE = { D: 'dem', R: 'rep', I: 'ind' } as const;

type Props = { q: string; congress: number; show?: 'titles'; offset?: number };
type Members = ReturnType<typeof useMemberMatches>;

export function SearchScreen(props: Props) {
  const t = useTheme();
  const s = useSearch(props);
  const { q, congress, readings, direct, value, setValue } = s;
  // Under the record a link opened, it is seen again on Back: a link to it, not "Opening".
  const kept = useKeptUnder();
  // A screen under another one stops asking for titles, and keeps what has arrived.
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const titles = useTitleMatches({ ...props, active: focused });
  const demoKey = useDemoKey();
  const name = readings[0]?.kind === 'member' ? readings[0].name : '';
  // with titles to search too, what the screen says of members depends on both
  const members = useMemberMatches(name, congress, !!name && !demoKey && !titles.full);
  const noMember = !!name && !demoKey && !members.loading && !members.error && !members.notYet && !members.total;
  // "Read as a member's name." is wrong about words that only bills have
  const readAs = readings.length > 0 && !(noMember && titles.state === 'ready' && titles.total > 0);
  // Read out if a new query on this screen finds nothing.
  useAnnounce(q && !readings.length && titles.state === 'off' ? noMatch(q) : '');
  const ways = <OtherWays hrefOf={s.exampleHref} />;

  return (
    <ScreenScroll title="Search" testID="search-screen">
      <View style={{ gap: t.wide ? 40 : 32 }}>
        <PageTitle title="Search" />
        <View style={{ gap: 16 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
            <View style={{ flexGrow: 1, flexBasis: 224 }}>
              <SearchField label={TITLE_SEARCH_LABEL} value={value} onChange={setValue} onSubmit={s.submit} autoComplete="off" autoFocus={!q} />
            </View>
            {/* the field's 48 points: the button's own padding would make it 52 */}
            <Button variant="primary" onPress={s.submit} testID="search-go" style={{ paddingVertical: 8, minHeight: 48 }}>
              Search
            </Button>
          </View>
          <CongressPicker path="/search" congress={congress} />
          {q && readAs ? <ReadAs readings={readings} congress={congress} listed={s.listed} /> : null}
        </View>
        {q ? (
          <DetailLayout aside={ways}>
            {direct && kept ? (
              <Text>
                <TextLink href={direct} testID="search-direct">
                  Open {citation(readings[0])}
                </TextLink>
              </Text>
            ) : direct ? (
              <LoadingRows rows={0} label={`Opening ${citation(readings[0])}…`} />
            ) : titles.state !== 'off' ? (
              <Found view={titles} readings={readings} congress={congress} q={q} offset={props.offset ?? 0} members={members} noMember={noMember} />
            ) : name ? (
              <MemberResults members={members} congress={congress} q={q} />
            ) : readings.length ? (
              <Results readings={readings} congress={congress} />
            ) : (
              <NoMatch q={q} words={noMatch(q)} />
            )}
          </DetailLayout>
        ) : (
          ways
        )}
      </View>
    </ScreenScroll>
  );
}

function ReadAs({ readings, congress, listed }: { readings: Reading[]; congress: number; listed: boolean }) {
  return (
    <Text tone="muted">
      Read as{' '}
      {readings.map((x, i) => (
        <Fragment key={i}>
          {i > 0 ? ' or ' : ''}
          <Text weight={700}>{describe(x)}</Text>
        </Fragment>
      ))}
      . {listedNote(listed, congress)}
    </Text>
  );
}

function OtherWays({ hrefOf }: { hrefOf: (ex: string) => string }) {
  const t = useTheme();
  const open = useOpen();
  const rule = { borderTopWidth: 1, borderTopColor: t.colors.border, paddingVertical: 8 };
  return (
    <Frame title={OTHER_WAYS}>
      <View>
        {SEARCH_EXAMPLES.map((f) => (
          <View key={f.what} style={rule}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 }}>
              {f.ex.map((ex) => (
                <Pressable
                  key={ex}
                  accessibilityRole="link"
                  accessibilityLabel={`Search for ${exampleText(ex)}`}
                  onPress={() => open(hrefOf(ex))}
                  style={{ minHeight: MIN_TOUCH, justifyContent: 'center' }}
                >
                  <Text tone="accent" style={{ textDecorationLine: 'underline' }}>
                    {exampleText(ex)}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text tone="muted">{f.what}</Text>
          </View>
        ))}
        <View style={rule}>
          <Text>
            See{' '}
            <TextLink href="/browse" testID="search-browse">
              every collection
            </TextLink>
          </Text>
        </View>
      </View>
    </Frame>
  );
}

// ---------- results ----------

// Bills are looked up; everything else is listed from the reading itself. A query with a bill
// number or a link with no page has that one reading. (Names are MemberResults'.)
function Results({ readings, congress }: { readings: Reading[]; congress: number }) {
  const first = readings[0];
  if (first.kind === 'bill') return <Bills r={first} congress={congress} />;
  if (first.kind === 'external')
    return (
      <Notice>
        {NOT_A_PAGE} <TextLink href={first.href}>Open it on congress.gov</TextLink>
      </Notice>
    );
  return searchSections(readings, congress).map((section) => (
    <RecordSection key={section.key} title={section.title}>
      <RecordList records={section.rows.map((row) => ({ ...row, testID }))} />
    </RecordSection>
  ));
}

type BillReading = Extract<Reading, { kind: 'bill' }>;

function Bills({ r, congress }: { r: BillReading; congress: number }) {
  const demoKey = useDemoKey();
  return (
    <RecordSection title={billSectionTitle(r)}>
      {demoKey ? (
        <RecordList records={recentCongresses(congress).map((c) => ({ ...demoBillRow(r, c), testID }))} />
      ) : (
        <View>
          {recentCongresses(congress).map((c) => (
            <BillLookup key={c} r={r} congress={c} />
          ))}
        </View>
      )}
    </RecordSection>
  );
}

// A bill number in one Congress, looked up for its title, sponsor and status.
function BillLookup({ r, congress }: { r: BillReading; congress: number }) {
  const { row, retry } = useBillLookup(r, congress);
  const { status, plain, law, failed, ...record } = row;
  const listed: ListRecord = {
    ...record,
    testID,
    status: failed ? (
      <Button variant="quiet" onPress={retry}>
        Try again
      </Button>
    ) : status && plain ? (
      // a law keeps its number after the sentence; a bill with one always has our own sentence
      [status, law].filter(Boolean).join(' ')
    ) : status ? (
      // official wording is cut short; our own sentence never is
      <Text numberOfLines={2}>{status}</Text>
    ) : undefined,
  };
  return <RecordList records={[listed]} statusLayout="sentence" />;
}

// The API has no name search: match the selected Congress's member list.
function MemberResults({ members, congress, q }: { members: Members; congress: number; q: string }) {
  const demoKey = useDemoKey();
  if (demoKey)
    return (
      <Notice action={<TextLink href="/members" alone>Browse members by state</TextLink>}>{NEEDS_KEY}</Notice>
    );
  return <MemberMatches members={members} congress={congress} q={q} />;
}

// silent: with none, say nothing, as the bill titles under it have the answer.
function MemberMatches({ members, congress, q, silent }: { members: Members; congress: number; q: string; silent?: boolean }) {
  const found = members.total ? memberSummary(members.total) : '';
  const none = !members.loading && !members.error && !members.notYet && !members.total;
  useAnnounce(none ? (silent ? '' : noMemberMatch(q)) : found);
  if (members.notYet) return <NothingYet {...members.notYet} />;
  // Not even an empty View: it would take the gap of a section.
  if (none && silent) return null;
  return (
    <View>
      {/* there before its words, so Android reads "no member matches" when it arrives */}
      <View testID="member-news" accessibilityLiveRegion="polite">
        {none ? <NoMatch q={q} words={noMemberMatch(q)} /> : null}
      </View>
      {none ? null : (
        <RecordSection title={membersTitle(congress)}>
          {/* Android reads this region when it changes. */}
          <View accessibilityLiveRegion="polite">{found ? <Text tone="muted">{found}</Text> : null}</View>
          {members.loading ? (
            <LoadingRows label={`Searching members of the ${ordinal(congress)} Congress…`} />
          ) : members.error ? (
            <Notice urgent action={<Button onPress={members.retry}>Try again</Button>}>
              {toError(members.error).message}
            </Notice>
          ) : (
            <RecordList
              records={members.rows.map((m) => ({
                key: m.key,
                number: m.chamber ?? '',
                title: m.name,
                href: m.href,
                testID,
                meta: (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                    {m.partyWord ? <Text weight={700} tone={PARTY_TONE[partyOf(m.party)]}>{m.partyWord}</Text> : null}
                    <Text tone="muted">{m.place}</Text>
                  </View>
                ),
              }))}
            />
          )}
          {members.total > members.rows.length ? <TextLink href="/members" alone>Browse all members</TextLink> : null}
        </RecordSection>
      )}
    </View>
  );
}

// ---------- members, a state and bill titles ----------

type Titles = Exclude<TitleMatchesView, { state: 'off' }>;

type FoundProps = { view: Titles; readings: Reading[]; congress: number; q: string; offset: number; members: Members; noMember: boolean };

// Members (or the state's row) first, then the bills whose titles match.
function Found({ view, readings, congress, q, offset, members, noMember }: FoundProps) {
  const kind = readings[0]?.kind;
  const state = kind === 'state' && !view.full && searchSections(readings, congress);
  return (
    <>
      {kind === 'member' && !view.full && view.state !== 'needsKey' ? (
        <MemberMatches members={members} congress={congress} q={q} silent={noMember && view.state !== 'failed'} />
      ) : null}
      {state
        ? state.map((section) => (
            <RecordSection key={section.key} title={section.title}>
              <RecordList records={section.rows.map((row) => ({ ...row, testID }))} />
            </RecordSection>
          ))
        : null}
      {view.state === 'needsKey' ? (
        // one note for members and titles both
        <Notice
          action={
            kind === 'member' ? (
              <TextLink href="/members" alone>Browse members by state</TextLink>
            ) : kind ? undefined : (
              <CongressGov q={q} />
            )
          }
        >
          {view.words}
        </Notice>
      ) : (
        // a Congress with no members listed yet already leads to the one before
        <TitleMatches view={view} q={q} offset={offset} alone={!view.full && (!kind || noMember)} ledBack={kind === 'member' && !view.full && !!members.notYet} />
      )}
    </>
  );
}

const SECTION_GAP = 20;

// alone: nothing else on the screen matched, so "no bill" is "nothing". ledBack: the link a
// Congress back is on the screen already.
function TitleMatches({ view, q, offset, alone, ledBack }: { view: Exclude<Titles, { state: 'needsKey' }>; q: string; offset: number; alone: boolean; ledBack: boolean }) {
  const t = useTheme();
  const head = view.state === 'searching' || view.state === 'ready' ? view.head : undefined;
  const none = view.state === 'ready' ? view.none : undefined;
  const words = view.state === 'searching' || view.state === 'preparing' ? view.words : none ? (alone ? none.nothingWords : none.words) : '';
  const back = ledBack ? undefined : none?.previous;
  useAnnounce(words || head?.heading || '');
  // A new page starts at the top of the list, not where the last one ended.
  const scrollTo = useScrollTo();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const shown = useRef(offset);
  useKeepPlace([ref]);
  useEffect(() => {
    if (shown.current === offset) return;
    shown.current = offset;
    scrollTo(ref);
  }, [offset, scrollTo]);
  return (
    <View ref={ref} collapsable={false} style={{ gap: SECTION_GAP }}>
      {/* always there, so Android reads each answer as it arrives; the progress figures are
          outside it, so the wait is read once and not at every step. Empty, it takes no gap. */}
      <View testID="titles-news" accessibilityLiveRegion="polite" style={{ gap: SECTION_GAP, marginBottom: head || words ? 0 : -SECTION_GAP }}>
        {head ? (
          <>
            <Text token="section" family="serif" accessibilityRole="header">
              {head.heading}
            </Text>
            <Text tone="muted">{head.note}</Text>
          </>
        ) : null}
        {none ? (
          <Notice
            action={
              back || alone ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 24 }}>
                  {back ? <PreviousLink to={back} /> : null}
                  {alone ? <CongressGov q={q} /> : null}
                </View>
              ) : undefined
            }
          >
            {words}
          </Notice>
        ) : words ? (
          <Text tone="muted">{words}</Text>
        ) : null}
      </View>
      {view.state === 'preparing' && view.progress ? (
        <Text tone="muted" num>
          {view.progress}
        </Text>
      ) : null}
      {view.state === 'failed' ? (
        <Notice urgent action={<Button onPress={view.retry}>Try again</Button>}>
          {view.words} {view.message}
        </Notice>
      ) : null}
      {view.state === 'ready' ? (
        <RecordList
          records={view.rows.map(({ status, ...row }) => ({
            ...row,
            testID,
            // a sentence is never cut; official wording stops at 2 lines on phones, 3 wider
            status: status && (status.plain ? status.text : <Text numberOfLines={t.step === 'phone' ? 2 : 3}>{status.text}</Text>),
          }))}
          statusLayout="sentence"
        />
      ) : null}
      {view.state === 'ready' && view.all ? (
        <View style={{ flexDirection: 'row' }}>
          <LinkButton variant="quiet" href={view.all.href}>
            {view.all.label}
          </LinkButton>
        </View>
      ) : null}
      {head?.pager ? <Pager {...head.pager} /> : null}
    </View>
  );
}

function CongressGov({ q }: { q: string }) {
  return <TextLink href={congressGovSearch(q)} alone>{congressGovLabel(q)}</TextLink>;
}

function NoMatch({ q, words }: { q: string; words: string }) {
  return (
    <Notice action={<CongressGov q={q} />}>{words}</Notice>
  );
}
