'use client';

import Script from 'next/script';
import { useEffect, useLayoutEffect } from 'react';
import { useTrack } from '@congress/core/analytics';
import { createViewFilter, type AnalyticsSettings, type Tracker } from '@/lib/analytics';

// The host of a link to another site, else null. Reads the attribute: an SVG link's `href`
// property isn't a string.
function outboundHost(link: Element): string | null {
  try {
    const url = new URL(link.getAttribute('href') as string, document.baseURI);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.host !== window.location.host ? url.hostname : null;
  } catch {
    return null;
  }
}

/** The Umami script, and a count of clicks to other sites. Providers draws it, once, when a website ID is set. */
export function Analytics({ websiteId, scriptUrl, tracker }: AnalyticsSettings & { tracker: Pick<Tracker, 'ready' | 'failed'> }) {
  const track = useTrack();
  // One listener for every link. It only watches, and in the capture phase, where no
  // component can stop the click first. Enter on a link arrives as a click too.
  useEffect(() => {
    const count = (e: MouseEvent) => {
      // The main button for a click, the middle one for an auxclick.
      if (e.button !== (e.type === 'click' ? 0 : 1) || !(e.target instanceof Element)) return;
      const link = e.target.closest('a[href]');
      const host = link && outboundHost(link);
      if (host) track('outbound', { host });
    };
    document.addEventListener('click', count, true);
    document.addEventListener('auxclick', count, true);
    return () => {
      document.removeEventListener('click', count, true);
      document.removeEventListener('auxclick', count, true);
    };
  }, [track]);
  // The script looks this up by name. A layout effect runs before next/script's effect adds it.
  useLayoutEffect(() => {
    window.umamiBeforeSend ??= createViewFilter();
  }, []);
  return (
    <Script
      src={scriptUrl}
      strategy="afterInteractive"
      data-website-id={websiteId}
      data-exclude-search="true"
      data-exclude-hash="true"
      data-do-not-track="true"
      data-before-send="umamiBeforeSend"
      onReady={tracker.ready}
      onError={tracker.failed}
    />
  );
}
