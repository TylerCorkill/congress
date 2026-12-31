'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { toError } from '@congress/core/fetching';
import type { PageFact, PageHistory, PageLink } from '@congress/core/browse/recordPage';
import { safeUrl } from '@congress/core/format';
import { ActionList, Button, FactList, Frame, LinkButton, LoadingRows, Notice, RecordSection } from '@congress/ui';
import { linkCitations } from '@/lib/citations';
import { CopyLink, SourceCard } from '../../page';

// The pieces the nomination, treaty and amendment pages are built from, over the `page` data
// of their @congress/core/browse hooks.

const link = 'underline underline-offset-4';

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

export function GlanceFrame({ facts }: { facts: PageFact[] }) {
  return (
    <Frame title="At a glance">
      <FactList
        facts={facts.map((f) => ({
          label: f.label,
          value: f.values.map((v, i) => (
            <span key={i} className="block">
              {v.href ? (
                <Link href={v.href} className={link}>
                  {v.text}
                </Link>
              ) : (
                v.text
              )}
            </span>
          )),
        }))}
      />
    </Frame>
  );
}

/** What happened, newest first: rows while the actions load, and a way to try again. */
export function History({ title, state, history, congress, onRetry }: { title: string; state: { loading: boolean; error?: unknown }; history: PageHistory[]; congress: number; onRetry: () => void }) {
  let body: ReactNode = null;
  if (state.loading) body = <LoadingRows label={`Loading ${title.toLowerCase()}`} />;
  else if (state.error)
    body = (
      <Notice urgent action={<Button onPress={onRetry}>Try again</Button>}>
        {toError(state.error).message}
      </Notice>
    );
  else if (history.length)
    body = (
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
    );
  return <RecordSection title={title}>{body}</RecordSection>;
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
