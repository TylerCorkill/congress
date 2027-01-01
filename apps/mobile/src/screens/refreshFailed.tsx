import { createContext, useContext, type ReactNode } from 'react';
import { View } from 'react-native';
import { REFRESH_FAILED, toError } from '@congress/core/fetching';
import { Button, LoadingRows, Notice } from '@congress/ui';

// A refresh that fails keeps what is on screen, and says so with a way to try again. For the
// record itself, a screen wraps itself in KeptRecord and the VoteBody under its band says it. A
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
  if (!error) return null;
  return (
    <Notice urgent title={REFRESH_FAILED} action={onRetry && <Button onPress={onRetry}>Try again</Button>}>
      {toError(error).message}
    </Notice>
  );
}

export type PartState = { loading: boolean; error?: unknown; data?: unknown };

/**
 * A part of a page: rows while it loads, a failure (under `title`) with "Try again", and what it
 * read. What was read (`data`) stays when reading it again fails.
 */
export function Part({ state: { loading, error, data }, title, label = 'Loading…', onRetry, children }: { state: PartState; title?: string; label?: string; onRetry?: () => void; children: () => ReactNode }) {
  if (loading) return <LoadingRows label={label} />;
  const kept = data !== undefined;
  return (
    <>
      {error ? (
        <View style={kept && { marginBottom: 16 }}>
          <Notice urgent title={kept ? REFRESH_FAILED : title} action={onRetry && <Button onPress={onRetry}>Try again</Button>}>
            {toError(error).message}
          </Notice>
        </View>
      ) : null}
      {!error || kept ? children() : null}
    </>
  );
}
