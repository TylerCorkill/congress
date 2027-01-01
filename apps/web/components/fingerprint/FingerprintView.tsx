'use client';

import Link from 'next/link';
import { useTrack } from '@congress/core/analytics';
import { fingerprintName, pageTitle } from '@congress/core/pageTitles';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { BarList, Button, ComboBox, ErrorBox, LinkButton, LoadingRows, Notice, Pager, ProgressBar, RecordList, Select, StatTiles, type ListRecord } from '@congress/ui';
import { monthBuckets, NO_AREA, type FPChamber, type FPParty } from '@congress/core/fingerprint';
import { FAILED_TITLE, KEY_TITLE, SHOW_ALL, SHOW_FEWER, SUBJECTS_SHOWN } from '@congress/core/fingerprintWords';
import { currentCongress, PAGE_SIZE, type PartyKey } from '@congress/core/format';
import { toError } from '@congress/core/fetching';
import { useFingerprintView, type FingerprintParams } from '@congress/core/views/fingerprint';
import { MonthBars } from '../charts/viz';
import { useLandFocus, type Keep } from '../keepFocus';
import { ListHeader, ListPage } from '../page';
import { ago, useClock } from '../shell/Chrome';
import { NothingYet } from '../ui';
import { ByParty, Compare, Delegation, Section, ShareOfAreas, StateMap } from './panels';
import { useDocumentTitle } from '../useDocumentTitle';

// /fingerprint/{congress}?party=&state=&chamber=&area=&offset=: what a whole Congress, a party,
// a state's delegation or a party within a state works on. The data and words come from
// useFingerprintView (@congress/core/views/fingerprint); the phone app's screen says the same.
// The sections about who introduced the bills are drawn by ./panels.

type View = ReturnType<typeof useFingerprintView>;
type Loaded = NonNullable<View['view']>;

const focus = 'focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent';
const textLink = `inline-flex min-h-11 items-center underline underline-offset-4 ${focus}`;
const sectionTitle = 'm-0 text-section';

export function FingerprintView(props: FingerprintParams) {
  const v = useFingerprintView(props);
  useDocumentTitle(pageTitle(fingerprintName(props)));
  // "Try again" and "Rebuild" go with what they were under, until the Congress is read again.
  const land = useLandFocus(!v.q.error && (v.q.loading || !v.view));

  return (
    <ListPage>
      <ListHeader title={v.title} blurb={v.sentence}>
        <Link href={v.head.action[1]} className={textLink}>
          {v.head.action[0]}
        </Link>
      </ListHeader>
      <Filters v={v} />
      <Status v={v} />
      <Body v={v} land={land} />
    </ListPage>
  );
}

function Filters({ v }: { v: View }) {
  const { party, state, chamber } = v.scope;
  return (
    <div className="grid grid-cols-1 items-end gap-x-6 gap-y-4 tablet:grid-cols-2 desktop:grid-cols-4">
      <Select label="Congress" className="min-w-0" options={v.filters.congress} value={String(v.congress)} onChange={(c) => v.go({ congress: Number(c) })} />
      <Select label="Party" className="min-w-0" options={v.filters.party} value={party} onChange={(p) => v.go({ party: p as FPParty })} />
      <ComboBox label="State" className="min-w-0" options={v.filters.state} value={state} onChange={(s) => v.go({ state: s })} placeholder="All states" />
      <Select label="Chamber" className="min-w-0" options={v.filters.chamber} value={chamber} onChange={(c) => v.go({ chamber: c as FPChamber })} />
    </div>
  );
}

const waitingWords = (v: View) =>
  v.progress?.total ? `Building the ${v.cName}’s fingerprint from each member’s sponsored bills…` : v.progress ? 'Listing the members of this Congress…' : 'Loading the fingerprint…';

// Always on the page, so a change of the filters is heard: what is being waited for (not each
// step of it), then how many bills the choice has, or why there are none.
function Status({ v }: { v: View }) {
  let words = '';
  if (!v.demo && !v.q.error) {
    if (v.q.loading || !v.view) words = waitingWords(v);
    else words = v.notYet?.words ?? v.view.empty ?? `${v.view.tiles[0].value} bills and resolutions`;
  }
  return (
    <p role="status" className="sr-only">
      {words}
    </p>
  );
}

// Under the filters: why there is nothing to show yet, or the page.
function Body({ v, land }: { v: View; land: Keep }) {
  const { demo, q, progress, congress } = v;
  if (demo)
    return (
      <Notice
        title={KEY_TITLE}
        action={
          <a href="https://api.congress.gov/sign-up/" target="_blank" rel="noopener" className={textLink}>
            Get a free key
          </a>
        }
      >
        The legislative fingerprint of a Congress needs a congress.gov API key: the demo key allows about 10 requests an hour.
      </Notice>
    );
  if (q.error)
    return (
      <ErrorBox title={FAILED_TITLE} action={<Button onPress={land(v.retry)}>Try again</Button>}>
        {toError(q.error).message}
      </ErrorBox>
    );
  if (q.loading || !v.view)
    return (
      <div className="flex min-w-0 flex-col gap-4">
        {progress?.total ? (
          <ProgressBar
            label={waitingWords(v)}
            value={progress.done}
            max={progress.total}
            valueLabel={`${progress.done.toLocaleString()} of ${progress.total.toLocaleString()} members`}
          />
        ) : (
          <LoadingRows rows={6} label={waitingWords(v)} silent />
        )}
        {progress && (
          <p className="m-0 text-small text-muted">
            The first load of a Congress reads every member’s sponsored legislation from congress.gov, which can take ten minutes; you can leave this page and come back. After that it’s cached on the server (
            {congress === currentCongress() ? 'for a day' : 'for 30 days'}).
          </p>
        )}
      </div>
    );
  if (v.notYet) return <NothingYet {...v.notYet} />;
  return <Loaded key={`${v.congress}|${v.scope.party}|${v.scope.state}|${v.scope.chamber}`} v={v} view={v.view} land={land} />;
}

function Loaded({ v, view, land }: { v: View; view: Loaded; land: Keep }) {
  const clock = useClock();
  return (
    <>
      <section aria-label="Totals" className="flex min-w-0 flex-col gap-5">
        <StatTiles items={view.tiles} />
        {view.summary && <p className="m-0 max-w-[45rem] text-body">{view.summary}</p>}
      </section>

      {view.empty ? <Notice>{view.empty}</Notice> : <Bills v={v} view={view} />}

      <p className="m-0 flex flex-wrap items-center gap-x-4 text-small text-muted">
        <span>{v.builtFrom(v.at && clock ? ago(v.at, clock) : '')}</span>
        {/* pulled back by the quiet button's padding, so its words line up with the sentence above */}
        <Button variant="quiet" className="-ml-2.25" onPress={land(v.rebuild)}>
          Rebuild
        </Button>
      </p>
    </>
  );
}

// Everything about the bills of a choice that has some.
function Bills({ v, view }: { v: View; view: Loaded }) {
  const { congress, offset, href, now } = v;
  const { party, state } = v.scope;
  const { fp, members, bills, congressBills, list, subjects, words } = view;
  const picked = list?.title ?? null;
  const stateHref = (s: string) => href({ state: s, area: '', offset: 0 });
  // beside the subject bars, in the order view.sections names them
  const panel = {
    map: <StateMap key="map" fp={fp} members={members} bills={bills} party={party} words={words.map} stateHref={stateHref} />,
    // the counts by party sit under the same heading as the two-sided bars
    partySplit: null,
    bothParties: (
      <ByParty
        key="bothParties"
        fp={fp}
        bills={bills}
        words={words.bothParties}
        counts={view.sections.includes('partySplit') ? view.partyCounts : null}
        links={view.partyLinks}
        independents={view.independents}
      />
    ),
    share: <ShareOfAreas key="share" fp={fp} party={party as PartyKey} bills={bills} all={congressBills} words={words.share} />,
    compare: <Compare key="compare" fp={fp} words={words.compare} bills={bills} base={view.partyBase} />,
  };

  // "Show all" isn't in the address. It starts open when the address names a later subject.
  const [all, setAll] = useState<boolean | null>(null);
  const open = all ?? subjects.startOpen;
  const shown = open ? subjects.items : subjects.items.slice(0, SUBJECTS_SHOWN);

  // Focus follows the chosen subject: to its bills when it is chosen (or named by the address
  // the page opened on) and when their page changes, and back to its bar when the list goes
  // (Close, or the Back button).
  const track = useTrack();
  const bars = useRef<HTMLDivElement>(null);
  const listSection = useRef<HTMLElement>(null);
  const toList = useRef(true);
  // undefined until the first pass
  const last = useRef<string | null | undefined>(undefined);
  const lastOffset = useRef(offset);
  const showList = () => {
    const heading = listSection.current!.querySelector('h2')!;
    heading.scrollIntoView({ block: 'start', behavior: 'instant' });
    heading.focus({ preventScroll: true });
  };
  useEffect(() => {
    const before = last.current;
    last.current = picked;
    const paged = lastOffset.current !== offset;
    lastOffset.current = offset;
    // a shorter page would otherwise leave whatever follows the list on screen
    if (before === picked) return void (picked && paged && showList());
    const wanted = toList.current;
    toList.current = false;
    if (picked && wanted) return showList();
    // Focus that is still somewhere else (a filter, the bar just chosen again) stays there.
    const lost = document.activeElement === document.body || listSection.current?.contains(document.activeElement);
    if (!before || !lost) return;
    const at = shown.findIndex((s) => s.id === before);
    // the bar it came from; the note's link for the bills with no area; else "Show all"
    const target = at >= 0 ? bars.current!.querySelectorAll('button')[at] : bars.current!.parentElement!.querySelector<HTMLElement>(before === NO_AREA ? '[data-no-area]' : '[data-show-all]');
    target?.focus();
  });

  // Its bars are buttons, not SceneSvg's marks, so this sends the chart event itself.
  const choose = (id: string | null) => {
    track('chart', { chart: 'policy-areas', action: 'open' });
    setAll(open);
    toList.current = !!id;
    v.selectArea(id);
  };
  const chooseNoArea = (e: MouseEvent) => {
    // a new tab or window of the address, as any link does
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (picked === NO_AREA) return showList();
    toList.current = true;
  };

  return (
    <>
      <div className="grid min-w-0 grid-cols-1 items-start gap-11.5 desktop:grid-cols-2 desktop:gap-18">
        <section aria-labelledby="by-subject" className="flex min-w-0 flex-col items-start gap-5">
          <h2 id="by-subject" className={sectionTitle}>
            By subject
          </h2>
          <p className="m-0 text-small text-muted">
            {open ? subjects.note.areasOpen : subjects.note.areas}{' '}
            {subjects.note.noArea && (
              <Link data-no-area href={subjects.note.noArea.href} scroll={false} onClick={chooseNoArea} className={`${textLink} text-accent`}>
                {subjects.note.noArea.text}
              </Link>
            )}
          </p>
          <div ref={bars} className="w-full">
            <BarList label="Bills by subject" items={shown} selected={picked} onSelect={choose} />
          </div>
          {subjects.more && (
            <Button data-show-all aria-expanded={open} onPress={() => setAll(!open)}>
              {open ? SHOW_FEWER : SHOW_ALL}
            </Button>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-11.5 desktop:gap-15">{view.sections.map((id) => panel[id])}</div>
      </div>

      {list && (
        <section ref={listSection} aria-labelledby="chosen" className="flex min-w-0 scroll-mt-4 flex-col gap-4">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <h2 id="chosen" tabIndex={-1} className={`${sectionTitle} ${focus}`}>
              {list.title}
            </h2>
            <p className="num m-0 text-small text-muted">
              {list.count}, {v.scopeLabel}
            </p>
            <LinkButton className="ml-auto" href={href({ area: '', offset: 0 })} routerOptions={{ scroll: false }}>
              Close
            </LinkButton>
          </div>
          <RecordList records={list.rows.map(billRecord)} />
          <Pager offset={offset} size={PAGE_SIZE} total={list.total} hrefFor={(o) => href({ area: picked!, offset: o })} />
        </section>
      )}

      {view.delegation && <Delegation rows={view.delegation} words={words.members} />}

      <Section title="Where they stand">
        <div className="max-w-[45rem]">
          <BarList label="Where they stand" items={view.stages} />
        </div>
      </Section>
      <Section title="Introduced per month">
        <div className="on-page">
          <MonthBars months={monthBuckets(view.items, congress, now)} />
        </div>
      </Section>
    </>
  );
}

const billRecord = (b: NonNullable<Loaded['list']>['rows'][number]): ListRecord => ({
  key: b.key,
  number: b.number,
  title: b.title,
  href: b.href,
  meta: (
    <>
      <Link href={b.sponsor.href}>{b.sponsor.name}</Link> {b.sponsor.letters}
    </>
  ),
  status: b.status,
  date: b.date,
  testID: 'bill-row',
});
