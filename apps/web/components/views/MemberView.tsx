'use client';

import Link from 'next/link';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { SponsoredItem } from '@congress/api/types';
import type { billListRow } from '@congress/core/bills';
import { toError } from '@congress/core/fetching';
import { NO_AREA } from '@congress/core/fingerprint';
import type { PartyKey } from '@congress/core/format';
import { useTrack } from '@congress/core/analytics';
import { memberName, pageTitle } from '@congress/core/pageTitles';
import { FILTER_PAGE, SUBJECTS_SHOWN, termFacts, useMember, useMemberFingerprint, type MemberFact, type MemberParams, type MemberTab } from '@congress/core/views/member';
import { StandingCharts } from '../fingerprint/shared';
import { useKeptFocus, useLandFocus } from '../keepFocus';
import {
  BarList, Button, DetailLayout, FactList, Frame, LinkButton, LoadingRows, Notice, Pager, partyOf, RecordHero, RecordList, Section, Select, Tab as TabItem, TabList, TabPanel,
  Tabs, type ListRecord,
} from '@congress/ui';
import { KeyRequired, SourceCard } from '../page';
import { Empty, ErrorBox, Loading } from '../ui';
import { KeptRecord } from '../refreshFailed';
import { useDocumentTitle } from '../useDocumentTitle';
import { VoteBody } from './votes/parts';

// A member's page. The member, their lists and the fingerprint's data come from useMember /
// useMemberFingerprint (@congress/core/views/member); this draws them.

export function MemberView(props: MemberParams) {
  const v = useMember(props);
  const { id, tab, offset, fp, demoKey, listQ, filtered } = v;
  // "Try again" over the list goes with its notice: focus stays on the tabs and their list.
  const { ref: listRef, keep } = useKeptFocus<HTMLDivElement>();
  // The member's own goes with the whole page.
  const land = useLandFocus(v.status === 'loading');
  const shownOffset = useRef(offset);

  // The pager's link goes away on the first and last pages: keep focus where the pager is.
  useEffect(() => {
    if (shownOffset.current === offset) return;
    shownOffset.current = offset;
    // Looked up here: a tab left behind can clear a ref after the new tab's pager has set it.
    if (document.activeElement === document.body) listRef.current?.querySelector<HTMLElement>('[data-pager]')?.focus();
  }, [offset, listRef]);

  // A chosen subject's list is above the bars: take the reader up to its note, at once.
  const jumpTo = useCallback((note: HTMLParagraphElement | null) => {
    note?.focus({ preventScroll: true });
    // Next frame: coming from the other tab, its panel is still on the page during this commit.
    if (note) requestAnimationFrame(() => note.scrollIntoView({ block: 'start' }));
  }, []);

  // the tab's name once the member's is known
  useDocumentTitle(pageTitle(memberName(id, v.member?.name)));

  if (v.status === 'loading')
    return (
      <>
        <RecordHero title="Member" />
        <VoteBody>
          <LoadingRows label="Loading member…" />
        </VoteBody>
      </>
    );
  if (!v.member) {
    const missing = typeof v.error === 'string' || ('status' in v.error && v.error.status === 404);
    return (
      <>
        <RecordHero title="Member" />
        <VoteBody>
          <Notice urgent title={missing ? 'Member not found' : 'This member can’t be shown'} action={!missing && <Button onPress={land(v.refresh)}>Try again</Button>}>
            {toError(v.error).message}
          </Notice>
        </VoteBody>
      </>
    );
  }

  const { name, photo, seat, service, facts, terms, total, sponsoredCount, rows } = v.member;

  const showAll = () => {
    // The list goes, and its button: focus moves to the tab that takes its place.
    flushSync(v.clearPick);
    listRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
  };
  const showMore = (shown: number, all: number) => {
    flushSync(v.showMore);
    // The last batch takes the button away: focus moves to the first bill it added.
    if (all - shown <= FILTER_PAGE) listRef.current?.querySelectorAll<HTMLElement>('[data-testid="bill-row"] a')[shown]?.focus();
  };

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
    <KeptRecord error={v.refreshError} onRetry={v.refresh}>
      <RecordHero
        number={seat}
        title={name}
        status={service}
        portrait={{ url: photo, name }}
        actions={
          <LinkButton href={`https://www.congress.gov/member/${id}`} target="_blank" rel="noopener">
            Open on congress.gov
          </LinkButton>
        }
      />
      <VoteBody>
        <DetailLayout aside={frames}>
          <Section title="Legislation">
            {/* Always here: a tab or a page that has to be read says so. */}
            <p role="status" className="sr-only">
              {!filtered && listQ.isFetching && !listQ.data ? 'Loading bills…' : ''}
            </p>
            <div ref={listRef} tabIndex={-1} className={`min-w-0 ${RING}`}>
              <Tabs selectedKey={filtered ? 'sponsored' : tab} onSelectionChange={(k) => v.setTab(k as MemberTab)}>
                <TabList aria-label="Legislation">
                  {TABS.map(([t, label]) => (
                    <TabItem key={t} id={t} count={v.member!.tabCounts[t].toLocaleString()}>
                      {label}
                    </TabItem>
                  ))}
                </TabList>
                {TABS.map(([t]) => (
                  <TabPanel key={t} id={t}>
                    {filtered ? (
                      <>
                        <div className="flex flex-wrap items-center gap-3 py-4">
                          <p key={filtered.note} ref={jumpTo} tabIndex={-1} className={`m-0 min-w-0 flex-1 scroll-mt-4 text-body ${RING}`}>
                            {filtered.note}
                          </p>
                          <Button onPress={showAll}>Show all</Button>
                        </div>
                        <RecordList records={records(filtered.rows.slice(0, filtered.shown))} statusLayout="sentence" />
                        {filtered.rows.length > filtered.shown && (
                          <div className="flex flex-wrap items-center gap-3 py-4">
                            <span role="status" className="num text-muted">
                              Showing {filtered.shown.toLocaleString()} of {filtered.rows.length.toLocaleString()}
                            </span>
                            <Button className="ml-auto" onPress={() => showMore(filtered.shown, filtered.rows.length)}>
                              Show {Math.min(FILTER_PAGE, filtered.rows.length - filtered.shown).toLocaleString()} more
                            </Button>
                          </div>
                        )}
                      </>
                    ) : listQ.isFetching && !listQ.data ? (
                      <LoadingRows rows={6} label="Loading bills…" silent />
                    ) : listQ.error && !listQ.currentData ? (
                      <Notice urgent title="These bills can’t be shown" action={<Button onPress={keep(() => void listQ.refetch())}>Try again</Button>}>
                        {toError(listQ.error).message}
                      </Notice>
                    ) : (
                      <>
                        {v.member!.countNote && <p className="m-0 pt-3 text-small text-muted">{v.member!.countNote}</p>}
                        <div aria-busy={v.stale || undefined} className={v.stale ? 'opacity-60' : undefined}>
                          {rows.length ? <RecordList records={records(rows)} statusLayout="sentence" /> : <Empty>{v.member!.emptyText}</Empty>}
                        </div>
                        <div data-pager tabIndex={-1} className={RING}>
                          <Pager offset={offset} size={v.pageSize} total={total} hrefFor={(o) => v.tabHref(tab, o)} labels={['Newer', 'Older']} />
                        </div>
                      </>
                    )}
                  </TabPanel>
                ))}
              </Tabs>
            </div>
          </Section>
          {sponsoredCount > 0 &&
            (demoKey ? (
              <Section title={SUBJECTS_TITLE}>
                <KeyRequired what={SUBJECTS_TITLE} />
              </Section>
            ) : (
              <Subjects
                id={id}
                total={sponsoredCount}
                state={v.member.stateCode}
                party={v.member.partyKey}
                fp={fp}
                refreshKey={v.refreshKey}
                onCongress={v.setFingerprintCongress}
                picked={v.fpPick}
                // choosing it again is "Show all": back to the tab, wherever the chart has moved to
                onPick={(k, list, note) => (k ? v.pick(k, list, note) : showAll())}
              />
            ))}
        </DetailLayout>
        <SourceCard apiPath={`member/${id}`} />
      </VoteBody>
    </KeptRecord>
  );
}

const TABS: [MemberTab, string][] = [
  ['sponsored', 'Sponsored'],
  ['cosponsored', 'Cosponsored'],
];

// A sentence is never cut; official wording stops at three lines.
const records = (rows: ReturnType<typeof billListRow>[]): ListRecord[] =>
  rows.map(({ status, ...row }) => ({
    ...row,
    testID: 'bill-row',
    status: status && (status.plain ? status.text : <span className="line-clamp-3">{status.text}</span>),
  }));

// The design's focus ring, for the two places focus is sent that are not controls.
const RING = 'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent';
const PARTY_TEXT = { D: 'text-dem', R: 'text-rep', I: 'text-ind' };
const factLink = 'underline underline-offset-4';
// The same for a link that stands alone: 44px tall on a phone.
const aloneLink = `${factLink} max-tablet:inline-flex max-tablet:min-h-11 max-tablet:min-w-6 max-tablet:items-center`;

// An "At a glance" value: the party as its tag, a link where there is somewhere to go.
function FactValue({ label, value, href }: MemberFact) {
  if (label === 'Party') return <span className={`font-bold ${PARTY_TEXT[partyOf(value)]}`}>{value}</span>;
  if (!href) return value;
  if (href.startsWith('/'))
    return (
      <Link href={href} className={aloneLink}>
        {value}
      </Link>
    );
  return (
    <a href={href} className={aloneLink} {...(href.startsWith('tel:') ? {} : { target: '_blank', rel: 'noopener' })}>
      {value}
    </a>
  );
}

const SUBJECTS_TITLE = 'What they work on';

// The bills they sponsored as a bar for each policy area (choosing one lists its bills
// above), where they stand and when they were introduced: across the whole career (fp = 0,
// the default) or for one Congress.
function Subjects({
  id,
  total,
  state,
  party,
  fp,
  refreshKey,
  onCongress,
  picked,
  onPick,
}: {
  id: string;
  total: number;
  /** The member's state code and party, for the "Compare with" links. */
  state: string;
  party: PartyKey | null;
  fp: number;
  refreshKey: number;
  onCongress: (congress: number) => void;
  picked: string | null;
  onPick: (key: string | null, list: SponsoredItem[], note: string) => void;
}) {
  const f = useMemberFingerprint({ id, total, state, party, fp, refreshKey });
  const { q, usable, congress, subjects, noArea } = f;
  const [open, setOpen] = useState(false);
  const track = useTrack();
  const bars = useRef<HTMLDivElement>(null);

  if (q.loading || q.error || !usable.length)
    return q.loading || q.error ? (
      <Section title={SUBJECTS_TITLE}>
        {q.loading ? <Loading msg={total > 500 ? `Loading ${total.toLocaleString()} sponsored items…` : 'Loading sponsored bills…'} /> : <ErrorBox error={q.error} />}
      </Section>
    ) : null;

  const choose = (area: string | null) => {
    if (!area || area === picked) return onPick(null, [], '');
    const { list, listNote } = area === NO_AREA ? noArea : f.areaList(area);
    onPick(area, list, listNote);
  };
  const showSubjects = () => {
    // The button goes: focus moves to the first bar it added.
    flushSync(() => setOpen(true));
    bars.current?.querySelectorAll('button')[SUBJECTS_SHOWN]?.focus();
  };

  return (
    <Section title={SUBJECTS_TITLE}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="m-0 text-small text-muted">{open ? f.noteAll : f.note}</p>
        {noArea.count > 0 && (
          <Button variant="quiet" onPress={() => choose(NO_AREA)}>
            List them
          </Button>
        )}
      </div>
      {usable.length > 1 && (
        <div className="max-w-xs">
          <Select aria-label="Congress" options={f.congressOptions} value={congress == null ? 'all' : String(congress)} onChange={(c) => onCongress(c === 'all' ? 0 : Number(c))} />
        </div>
      )}
      <div ref={bars} className="flex max-w-[45rem] flex-col items-start gap-4">
        <BarList
          label="Bills by policy area"
          items={(open ? subjects : subjects.slice(0, SUBJECTS_SHOWN)).map((s) => ({ id: s.label, label: s.label, value: s.count }))}
          selected={picked}
          // Its bars are buttons, not SceneSvg's marks, so this sends the chart event itself.
          onSelect={(id) => {
            track('chart', { chart: 'policy-areas', action: 'open' });
            choose(id);
          }}
          className="w-full"
        />
        {!open && subjects.length > SUBJECTS_SHOWN && <Button onPress={showSubjects}>Show all subjects</Button>}
      </div>
      {/* The group pages this member belongs to, in the same Congress. */}
      {f.compare && (
        <p className="m-0 text-body">
          {f.compare.lead}
          {f.compare.links.map((l, i, all) => (
            <Fragment key={l.href}>
              {i > 0 && (i === all.length - 1 ? ' or ' : ', ')}
              <Link href={l.href} className={factLink}>
                {l.label}
              </Link>
            </Fragment>
          ))}
          .
        </p>
      )}
      <StandingCharts items={f.items} congress={congress} now={f.now} onCongress={usable.length > 1 ? onCongress : undefined} />
    </Section>
  );
}
