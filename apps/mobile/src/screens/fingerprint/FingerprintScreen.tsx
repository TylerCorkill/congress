import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import { toError } from '@congress/core/fetching';
import { monthBuckets, NO_AREA } from '@congress/core/fingerprint';
import { FAILED_TITLE, KEY_TITLE, SHOW_ALL, SHOW_FEWER, SUBJECTS_SHOWN } from '@congress/core/fingerprintWords';
import { currentCongress, PAGE_SIZE, PARTY_NAME } from '@congress/core/format';
import { useFingerprintView, type FingerprintParams } from '@congress/core/views/fingerprint';
import { BarList, Button, ComboBox, LinkButton, Loading, Notice, Pager, ProgressBar, RecordList, RecordSection, Select, StatTiles, type ListRecord } from '@congress/ui';
import { keepTags, MIN_TOUCH, Text, useLargeText, useTheme } from '@congress/ui/native';
import { MonthBars } from '~/charts';
import { ago, KeyRequired, NothingYet, PageHeader, Panel, ScreenScroll, useClock, useKeepPlace, useOpen, useScrollTo } from '../kit';
import { ByParty, Compare, Delegation, ShareOfAreas, StateMap } from './panels';

// /fingerprint/{congress}?party=&state=&chamber=&area=&offset=: the legislative
// fingerprint of a whole Congress, a party, a state's delegation, or a party within a
// state. useFingerprintView (@congress/core/views/fingerprint) drawn natively; the words,
// totals, rows and order are its own, shared with the website.

export function FingerprintScreen(props: FingerprintParams) {
  const v = useFingerprintView(props);
  return (
    <ScreenScroll title="Fingerprint" testID="fingerprint-screen">
      <FingerprintBody v={v} />
    </ScreenScroll>
  );
}

type V = ReturnType<typeof useFingerprintView>;
type Loaded = NonNullable<V['view']>;

// The four filters: full width, two across on a tablet (one with large text).
function Filters({ v }: { v: V }) {
  const t = useTheme();
  const large = useLargeText();
  const { congress, scope, filters, go } = v;
  const cell = (field: ReactNode) => <View style={{ width: t.step !== 'phone' && !large ? '50%' : '100%', paddingHorizontal: 8 }}>{field}</View>;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 16, marginHorizontal: -8 }}>
      {cell(<Select label="Congress" options={filters.congress} value={String(congress)} onChange={(c) => go({ congress: Number(c) })} />)}
      {cell(<Select label="Party" options={filters.party} value={scope.party} onChange={(party) => go({ party: party as typeof scope.party })} />)}
      {cell(<ComboBox label="State" options={filters.state} value={scope.state} onChange={(state) => go({ state })} />)}
      {cell(<Select label="Chamber" options={filters.chamber} value={scope.chamber} onChange={(chamber) => go({ chamber: chamber as typeof scope.chamber })} />)}
    </View>
  );
}

function FingerprintBody({ v }: { v: V }) {
  const { congress, scope, demo, q, progress, head, title, sentence, cName } = v;
  const { party, state } = scope;
  const t = useTheme();
  const clock = useClock();
  const scrollTo = useScrollTo();
  const filtersRef = useRef<ComponentRef<typeof View>>(null);
  const subjectsRef = useRef<ComponentRef<typeof View>>(null);
  const sectionsRef = useRef<ComponentRef<typeof View>>(null);
  const listRef = useRef<ComponentRef<typeof View>>(null);
  const countRef = useRef<ComponentRef<typeof View>>(null);
  const standingRef = useRef<ComponentRef<typeof View>>(null);
  // A rotation goes back to the section that was on screen.
  useKeepPlace([filtersRef, subjectsRef, sectionsRef, listRef, standingRef]);

  // A chosen subject (a tapped bar, or a link that names one): to its bills, at once. A new
  // page of them leaves the screen where it is.
  const picked = v.view?.picked ?? null;
  useEffect(() => {
    if (!picked) return;
    const timer = setTimeout(() => {
      scrollTo(listRef, false);
      if (countRef.current) AccessibilityInfo.sendAccessibilityEvent(countRef.current, 'focus');
    }, 100);
    return () => clearTimeout(timer);
  }, [picked, scrollTo]);

  const top = (
    <>
      <PageHeader
        title={title}
        blurb={sentence}
        actions={
          <LinkButton variant="quiet" href={head.action[1]}>
            {head.action[0]}
          </LinkButton>
        }
      />
      <View ref={filtersRef} collapsable={false}>
        <Filters v={v} />
      </View>
    </>
  );

  if (demo)
    return (
      <>
        {top}
        <RecordSection title={KEY_TITLE}>
          <KeyRequired what="The legislative fingerprint of a Congress" />
        </RecordSection>
      </>
    );
  if (q.error)
    return (
      <>
        {top}
        <Notice urgent title={FAILED_TITLE} action={<Button onPress={v.retry}>Try again</Button>}>
          {toError(q.error).message}
        </Notice>
      </>
    );
  if (q.loading || !v.view)
    return (
      <>
        {top}
        <Panel>
          {progress?.total ? (
            <ProgressBar
              label={`Building the ${cName}’s fingerprint from each member’s sponsored bills…`}
              value={progress.done}
              max={progress.total}
              valueLabel={`${progress.done.toLocaleString()} of ${progress.total.toLocaleString()} members`}
            />
          ) : (
            <Loading msg={progress ? 'Listing the members of this Congress…' : 'Loading the fingerprint…'} />
          )}
          {progress ? (
            <Text token="small" tone="muted">
              The first load of a Congress reads every member’s sponsored legislation from congress.gov, which can take ten minutes; you can leave this screen and come back. After that it’s cached on the server ({congress === currentCongress() ? 'for a day' : 'for 30 days'}).
            </Text>
          ) : null}
        </Panel>
      </>
    );

  if (v.notYet)
    return (
      <>
        {top}
        <Panel>
          <NothingYet {...v.notYet} />
        </Panel>
      </>
    );

  const { fp, members, bills, congressBills, total, tiles, summary, empty, subjects, stages, items, list, words, partyBase } = v.view;
  const stateHref = (s: string) => v.href({ state: s, area: '', offset: 0 });

  return (
    <>
      {top}
      <View style={{ gap: 16 }}>
        <StatTiles items={tiles} />
        {summary ? <Text>{summary}</Text> : null}
      </View>

      <View ref={subjectsRef} collapsable={false}>
        {empty ? (
          <Text tone="muted">{empty}</Text>
        ) : (
          <Subjects subjects={subjects} picked={picked} onSelect={v.selectArea} />
        )}
      </View>

      <View ref={sectionsRef} collapsable={false} style={{ gap: 18 }}>
        {!party && !state && (
          <>
            <ByParty fp={fp} bills={bills} partyHref={(p) => v.href({ party: p, area: '', offset: 0 })} />
            <StateMap fp={fp} members={members} bills={bills} party="" stateHref={stateHref} />
          </>
        )}
        {party && !state && (
          <>
            <ShareOfAreas fp={fp} party={party} bills={bills} all={congressBills} />
            <StateMap fp={fp} members={members} bills={bills} party={party} stateHref={stateHref} />
          </>
        )}
        {state ? (
          <Compare fp={fp} title={words.compare.title} who={words.compare.who} against={words.compare.against} bills={bills} base={partyBase} />
        ) : null}
      </View>

      <View ref={listRef} collapsable={false}>
        {list ? (
          <RecordSection title={list.title}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
              <View ref={countRef} accessible style={{ flexGrow: 1, flexShrink: 1 }}>
                <Text tone="muted" num>
                  {list.count} · {v.scopeLabel}
                </Text>
              </View>
              <LinkButton href={v.href({ area: '', offset: 0 })} routerOptions={{ scroll: false }}>
                Close
              </LinkButton>
            </View>
            <RecordList records={records(list.rows)} />
            <Pager offset={v.offset} size={PAGE_SIZE} total={list.total} hrefFor={(o) => v.href({ area: list.title, offset: o })} />
          </RecordSection>
        ) : null}
      </View>

      {state ? <Delegation fp={fp} title={party ? `${v.sName} ${PARTY_NAME[party]}` : 'Delegation'} members={members} bills={bills} /> : null}

      <View ref={standingRef} collapsable={false}>
        {total ? <Standing stages={stages} items={items} congress={congress} now={v.now} /> : null}
      </View>

      <View style={{ gap: 8, borderTopWidth: 1, borderTopColor: t.colors.border, paddingTop: 12 }}>
        <Text token="small" tone="muted">
          {/* v8 ignore next -- the line only draws once the aggregate is loaded, and a loaded one always has its fetch time */}
          {v.builtFrom(v.at ? ago(v.at, clock) : '')}
        </Text>
        <View style={{ alignSelf: 'flex-start' }}>
          <Button variant="quiet" onPress={v.rebuild}>
            Rebuild
          </Button>
        </View>
      </View>
    </>
  );
}

// A bar for each policy area; one tap lists its bills below, a second clears them.
function Subjects({ subjects, picked, onSelect }: { subjects: Loaded['subjects']; picked: string | null; onSelect: V['selectArea'] }) {
  const [open, setOpen] = useState(subjects.startOpen);
  const { note } = subjects;
  return (
    <RecordSection title="By subject">
      <View style={{ gap: 4, alignItems: 'flex-start' }}>
        <Text token="small" tone="muted">
          {open ? note.areasOpen : note.areas}
        </Text>
        {note.noArea ? (
          <Button variant="quiet" onPress={() => onSelect(picked === NO_AREA ? null : NO_AREA)}>
            {note.noArea.text}
          </Button>
        ) : null}
      </View>
      <View style={{ gap: 16, maxWidth: 720 }}>
        <BarList label="Bills by policy area" items={open ? subjects.items : subjects.items.slice(0, SUBJECTS_SHOWN)} selected={picked} onSelect={onSelect} />
        {subjects.more ? (
          <View style={{ alignSelf: 'flex-start' }}>
            <Button onPress={() => setOpen(!open)}>{open ? SHOW_FEWER : SHOW_ALL}</Button>
          </View>
        ) : null}
      </View>
    </RecordSection>
  );
}

// Where the bills stand and when they were introduced, both in the neutral mark colour.
function Standing({ stages, items, congress, now }: { stages: Loaded['stages']; items: Loaded['items']; congress: number; now: number }) {
  const months = useMemo(() => monthBuckets(items, congress, now), [items, congress, now]);
  return (
    <View style={{ gap: 28 }}>
      <RecordSection title="Where they stand">
        <View style={{ maxWidth: 720 }}>
          <BarList label="Where they stand" items={stages} />
        </View>
      </RecordSection>
      <RecordSection title="Introduced per month">
        <MonthBars months={months} />
      </RecordSection>
    </View>
  );
}

// The title opens the bill and the sponsor's name the member.
const records = (rows: NonNullable<Loaded['list']>['rows']): ListRecord[] =>
  rows.map(({ sponsor, ...row }) => ({ ...row, testID: 'bill-row', meta: <Sponsor {...sponsor} /> }));

function Sponsor({ name, href, letters }: NonNullable<Loaded['list']>['rows'][number]['sponsor']) {
  const open = useOpen();
  return (
    <Pressable accessibilityRole="link" testID="sponsor-link" onPress={() => open(href)} style={{ alignSelf: 'flex-start', minHeight: MIN_TOUCH, justifyContent: 'center' }}>
      <Text tone="muted">
        <Text tone="accent" style={{ textDecorationLine: 'underline' }}>
          {name}
        </Text>
        {keepTags(` ${letters}`)}
      </Text>
    </Pressable>
  );
}
