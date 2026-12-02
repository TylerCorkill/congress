'use client';

import Link from 'next/link';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { markRead, refreshWatchlist, watchId, type WatchItem } from '@/store/watchlistSlice';
import { fmtDate, label, ordinal } from '@/lib/format';
import { billHref } from '@/lib/routes';
import { TrackButton } from '../bills';
import { Badge, Button, Tooltip } from '@congress/ui';
import { Loading, PageHead, Spacer, StagePill } from '../ui';

export function WatchlistView() {
  const dispatch = useAppDispatch();
  const wl = useAppSelector((s) => s.watchlist);
  if (!wl.hydrated) return <Loading />;
  const n = wl.bills.length;
  return (
    <>
      <PageHead
        title="Watchlist"
        sub={`${n} tracked bill${n === 1 ? '' : 's'} · saved in this browser and checked for updates when you open the app (at most every 6 hours)${
          wl.lastRefresh ? ` · last checked ${new Date(wl.lastRefresh).toLocaleString()}` : ''
        }`}
      >
        <Spacer />
        {n > 0 && (
          <Button variant="primary" isDisabled={wl.refreshing} onPress={() => dispatch(refreshWatchlist())}>
            {wl.refreshing ? 'Checking…' : '↻ Check for updates'}
          </Button>
        )}
      </PageHead>
      {wl.errors.length > 0 && (
        <div className="card mb-4 px-[18px] py-4 text-small text-danger">
          {wl.errors.map((e) => (
            <div key={e}>{e}</div>
          ))}
        </div>
      )}
      <div className="card">
        {n ? (
          wl.bills.map((b) => <WatchRow key={watchId(b.congress, b.type, b.number)} b={b} onRead={() => dispatch(markRead(watchId(b.congress, b.type, b.number)))} />)
        ) : (
          <div className="px-4 py-10 text-center text-muted">
            Nothing tracked yet. Open any bill and click <b>☆ Track bill</b> to follow its progress.
          </div>
        )}
      </div>
    </>
  );
}

function WatchRow({ b, onRead }: { b: WatchItem; onRead: () => void }) {
  const c = b.current;
  const recent = (b.history || []).slice(0, 3);
  const href = billHref(b.congress, b.type, b.number);
  return (
    <div className={`border-t border-line px-[18px] py-4 first:border-t-0 ${b.unread ? 'watch-unread' : ''}`}>
      <div className="flex flex-wrap items-center gap-3">
        <Link className="bill-num" href={href}>
          {label(b.type, b.number)}
        </Link>
        <span className="text-small text-muted">{ordinal(b.congress)} Congress</span>
        <StagePill stage={c?.stage || 'Introduced'} />
        {b.unread && <Badge>updated</Badge>}
        <Spacer />
        {b.unread && (
          <Tooltip content="Mark as seen">
            <Button variant="quiet" onPress={onRead}>
              ✓ Seen
            </Button>
          </Tooltip>
        )}
        <TrackButton congress={b.congress} type={b.type} number={b.number} compact />
      </div>
      <Link className="bill-title mt-1" href={href}>
        {c?.title}
      </Link>
      <div className="mt-[3px] text-small text-muted">
        {c?.sponsor ? c.sponsor + ' · ' : ''}
        {c?.cosponsorCount ?? 0} cosponsors
        {c?.latestAction && (
          <>
            <br />
            <b>{fmtDate(c.latestAction.actionDate)}</b> · {c.latestAction.text}
          </>
        )}
      </div>
      {recent.length > 0 && (
        <div className="mt-2.5 rounded-control bg-surface-2 px-3 py-2.5 text-small">
          <b>Recent changes</b>
          {recent.map((h) => (
            <div key={h.at}>
              <div className="mt-1.5 text-small text-muted">{new Date(h.at).toLocaleString()}</div>
              <ul className="mt-1 list-disc pl-[18px]">
                {h.changes.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
