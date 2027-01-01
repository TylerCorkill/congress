'use client';

import type { congressApi } from '@congress/api/generated';
import { createContext, createElement, useCallback, useContext, useRef, type ReactNode } from 'react';
import type { CollectionKey } from './browse/keys';
import type { CommitteeTab } from './browse/committees';
import type { MemberTab } from './routeParams';
import type { Reading } from './search';
import type { senateApi } from './store/senateApi';
import type { BillTab } from './views/bill';

// Usage events: what the apps may report, and a tracker injected by each app (like the
// navigator in ./nav) so core never knows where events go. Without a TrackProvider,
// useTrack() does nothing (the native app). Web: apps/web/lib/analytics.ts sends to Umami.

export type SearchKind = Reading['kind'] | 'unknown';
export type SearchResult = 'opened' | 'listed' | 'none' | 'error';
export type FilterList = 'bills' | 'members' | 'votes' | 'fingerprint' | 'search' | CollectionKey;
/** `text` means a list's text box ("Filter this page", a member's name) was used, never what was typed. */
export type FilterName =
  | 'congress' | 'chamber' | 'type' | 'sort' | 'dates' | 'state' | 'party' | 'status' | 'session' | 'result' | 'year' | 'page-size' | 'text';
export type ChartName =
  | 'bill-progress' | 'bill-support' | 'bill-votes' | 'vote-seats' | 'party-map' | 'vote-margins' | 'nomination-stages' | 'nomination-votes'
  | 'meeting-calendar' | 'record-pages' | 'policy-areas' | 'bills-by-month' | 'bills-by-congress';
/** An endpoint's name in the code, or a load that bypasses the store: the fingerprint, the bill title search. */
export type LoadEndpoint = keyof typeof congressApi.endpoints | keyof typeof senateApi.endpoints | 'fingerprint' | 'bill-titles';

// The privacy page (apps/web/app/privacy/page.tsx) describes these events: change it with
// this list when adding an event, a property, or a value that says something new about a
// visitor. Never rename a value (Umami would count the old and new names apart).
export type Events = {
  search: { kind: SearchKind; result: SearchResult };
  filter: { list: FilterList; name: FilterName };
  tab: { page: 'bill'; tab: BillTab } | { page: 'member'; tab: MemberTab } | { page: 'committee'; tab: CommitteeTab };
  chart: { chart: ChartName; action: 'open' | 'table' };
  'copy-link': undefined;
  /** `new URL(href).hostname`: the one open value (members and committees have their own sites). */
  outbound: { host: string };
  'rate-limit': undefined;
  'load-error': { endpoint: LoadEndpoint; status: number | 'network' };
};

export type EventName = keyof Events;
export type TrackArgs = {
  [N in EventName]: Events[N] extends undefined ? [name: N, data?: undefined] : [name: N, data: Events[N]];
}[EventName];
export type Track = (...args: TrackArgs) => void;

const ignore: Track = () => {};
const TrackContext = createContext<Track>(ignore);

export function TrackProvider({ track, children }: { track: Track; children?: ReactNode }) {
  return createElement(TrackContext, { value: track }, children);
}

/** The app's tracker: the same function on every render, so effects can depend on it. */
export function useTrack(): Track {
  return useContext(TrackContext);
}

/** For a list's text box: sends `filter` with `text` once while the list is open, when something is first typed. */
export function useTrackText(list: FilterList) {
  const track = useTrack();
  const sent = useRef<FilterList>(undefined);
  return useCallback(
    (text: string) => {
      if (!text || sent.current === list) return;
      sent.current = list;
      track('filter', { list, name: 'text' });
    },
    [track, list],
  );
}
