import Link from 'next/link';
import { heroTitleSize, PartyVoteTable } from '@congress/ui';
import type { FrontLead, FrontStory } from '@congress/core/views/frontPage';

// The front page above the Bills list: what Congress just did. Its data and words come from
// useFrontPage (@congress/core/views/frontPage), through useBillsView.

const link = 'text-ink underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-accent';
const TITLE_SIZE = { display: 'text-display', displayMd: 'text-display-md', displaySm: 'text-display-sm' } as const;
const meta = 'num m-0 text-small text-muted';
const official = 'm-0 font-serif text-reading text-pretty wrap-break-word';

/** The first story, as the page's title; one that was a vote has its counts by party. */
export function FrontLeadStory({ lead }: { lead: FrontLead }) {
  return (
    <article className="flex min-w-0 flex-col gap-5">
      <h1 className={`m-0 font-serif text-balance wrap-break-word ${TITLE_SIZE[heroTitleSize(lead.headline)]}`}>
        <Link href={lead.href} className={link}>
          {lead.headline}
        </Link>
      </h1>
      {lead.detail && <p className={official}>{lead.detail}</p>}
      {lead.split && <p className="m-0 font-serif text-lede text-pretty">{lead.split}</p>}
      <p className={meta}>{lead.meta}</p>
      {lead.totals && (
        <div className="border-t border-ink pt-2">
          <PartyVoteTable parties={lead.totals.map(({ nv, ...party }) => ({ ...party, notVoting: nv }))} />
        </div>
      )}
    </article>
  );
}

/** Up to three more, in three columns from 700px: one or two don't stretch across. */
export function FrontStories({ stories }: { stories: FrontStory[] }) {
  return (
    <ul className="m-0 grid list-none grid-cols-1 items-start gap-10 p-0 tablet:grid-cols-3">
      {stories.map((story) => (
        <li key={story.href} className="min-w-0">
          <article className="flex min-w-0 flex-col gap-2.5 border-t border-ink pt-5">
            <h2 className="m-0 font-serif text-panel text-balance wrap-break-word">
              <Link href={story.href} className={`${link} max-tablet:inline-flex max-tablet:min-h-11 max-tablet:min-w-6 max-tablet:items-center`}>
                {story.headline}
              </Link>
            </h2>
            {story.detail && <p className={official}>{story.detail}</p>}
            <p className={meta}>{story.meta}</p>
          </article>
        </li>
      ))}
    </ul>
  );
}
