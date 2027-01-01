import { Fragment } from 'react';
import { Pressable, View } from 'react-native';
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
  SEARCH_LABEL,
  searchSections,
  useBillLookup,
  useMemberMatches,
  useSearch,
} from '@congress/core/views/search';
import { Button, DetailLayout, Frame, LoadingRows, Notice, PageTitle, partyOf, RecordList, RecordSection, SearchField, type ListRecord } from '@congress/ui';
import { MIN_TOUCH, Text, useTheme } from '@congress/ui/native';
import { useAnnounce } from '~/announce';
import { useKeptUnder } from '~/navigation';
import { CongressPicker, NothingYet, ScreenScroll, TextLink, useOpen } from './kit';

// /search?q=&congress=: the API has no full-text search, so the query is read as the
// records it could name (@congress/core/search). The hooks and words of
// @congress/core/views/search drawn natively, at parity with
// apps/web/components/views/SearchView.tsx. One record with its Congress opens directly.

const testID = 'search-row';
const PARTY_TONE = { D: 'dem', R: 'rep', I: 'ind' } as const;

export function SearchScreen(props: { q: string; congress: number }) {
  const t = useTheme();
  const s = useSearch(props);
  const { q, congress, readings, direct, value, setValue } = s;
  // Under the record a link opened, it is seen again on Back: a link to it, not "Opening".
  const kept = useKeptUnder();
  // Read out if a new query on this screen finds nothing.
  useAnnounce(q && !readings.length ? noMatch(q) : '');
  const ways = <OtherWays hrefOf={s.exampleHref} />;

  return (
    <ScreenScroll title="Search" testID="search-screen">
      <View style={{ gap: t.wide ? 40 : 32 }}>
        <PageTitle title="Search" />
        <View style={{ gap: 16 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
            <View style={{ flexGrow: 1, flexBasis: 224 }}>
              <SearchField label={SEARCH_LABEL} value={value} onChange={setValue} onSubmit={s.submit} autoComplete="off" autoFocus={!q} />
            </View>
            {/* the field's 48 points: the button's own padding would make it 52 */}
            <Button variant="primary" onPress={s.submit} testID="search-go" style={{ paddingVertical: 8, minHeight: 48 }}>
              Search
            </Button>
          </View>
          <CongressPicker path="/search" congress={congress} />
          {q && readings.length > 0 ? <ReadAs readings={readings} congress={congress} listed={s.listed} /> : null}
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
            ) : readings.length ? (
              <Results readings={readings} congress={congress} q={q} />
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

// Bills and members are looked up; everything else is listed from the reading itself. A query
// with a bill number, a name or a link with no page has that one reading.
function Results({ readings, congress, q }: { readings: Reading[]; congress: number; q: string }) {
  const first = readings[0];
  if (first.kind === 'bill') return <Bills r={first} congress={congress} />;
  if (first.kind === 'member') return <Members name={first.name} congress={congress} q={q} />;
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
function Members({ name, congress, q }: { name: string; congress: number; q: string }) {
  const demoKey = useDemoKey();
  if (demoKey)
    return (
      <Notice action={<TextLink href="/members">Browse members by state</TextLink>}>{NEEDS_KEY}</Notice>
    );
  return <MemberMatches name={name} congress={congress} q={q} />;
}

function MemberMatches({ name, congress, q }: { name: string; congress: number; q: string }) {
  const members = useMemberMatches(name, congress);
  const found = members.total ? memberSummary(members.total) : '';
  const none = !members.loading && !members.error && !members.notYet && !members.total;
  useAnnounce(none ? noMemberMatch(q) : found);
  if (members.notYet) return <NothingYet {...members.notYet} />;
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
          {members.total > members.rows.length ? <TextLink href="/members">Browse all members</TextLink> : null}
        </RecordSection>
      )}
    </View>
  );
}

function NoMatch({ q, words }: { q: string; words: string }) {
  return (
    <Notice action={<TextLink href={congressGovSearch(q)}>{congressGovLabel(q)}</TextLink>}>
      {words}
    </Notice>
  );
}
