'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { currentTab, sectionOf } from '@congress/core/sections';
import { withParams } from '@congress/core/routes';
import { useDemoKey, useLastFetched, useRateLimit } from '@congress/core/store';
import { Notice } from '@congress/ui';
import { pageBox } from './frame';

// The parts of the page frame around the masthead: the demo-key / rate-limit banner above
// it, the section's tab row under it and the footer.

// Re-renders every `ms` so relative times ("4 minutes ago") stay current; null until mounted
// so server and client render the same.
export function useClock(ms = 30_000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, ms);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [ms]);
  return now;
}

export function ago(t: number, now: number) {
  const m = Math.round((now - t) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} hour${h === 1 ? '' : 's'} ago`;
  return `${Math.round(h / 24)} days ago`;
}

// The current section's tabs, on its list and record pages, with the list (or the record's
// list) marked. The tabs keep ?congress= so switching lists stays in the same Congress.
export function SectionTabs() {
  const pathname = usePathname();
  const sp = useSearchParams();
  const section = sectionOf(pathname);
  const current = section && currentTab(section, pathname, sp);
  const row = useRef<HTMLElement>(null);
  // On a phone the row scrolls sideways: bring a clipped current tab to its middle. Only the
  // row scrolls (scrollIntoView could move the page too).
  useLayoutEffect(() => {
    const nav = row.current;
    const tab = nav?.querySelector('[aria-current="page"]');
    if (!nav || !tab) return;
    const box = nav.getBoundingClientRect();
    const t = tab.getBoundingClientRect();
    if (t.left < box.left || t.right > box.right) nav.scrollLeft += t.left + t.width / 2 - (box.left + box.width / 2);
  }, [pathname, current]);
  if (!section || !current || section.tabs.length < 2) return null;
  const congress = sp.get('congress');
  return (
    <div className="bg-band">
      {/* Keyed by section, so another section's row starts at its first tab. */}
      <nav key={section.key} ref={row} aria-label={section.name} className={`${pageBox} flex gap-6 overflow-x-auto [scrollbar-width:none] tablet:justify-center-safe`}>
        {section.tabs.map((t) => {
          const on = t === current;
          const [path, query] = t.href.split('?');
          const href = withParams(path, { ...Object.fromEntries(new URLSearchParams(query)), congress: t.byCongress ? congress : '' });
          return (
            <Link
              key={t.href}
              href={href}
              aria-current={on ? 'page' : undefined}
              className={`flex min-h-11 items-center border-b-3 py-3 text-small whitespace-nowrap text-on-masthead underline-offset-4 outline-none hover:underline focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-solid focus-visible:outline-on-masthead ${
                on ? 'border-gold-rule font-bold' : 'border-transparent forced-colors:border-[Canvas]'
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

// Above the masthead on every page in demo mode, and whenever congress.gov answers 429: a
// Notice across the page, with only the line under it.
export function DemoBanner() {
  const demoKey = useDemoKey();
  const until = useRateLimit();
  const now = useClock(15_000);
  const limited = until != null && now != null && until > now;
  if (!demoKey && !limited) return null;
  const retry = limited ? new Date(until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';
  return (
    <div className="border-b border-line-strong bg-surface">
      <div className={pageBox}>
        <Notice
          className="border-0! px-0!"
          urgent={limited}
          title={limited ? 'Rate limit reached.' : 'Demo key.'}
          action={
            demoKey && (
              <a href="https://api.congress.gov/sign-up/" target="_blank" rel="noopener" className="underline underline-offset-4 max-tablet:inline-flex max-tablet:min-h-11 max-tablet:min-w-6 max-tablet:items-center">
                Get a free key
              </a>
            )
          }
        >
          {limited
            ? `congress.gov is refusing requests until about ${retry}; pages show what is cached.`
            : 'Limited to about 10 requests an hour, so counts and charts are off.'}
        </Notice>
      </div>
    </div>
  );
}

// The footer's links: the inset ring in the masthead's text colour.
const footerLink =
  'max-tablet:inline-flex max-tablet:min-h-11 max-tablet:min-w-6 max-tablet:items-center text-on-masthead underline underline-offset-4 outline-none focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-solid focus-visible:outline-on-masthead';

export function Footer() {
  const last = useLastFetched();
  const now = useClock();
  return (
    <footer className="bg-masthead text-on-masthead">
      <div className={`${pageBox} flex flex-wrap justify-between gap-x-10 gap-y-3 py-8 text-small`}>
        <p className="m-0 max-w-[38em]">Records come from congress.gov, senate.gov and the Clerk of the House. This is not a government website.</p>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 max-tablet:gap-y-0 tablet:items-start">
          {last != null && now != null && <span>Fetched {ago(last, now)}</span>}
          <Link href="/browse" className={footerLink}>
            All collections
          </Link>
          <Link href="/privacy" className={footerLink}>
            Privacy
          </Link>
          <a href="https://api.congress.gov/" target="_blank" rel="noopener" className={footerLink}>
            API documentation
          </a>
        </div>
      </div>
    </footer>
  );
}
