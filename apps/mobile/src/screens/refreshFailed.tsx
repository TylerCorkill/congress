import { createContext, useContext, type ReactNode } from 'react';
import { REFRESH_FAILED, toError } from '@congress/core/fetching';
import { Button, Notice } from '@congress/ui';

// A refresh that fails keeps the record on screen. A screen wraps itself in KeptRecord, and the
// VoteBody under its band says the refresh failed, with a way to try again.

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
