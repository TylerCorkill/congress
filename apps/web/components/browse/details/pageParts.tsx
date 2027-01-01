'use client';

import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import type { RecordGroup } from '@congress/core/browse/details';
import type { PageHistory, PageLink } from '@congress/core/browse/recordPage';
import { safeUrl } from '@congress/core/format';
import { ActionList, FactList, Frame, LinkButton, RecordSection } from '@congress/ui';
import { linkCitations } from '@/lib/citations';
import { CopyLink, SourceCard } from '../../page';
import { Held, type Keep } from '../../keepFocus';
import { Part, type PartState } from '../../refreshFailed';

// The pieces the nomination, treaty and amendment pages are built from, over the `page` data
// of their @congress/core/browse hooks.

// Alone in a rail, so a full target below 700.
const link = 'underline underline-offset-4 max-tablet:inline-flex max-tablet:min-h-11 max-tablet:min-w-6 max-tablet:items-center';

/** The controls under the band's sentence. */
export function HeroActions({ site }: { site?: string | null }) {
  const url = safeUrl(site);
  return (
    <>
      <CopyLink />
      {url && (
        <LinkButton href={url} target="_blank" rel="noopener">
          Open on congress.gov
        </LinkButton>
      )}
    </>
  );
}

/** A fact's value is `values` (one to a line), `links` (in a row) or plain `value`. */
export type Glance = {
  label: string;
  values?: { text: string; href?: string | null }[];
  links?: { label: string; href?: string | null }[];
  value?: ReactNode;
};

const maybeLink = (text: string, href?: string | null) =>
  href ? (
    <Link href={href} className={link}>
      {text}
    </Link>
  ) : (
    text
  );

export function GlanceFrame({ facts }: { facts: Glance[] }) {
  if (!facts.length) return null;
  return (
    <Frame title="At a glance">
      <FactList
        facts={facts.map((f) => ({
          label: f.label,
          value: f.values
            ? f.values.map((v, i) => (
                <span key={i} className="block">
                  {maybeLink(v.text, v.href)}
                </span>
              ))
            : f.links
              ? f.links.map((l, i) => (
                  <Fragment key={i}>
                    {i > 0 && ', '}
                    {maybeLink(l.label, l.href)}
                  </Fragment>
                ))
              : f.value,
        }))}
      />
    </Frame>
  );
}

export type LinkGroup = { heading?: string; items: { key?: string; label: string; href?: string | null; sub?: string | null }[] };

/** A frame of links: each with its own words under it, or a heading over each group. Nothing while every group is empty. */
export function LinksFrame({ title, groups }: { title: string; groups: LinkGroup[] }) {
  const shown = groups.filter((g) => g.items.length);
  if (!shown.length) return null;
  return (
    <Frame title={title}>
      {shown.map((g, i) => (
        <div key={g.heading ?? i} className="border-t border-line py-3">
          {g.heading && <h3 className="m-0 pb-1 font-sans text-small font-normal text-muted">{g.heading}</h3>}
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0 text-body wrap-anywhere">
            {g.items.map((it, j) => (
              <li key={it.key ?? j}>
                {maybeLink(it.label, it.href)}
                {it.sub && <span className="block text-muted">{it.sub}</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </Frame>
  );
}

/** A record's linked groups, headed by their section names. */
export const linkGroups = (groups: RecordGroup[]): LinkGroup[] => groups.map((g) => ({ heading: g.section, items: g.items }));

/** What happened, newest first: rows while the actions load, and a way to try again. */
export function History({ title, state, history, congress, onRetry }: { title: string; state: PartState & { retry?: () => void }; history: PageHistory[]; congress: number; onRetry: () => void }) {
  const body = (keep: Keep) =>
    !state.loading && !state.error && !history.length ? null : (
      <Part state={state} keep={keep} label={`Loading ${title.toLowerCase()}`} onRetry={state.retry ?? onRetry}>
        {() =>
          (
            <ActionList
              actions={history.map((h) => ({
                date: h.date,
                text: (
                  <>
                    {linkCitations(h.text, congress, h.isoDate)}
                    {h.vote && (
                      <>
                        {' '}
                        <Link href={h.vote.href} className="whitespace-nowrap">
                          {h.vote.label}
                        </Link>
                      </>
                    )}
                  </>
                ),
                official: h.official && linkCitations(h.official, congress, h.isoDate),
              }))}
            />
          )
        }
      </Part>
    );
  // round the section, which goes when a second try turns out to have no history
  return <Held>{(keep) => <RecordSection title={title}>{body(keep)}</RecordSection>}</Held>;
}

/** The end of the page: the way to the rest of its kind, then where it came from. */
export function PageEnd({ more, apiPath }: { more: PageLink; apiPath: string }) {
  return (
    <>
      <p className="m-0">
        <Link href={more.href} className={`inline-flex min-h-11 items-center ${link}`}>
          {more.label}
        </Link>
      </p>
      <SourceCard apiPath={apiPath} />
    </>
  );
}
