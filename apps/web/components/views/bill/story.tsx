'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { ActionList, Button, LoadingRows, Notice, PartyVoteTable, ProgressSteps, RecordSection, VoteList, type ProgressStep } from '@congress/ui';
import { toError } from '@congress/core/fetching';
import { safeUrl } from '@congress/core/format';
import { useNavigator } from '@congress/core/nav';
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
import { linkCitations } from '@/lib/citations';
import { VoteChart } from '../../charts/billCharts';
import { KeyRequired } from '../../page';
import { Loading } from '../../ui';

// The bill page's three sections: "What it would do", "The vote" and "How it got here". What
// they say and when comes from @congress/core/views/bill.

const link = 'inline-flex min-h-11 items-center self-start underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent';

// A section that didn't load: its own message, and a way to try again.
function Failed({ title, error, onRetry }: { title: string; error?: unknown; onRetry: () => void }) {
  return (
    <Notice urgent title={title} action={<Button onPress={onRetry}>Try again</Button>}>
      {toError(error).message}
    </Notice>
  );
}

export function WouldSection({ would, summariesHref, onRetry }: { would: WhatItWouldDo; summariesHref: string; onRetry: () => void }) {
  const nav = useNavigator();
  // The tab is further down the page: go there, then choose it.
  const toSummaries = () => {
    const tabs = document.getElementById('bill-tabs')!;
    tabs.scrollIntoView();
    tabs.focus({ preventScroll: true });
    nav.push(summariesHref, { scroll: false });
  };
  if (would.status === 'none') return null;
  return (
    <RecordSection title={BILL_SECTIONS.would}>
      {would.status === 'loading' ? (
        <LoadingRows label={sectionLoading(BILL_SECTIONS.would)} />
      ) : would.status === 'error' ? (
        <Failed title={SUMMARY_FAILED} error={would.error} onRetry={onRetry} />
      ) : (
        <div className="flex flex-col gap-3">
          <p className="m-0 max-w-[38em] font-serif text-reading wrap-break-word text-pretty">{would.text}</p>
          <p className="m-0 text-small text-muted">{WOULD_SOURCE[would.source!]}</p>
          {would.more && (
            <Link
              href={summariesHref}
              className={link}
              onClick={(e) => {
                e.preventDefault();
                toSummaries();
              }}
            >
              {MORE_SUMMARY_LINK}
            </Link>
          )}
        </div>
      )}
    </RecordSection>
  );
}

// The chosen roll call: which it is, how the parties split and the way to each member's vote.
function ChosenVote({ row }: { row: BillVoteRow }) {
  const official = safeUrl(row.officialHref);
  return (
    <div id={`bill-vote-${row.key}`} className="flex scroll-mt-4 flex-col gap-4">
      <p className="num m-0 text-small text-muted">{voteLine(row)}</p>
      {row.status === 'loading' && <LoadingRows label={`Loading ${row.number}`} />}
      {row.status === 'error' && <Notice urgent>{row.failedText}</Notice>}
      {row.splitSentence && <p className="m-0 max-w-[38em] font-serif text-lede text-pretty">{row.splitSentence}</p>}
      {row.parties && hasPartyVotes(row.parties) && <PartyVoteTable parties={row.parties.map(({ nv, ...p }) => ({ ...p, notVoting: nv }))} />}
      {!row.noPage && (
        <Link href={row.href} className={link}>
          {VOTE_MEMBERS_LINK}
        </Link>
      )}
      {official && (
        <a href={official} target="_blank" rel="noopener" className={link}>
          {OFFICIAL_ROLL_CALL}
        </a>
      )}
    </div>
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
}: {
  section: ReturnType<typeof useBillVoteSection>;
  /** Said when a chamber passed the bill without a recorded vote. */
  unrecorded?: string;
  status: 'loading' | 'error' | 'ready';
  error?: unknown;
  onRetry: () => void;
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const demoKey = useDemoKey();
  const { chosen, others, chart } = section;
  if (status === 'ready' && !chosen && !unrecorded) return null;

  // A chart point goes to its vote: the chosen one above, or its row in the list.
  const jump = (i: number) => {
    const id = `bill-vote-${chart.keys[i]}`;
    document.querySelector(`#${id}, [data-testid="${id}"]`)!.scrollIntoView({ block: 'start' });
  };
  return (
    <RecordSection title={BILL_SECTIONS.vote}>
      {status === 'loading' ? (
        <LoadingRows label={sectionLoading(BILL_SECTIONS.vote)} />
      ) : status === 'error' ? (
        <Failed title={VOTES_FAILED} error={error} onRetry={onRetry} />
      ) : !chosen ? (
        <p className="m-0 max-w-[38em] font-serif text-lede text-pretty">{unrecorded}</p>
      ) : (
        <div className="flex min-w-0 flex-col gap-5">
          <ChosenVote row={chosen} />
          {others.length > 0 && (
            <Button className="self-start" onPress={() => setOpen(!open)} aria-expanded={open}>
              {open ? HIDE_OTHER_VOTES : otherVotesLabel(others.length)}
            </Button>
          )}
          {open && others.length > 0 && (
            <>
              {demoKey ? (
                <KeyRequired what={YES_SHARE_CHART} />
              ) : chart.rows.length >= 2 ? (
                <div className="on-page flex flex-col gap-2">
                  <h3 className="m-0 font-sans text-body-strong">{YES_SHARE_TITLE}</h3>
                  <p className="m-0 text-small text-muted">{YES_SHARE_NOTE}</p>
                  <VoteChart votes={chart.rows} onSelect={jump} />
                </div>
              ) : (
                chart.loading && <Loading msg={LOADING_ROLL_CALLS} />
              )}
              <VoteList votes={others.map(voteListItem)} />
            </>
          )}
        </div>
      )}
    </RecordSection>
  );
}

function committeeLinks(committees: BillActionRow['committees']): ReactNode {
  if (!committees.length) return null;
  return committees.map((c, i) => (
    <span key={i}>
      {i > 0 && ', '}
      {c.href ? <Link href={c.href}>{c.name}</Link> : c.name}
    </span>
  ));
}

export function StorySection({
  status,
  error,
  onRetry,
  steps,
  stepsLabel,
  rows,
  congress,
  children,
}: {
  status: 'loading' | 'error' | 'ready';
  error?: unknown;
  onRetry: () => void;
  steps: ProgressStep[];
  stepsLabel: string;
  rows: BillActionRow[];
  congress: number;
  /** After the list: the progress and amendments chart. */
  children?: ReactNode;
}) {
  const [all, setAll] = useState(false);
  return (
    <RecordSection title={BILL_SECTIONS.story}>
      {status === 'loading' ? (
        <LoadingRows label={sectionLoading(BILL_SECTIONS.story)} />
      ) : status === 'error' ? (
        <Failed title={ACTIONS_FAILED} error={error} onRetry={onRetry} />
      ) : (
        <div className="flex min-w-0 flex-col gap-6">
          <ProgressSteps steps={steps} aria-label={stepsLabel} />
          {rows.length ? (
            <ActionList
              actions={(all ? rows : rows.slice(0, FIRST_ACTIONS)).map((a) => ({
                date: a.date,
                text: linkCitations(a.text, congress, a.isoDate),
                official: a.official && linkCitations(a.official, congress, a.isoDate),
                chamber: a.chamber,
                meta: committeeLinks(a.committees),
              }))}
            />
          ) : (
            <p className="m-0 text-muted">{NO_ACTIONS}</p>
          )}
          {rows.length > FIRST_ACTIONS && (
            <Button variant="quiet" className="self-start" onPress={() => setAll((x) => !x)} aria-expanded={all}>
              {all ? FEWER_ACTIONS : allActionsLabel(rows.length)}
            </Button>
          )}
          {children}
        </div>
      )}
    </RecordSection>
  );
}
