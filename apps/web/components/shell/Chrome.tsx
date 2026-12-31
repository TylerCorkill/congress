'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { activeTab, sectionOf } from '@congress/core/sections';
import { withParams } from '@congress/core/routes';
import { useDemoKey, useLastFetched, useRateLimit } from '@congress/core/store';

// The parts of the page frame under and after the masthead: the section's tab row, the
// demo-key / rate-limit banner and the footer.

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

// The current section's tabs, on its list pages only (detail pages have breadcrumbs). The
// tabs keep ?congress= so switching lists stays in the same Congress.
export function SectionTabs() {
  const pathname = usePathname();
  const sp = useSearchParams();
  const section = sectionOf(pathname);
  const current = section && activeTab(section, pathname, sp);
  if (!section || !current || section.tabs.length < 2) return null;
  const congress = sp.get('congress');
  return (
    <div className="border-b border-line bg-surface">
      <nav aria-label={section.name} className="mx-auto flex max-w-[1280px] gap-1 overflow-x-auto px-2 md:px-8">
        {section.tabs.map((t) => {
          const on = t === current;
          const [path, query] = t.href.split('?');
          const href = withParams(path, { ...Object.fromEntries(new URLSearchParams(query)), congress: t.byCongress ? congress : '' });
          return (
            <Link
              key={t.href}
              href={href}
              aria-current={on ? 'page' : undefined}
              className={`border-b-2 px-3 py-3 text-control whitespace-nowrap hover:no-underline ${
                on ? 'border-accent font-semibold text-ink' : 'border-transparent text-muted hover:text-ink'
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

// Under the masthead on every page in demo mode, and whenever congress.gov answers 429.
export function DemoBanner() {
  const demoKey = useDemoKey();
  const until = useRateLimit();
  const now = useClock(15_000);
  const limited = until != null && now != null && until > now;
  if (!demoKey && !limited) return null;
  const tone = limited ? 'border-danger/30 bg-danger-soft text-danger' : 'border-warning/30 bg-warning-soft text-warning';
  const retry = limited ? new Date(until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '';
  return (
    <div role={limited ? 'alert' : 'status'} className={`border-b ${tone}`}>
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-2.5 text-control md:px-8">
        {limited ? (
          <span>
            <strong>Rate limit reached.</strong> congress.gov is refusing requests until about {retry}; pages show what is cached.
          </span>
        ) : (
          <span>
            <strong>Demo key.</strong> Limited to about 10 requests an hour, so counts and charts are off.
          </span>
        )}
        {demoKey && (
          <a href="https://api.congress.gov/sign-up/" target="_blank" rel="noopener" className="font-semibold text-current underline">
            Get a free key
          </a>
        )}
      </div>
    </div>
  );
}

export function Footer() {
  const last = useLastFetched();
  const now = useClock();
  return (
    <footer className="mt-6 border-t border-line">
      <div className="mx-auto flex max-w-[1280px] flex-wrap gap-x-6 gap-y-2 px-4 py-5 text-small text-muted md:px-8">
        <span>Data from the congress.gov API and senate.gov roll-call XML.</span>
        {last != null && now != null && <span>Fetched {ago(last, now)}</span>}
        <span className="flex flex-wrap gap-x-6 gap-y-2 md:ml-auto">
          <Link href="/browse">All collections</Link>
          <Link href="/privacy">Privacy</Link>
          <a href="https://api.congress.gov/" target="_blank" rel="noopener">
            API documentation
          </a>
        </span>
      </div>
    </footer>
  );
}
