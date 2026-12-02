'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Badge } from '@congress/ui';
import { useAppSelector } from '@/store/hooks';

const BROWSE_ROOTS = new Set([
  'browse', 'amendment', 'nomination', 'treaty', 'committee', 'committee-report', 'committee-print', 'committee-meeting',
  'hearing', 'house-communication', 'senate-communication', 'house-requirement', 'crsreport',
  'daily-congressional-record', 'bound-congressional-record', 'house-vote',
]);

function section(pathname: string) {
  const head = pathname.split('/')[1] || '';
  if (head === '' || head === 'bill') return 'bills';
  if (head === 'members' || head === 'member') return 'members';
  if (head === 'watchlist') return 'watchlist';
  if (BROWSE_ROOTS.has(head)) return 'browse';
  return '';
}

export function Nav() {
  const active = section(usePathname());
  const unread = useAppSelector((s) => s.watchlist.bills.filter((b) => b.unread).length);
  const link = (href: string, key: string, text: React.ReactNode) => (
    <Link
      href={href}
      className={`flex items-center gap-1.5 rounded-control px-2 py-1.5 font-medium hover:bg-surface-2 hover:no-underline sm:px-3 ${
        active === key ? 'bg-surface-2 text-ink' : 'text-muted'
      }`}
      aria-current={active === key ? 'page' : undefined}
    >
      {text}
    </Link>
  );
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-surface">
      <div className="mx-auto flex h-14 max-w-[1100px] items-center gap-2.5 px-4 sm:gap-6">
        <Link href="/" className="flex items-center gap-2 font-bold whitespace-nowrap text-ink hover:no-underline">
          <svg viewBox="0 0 32 32" aria-hidden="true" className="h-6 w-6 fill-none stroke-accent stroke-[2.2] [stroke-linejoin:round]">
            <path d="M6 25h20M8 22h16M9 13v9M13 13v9M19 13v9M23 13v9M7 13h18L16 6z" />
          </svg>
          <span className="max-[460px]:sr-only">Congress Tracker</span>
        </Link>
        <nav className="ml-auto flex gap-1">
          {link('/', 'bills', 'Bills')}
          {link('/members', 'members', 'Members')}
          {link('/browse', 'browse', 'Browse')}
          {link(
            '/watchlist',
            'watchlist',
            <>
              Watchlist
              {unread > 0 && <Badge>{unread}</Badge>}
            </>,
          )}
        </nav>
      </div>
    </header>
  );
}
