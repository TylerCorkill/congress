import type { Track, TrackArgs } from '@congress/core/analytics';
import { untypedTitle } from '@congress/core/pageTitles';

// The web's side of @congress/core/analytics: Umami. components/Analytics.tsx loads its
// script and tells the tracker how that went.

/** Set by app/layout.tsx when UMAMI_WEBSITE_ID is. */
export type AnalyticsSettings = { websiteId: string; scriptUrl: string };

/** What the Umami script puts on window. A function builds the payload from its own. */
export type Umami = {
  track(...args: [name: string, data?: object] | [build: (page: object) => object]): unknown;
};

/** The script's data-before-send hook: what it returns is sent, and false sends nothing. */
export type BeforeSend = (type: string, payload: unknown) => unknown;

declare global {
  interface Window {
    umami?: Umami;
    umamiBeforeSend?: BeforeSend;
  }
}

export type Tracker = {
  track: Track;
  /** The script has loaded: send what was waiting. */
  ready(): void;
  /** The script won't load: drop what was waiting and everything after. */
  failed(): void;
};

/** How many events wait for the script; later ones are dropped. */
export const QUEUE_LIMIT = 20;

// Tracking never breaks a page or logs: each call is guarded against a throw and a rejection.
function quietly(call: () => unknown) {
  try {
    Promise.resolve(call()).catch(() => {});
  } catch {
    // Dropped.
  }
}

export function createTracker(): Tracker {
  let state: 'waiting' | 'loaded' | 'failed' = 'waiting';
  let queue: { event: TrackArgs; url: string }[] = [];
  const failed = () => {
    state = 'failed';
    queue = [];
  };
  return {
    track: (...event) => {
      quietly(() => {
        if (state === 'loaded') return window.umami?.track(...event);
        // Umami would read the address at the time of sending, by when the page may have
        // changed: keep the one the event came from, without its query or hash.
        if (state === 'waiting' && queue.length < QUEUE_LIMIT) queue.push({ event, url: window.location.origin + window.location.pathname });
      });
    },
    ready: () => {
      if (!window.umami) return failed();
      state = 'loaded';
      const waiting = queue;
      queue = [];
      for (const { event: [name, data], url } of waiting) quietly(() => window.umami?.track((page) => ({ ...page, name, data, url })));
    },
    failed,
  };
}

function withoutTyped(payload: unknown) {
  if (typeof payload !== 'object' || payload === null || !('title' in payload) || typeof payload.title !== 'string') return payload;
  const title = untypedTitle(payload.title);
  return title === payload.title ? payload : { ...payload, title };
}

// The script counts a view 0.3 s after each address change, so two quick changes (a search
// that opens a record) count the last address twice. This drops a view of the address last
// sent. Named events, and anything unexpected, pass through. The payload carries the page's
// title, and a search page's has the words searched for: those are taken out of everything.
export function createViewFilter(): BeforeSend {
  let last: string | undefined;
  return (type, sent) => {
    const payload = withoutTyped(sent);
    if (type !== 'event' || typeof payload !== 'object' || payload === null || 'name' in payload) return payload;
    if (!('url' in payload) || typeof payload.url !== 'string') return payload;
    if (payload.url === last) return false;
    last = payload.url;
    return payload;
  };
}
