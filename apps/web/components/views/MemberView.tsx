'use client';

import Link from 'next/link';
import { Fragment, useCallback, useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import type { SponsoredItem } from '@congress/api/types';
import type { billListRow } from '@congress/core/bills';
import { toError } from '@congress/core/fetching';
import { ordinal, type PartyKey } from '@congress/core/format';
import { FILTER_PAGE, termFacts, useMember, useMemberFingerprint, type MemberFact, type MemberParams, type MemberTab } from '@congress/core/views/member';
import { FingerprintCharts } from '../fingerprint/shared';
import {
  Button, DetailLayout, FactList, Frame, LinkButton, LoadingRows, Notice, Pager, partyOf, RecordHero, RecordList, RecordSection, Select, Tab as TabItem, TabList, TabPanel,
  Tabs, type ListRecord,
} from '@congress/ui';
import { KeyRequired, Panel, PanelHead, SourceCard } from '../page';
import { Empty, ErrorBox, Loading } from '../ui';
import { VoteBody } from './votes/parts';

// A member's page. The member, their lists and the fingerprint's data come from useMember /
// useMemberFingerprint (@congress/core/views/member); this draws them.

export function MemberView(props: MemberParams) {
  const v = useMember(props);
  const { id, tab, offset, fp, demoKey, listQ, filtered } = v;
  const listRef = useRef<HTMLDivElement>(null);
  const shownOffset = useRef(offset);

  // The pager's link goes away on the first and last pages: keep focus where the pager is.
  useEffect(() => {
    if (shownOffset.current === offset) return;
    shownOffset.current = offset;
    // Looked up here: a tab left behind can clear a ref after the new tab's pager has set it.
    if (document.activeElement === document.body) listRef.current?.querySelector<HTMLElement>('[data-pager]')?.focus();
  }, [offset]);

  // A chosen subject's list is above the chart: take the reader up to its note, at once.
  const jumpTo = useCallback((note: HTMLParagraphElement | null) => {
    note?.focus({ preventScroll: true });
    note?.scrollIntoView({ block: 'start' });
  }, []);

  if (v.status === 'loading')
    return (
      <VoteBody>
        <LoadingRows label="Loading member…" />
      </VoteBody>
    );
  if (!v.member) {
    const missing = typeof v.error === 'string' || ('status' in v.error && v.error.status === 404);
    return (
      <VoteBody>
        <Notice urgent title={missing ? 'Member not found' : 'This member can’t be shown'} action={!missing && <Button onPress={v.refresh}>Try again</Button>}>
          {toError(v.error).message}
        </Notice>
      </VoteBody>
    );
  }

  const { name, photo, seat, service, facts, terms, total, sponsoredCount, rows } = v.member;

  const showAll = () => {
    // The button goes with the list: focus moves to the tab that takes its place.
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
    <>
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
          <RecordSection title="Legislation">
            <div ref={listRef} className="min-w-0">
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
                            <span className="num text-muted">
                              Showing {filtered.shown.toLocaleString()} of {filtered.rows.length.toLocaleString()}
                            </span>
                            <Button className="ml-auto" onPress={() => showMore(filtered.shown, filtered.rows.length)}>
                              Show {Math.min(FILTER_PAGE, filtered.rows.length - filtered.shown).toLocaleString()} more
                            </Button>
                          </div>
                        )}
                      </>
                    ) : listQ.isFetching && !listQ.data ? (
                      <LoadingRows rows={6} label="Loading bills…" />
                    ) : listQ.error ? (
                      <Notice urgent title="These bills can’t be shown" action={<Button onPress={listQ.refetch}>Try again</Button>}>
                        {toError(listQ.error).message}
                      </Notice>
                    ) : (
                      <>
                        {rows.length ? <RecordList records={records(rows)} statusLayout="sentence" /> : <Empty>No {t} bills.</Empty>}
                        <div data-pager tabIndex={-1} className={RING}>
                          <Pager offset={offset} size={v.pageSize} total={total} hrefFor={(o) => v.tabHref(tab, o)} labels={['Newer', 'Older']} />
                        </div>
                      </>
                    )}
                  </TabPanel>
                ))}
              </Tabs>
            </div>
          </RecordSection>
          {sponsoredCount > 0 &&
            (demoKey ? (
              <Panel className="flex flex-col gap-3">
                <PanelHead title="Legislative fingerprint" />
                <KeyRequired what="The legislative fingerprint" />
              </Panel>
            ) : (
              <Fingerprint
                id={id}
                total={sponsoredCount}
                state={v.member.stateCode}
                party={v.member.partyKey}
                fp={fp}
                onCongress={v.setFingerprintCongress}
                picked={v.fpPick}
                onPick={v.pick}
              />
            ))}
        </DetailLayout>
        <SourceCard apiPath={`member/${id}`} />
      </VoteBody>
    </>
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

// An "At a glance" value: the party as its tag, a link where there is somewhere to go.
function FactValue({ label, value, href }: MemberFact) {
  if (label === 'Party') return <span className={`font-bold ${PARTY_TEXT[partyOf(value)]}`}>{value}</span>;
  if (!href) return value;
  if (href.startsWith('/'))
    return (
      <Link href={href} className={factLink}>
        {value}
      </Link>
    );
  return (
    <a href={href} className={factLink} {...(href.startsWith('tel:') ? {} : { target: '_blank', rel: 'noopener' })}>
      {value}
    </a>
  );
}

// Sponsored bills by policy area (treemap), where they stand, and when they were introduced
// (components/fingerprint): across the whole career (fp = 0, the default) or for one Congress.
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
  /** The member's state code and party, for the "Compare with" links. */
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

  // The group fingerprints this member belongs to, in the same Congress.
  const compare = f.compare && (
    <p className="m-0 text-small text-muted">
      {f.compare.lead}{' '}
      {f.compare.links.map((l, i) => (
        <Fragment key={l.href}>
          {i > 0 && ' / '}
          <Link href={l.href}>{l.label}</Link>
        </Fragment>
      ))}
    </p>
  );

  return (
    <Panel className="flex flex-col gap-3">
      <PanelHead
        title="Legislative fingerprint"
        blurb={f.blurb}
        aside={
          usable.length > 1 ? (
            <Select aria-label="Congress" options={f.congressOptions} value={congress == null ? 'all' : String(congress)} onChange={(c) => onCongress(c === 'all' ? 0 : Number(c))} />
          ) : (
            <span className="text-small text-muted">{ordinal(f.oldest)} Congress</span>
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
