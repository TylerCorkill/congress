'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from 'react-aria-components';
import { SECTIONS, sectionOf } from '@congress/core/sections';
import { withParams } from '@congress/core/routes';
import { pageBox } from './frame';

// The masthead: the wordmark over a gold double rule, and under it the six sections and
// Search as words. Under 700px (tablet:) the row is Menu, wordmark, Search, and Menu opens a
// plain list of links under the rule, pushing the page down. Search is one link that the grid moves, so nothing is ever marked current twice.

// Keyboard focus ring: inset, in on-masthead (accent doesn't show on the masthead).
const focus = 'outline-hidden focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-solid focus-visible:outline-on-masthead';

const grid = `${pageBox} grid grid-cols-[1fr_auto_1fr] items-center pt-3 tablet:grid-cols-[1fr_auto_auto_1fr] tablet:pt-6`;
const wordmark = 'col-start-2 row-start-1 flex min-h-11 items-center justify-self-center font-serif text-wordmark text-on-masthead tablet:col-span-full tablet:col-start-1';
const rule = 'col-span-full row-start-2 mt-2 border-t-3 border-double border-gold-rule tablet:mt-4';
// A menu item. The hidden bold copy of its word (::before) keeps the width the same when
// it becomes current, so its neighbors don't move. The side padding, taken back by the margin,
// keeps the inset ring off the letters.
const item =
  '-mx-1 inline-flex flex-col items-center px-1 py-3 text-small text-on-masthead underline-offset-4 before:invisible before:h-0 before:overflow-hidden before:font-bold before:content-[attr(data-label)] aria-[current]:font-bold aria-[current]:shadow-[inset_0_-3px_0_var(--on-masthead)]';
const searchPlace = 'col-start-3 row-start-1 justify-self-end tablet:row-start-3 tablet:ml-5 tablet:justify-self-start';

// The tablet: breakpoint, from which the menu's button is gone.
const WIDE = '(min-width: 43.75rem)';

// Whether the phone menu is open. It closes on Escape from anywhere (focus goes back to the
// button), on any change of page or address, and when the window grows past the phone layout.
function usePhoneMenu(address: string) {
  const [state, setState] = useState({ address, open: false });
  const button = useRef<HTMLButtonElement>(null);
  // Closed during render, not in an effect, so a new page never shows the old menu.
  if (state.address !== address) setState({ address, open: false });
  const { open } = state;
  const setOpen = (next: boolean) => setState({ address, open: next });
  useEffect(() => {
    if (!open) return;
    const close = () => setState((s) => ({ ...s, open: false }));
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      close();
      button.current?.focus();
    };
    const wide = window.matchMedia(WIDE);
    const onWide = () => {
      if (wide.matches) close();
    };
    document.addEventListener('keydown', onKey);
    wide.addEventListener('change', onWide);
    return () => {
      document.removeEventListener('keydown', onKey);
      wide.removeEventListener('change', onWide);
    };
  }, [open]);
  return { open, setOpen, button };
}

export function Masthead() {
  const pathname = usePathname();
  const active = sectionOf(pathname);
  const params = useSearchParams();
  // Search reads its query in the Congress the page shows.
  const congress = params.get('congress');
  const menuId = useId();
  const { open, setOpen, button } = usePhoneMenu(`${pathname}?${params}`);
  const links = [
    ...SECTIONS.map((s) => ({ name: s.name, href: s.tabs[0].href, current: active?.key === s.key })),
    { name: 'All collections', href: '/browse', current: pathname === '/browse' },
  ];
  return (
    // Any link closes the menu, one to the page already shown included.
    <header
      className="bg-masthead text-on-masthead"
      onClick={(e) => {
        if ((e.target as Element).closest('a')) setOpen(false);
      }}
    >
      <div className={grid}>
        <Button
          ref={button}
          aria-expanded={open}
          aria-controls={menuId}
          onPress={() => setOpen(!open)}
          className={`col-start-1 row-start-1 -mx-1 cursor-pointer justify-self-start border-0 bg-transparent px-1 py-3 text-small text-on-masthead tablet:hidden ${focus}`}
        >
          {open ? 'Close' : 'Menu'}
        </Button>
        <Link href="/" className={`${wordmark} ${focus}`}>
          Congress
        </Link>
        <div className={rule} />
        <nav aria-label="Sections" className="col-start-2 row-start-3 flex gap-6 max-tablet:hidden">
          {SECTIONS.map((s) => (
            <Link key={s.key} href={s.tabs[0].href} data-label={s.name} aria-current={active?.key === s.key ? 'page' : undefined} className={`${item} ${focus}`}>
              {s.name}
            </Link>
          ))}
        </nav>
        <Link
          href={withParams('/search', { congress })}
          data-label="Search"
          aria-current={pathname === '/search' ? 'page' : undefined}
          className={`${item} ${searchPlace} ${focus}`}
        >
          Search
        </Link>
        <nav id={menuId} aria-label="Menu" hidden={!open} className="col-span-full row-start-3 pb-3 tablet:hidden">
          {open &&
            links.map((l) => (
              <div key={l.href} className="border-t border-band">
                <Link
                  href={l.href}
                  aria-current={l.current ? 'page' : undefined}
                  className={`-mx-1 block px-1 py-3 text-body text-on-masthead underline-offset-4 aria-[current]:font-bold ${focus}`}
                >
                  {l.name}
                </Link>
              </div>
            ))}
        </nav>
      </div>
    </header>
  );
}

// Holds the masthead's place while it waits for the URL: the same boxes, so the same height.
export function MastheadFallback() {
  return (
    <div aria-hidden="true" className="bg-masthead">
      <div className={grid}>
        <span className={`${wordmark} invisible`}>Congress</span>
        <div className={rule} />
        <span className={`${item} ${searchPlace} invisible`}>Search</span>
      </div>
    </div>
  );
}
