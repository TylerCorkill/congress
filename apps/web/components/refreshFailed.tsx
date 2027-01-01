'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { REFRESH_FAILED, toError } from '@congress/core/fetching';
import { Button, LoadingRows, Notice } from '@congress/ui';
import { Held, type Keep } from './keepFocus';

// A refresh that fails keeps what is on screen, and says so with a way to try again. For the
// record itself, a page wraps itself in KeptRecord and the VoteBody under its band says it. A
// part that loads on its own draws itself through Part, and says it in place.

type Props = {
  /** Why the last refresh failed; nothing while the record is up to date. */
  error: unknown;
  onRetry?: () => void;
};

const Refresh = createContext<Props>({ error: undefined });

export function KeptRecord({ children, ...refresh }: Props & { children: ReactNode }) {
  return <Refresh value={refresh}>{children}</Refresh>;
}

export function RefreshNotice() {
  const { error, onRetry } = useContext(Refresh);
  // The notice goes once the record is read again, and its button with it: focus stays here.
  return (
    <Held>
      {(keep) =>
        !!error && (
          <Notice urgent title={REFRESH_FAILED} action={onRetry && <Button onPress={keep(onRetry)}>Try again</Button>}>
            {toError(error).message}
          </Notice>
        )
      }
    </Held>
  );
}

export type PartState = { loading: boolean; error?: unknown; data?: unknown };

/**
 * A part of a page: rows while it loads, a failure (under `title`) with "Try again", and what it
 * read. What was read (`data`) stays when reading it again fails. `keep` is for a caller that
 * holds the keyboard's place further out, round something the part can remove.
 */
export function Part({ state: { loading, error, data }, title, label = 'Loading…', onRetry, keep: outer, children }: { state: PartState; title?: string; label?: string; onRetry?: () => void; keep?: Keep; children: (keep: Keep) => ReactNode }) {
  const kept = data !== undefined;
  const draw = (keep: Keep) =>
    loading ? (
      <LoadingRows label={label} />
    ) : (
      <>
        {!!error && (
          <div className={kept ? 'pb-4' : undefined}>
            <Notice urgent title={kept ? REFRESH_FAILED : title} action={onRetry && <Button onPress={keep(onRetry)}>Try again</Button>}>
              {toError(error).message}
            </Notice>
          </div>
        )}
        {(!error || kept) && children(keep)}
      </>
    );
  return outer ? draw(outer) : <Held>{draw}</Held>;
}
