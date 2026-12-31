'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Button, Dialog, Modal, ModalOverlay } from 'react-aria-components';
import { Select } from '@congress/ui';
import { congressesSince, currentCongress } from '@congress/core/format';
import { SECTIONS, activeTab, sectionOf, type Section } from '@congress/core/sections';
import { parseCongressParam } from '@congress/core/routeParams';
import { withParams } from '@congress/core/routes';
import { congressLabel } from '../page';
import { pageBox } from './frame';

// The masthead: the wordmark over a gold double rule, and under it the six sections and
// Search as words. Under 700px (tablet:) the row is Menu, wordmark, Search, and Menu opens
// PhoneMenu. Search is one link that the grid moves, so nothing is ever marked current twice.

// Keyboard focus ring: inset, in on-masthead (accent doesn't show on the masthead).
const focus = 'outline-hidden focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-solid focus-visible:outline-on-masthead';
const menuFocus = 'outline-hidden focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-solid focus-visible:outline-accent'; // on the phone menu's surface

const grid = `${pageBox} grid grid-cols-[1fr_auto_1fr] items-center pt-3 tablet:grid-cols-[1fr_auto_auto_1fr] tablet:pt-6`;
const wordmark = 'col-start-2 row-start-1 flex min-h-11 items-center justify-self-center font-serif text-wordmark text-on-masthead tablet:col-span-full tablet:col-start-1';
const rule = 'col-span-full row-start-2 mt-2 border-t-3 border-double border-gold-rule tablet:mt-4';
// A menu item. The hidden bold copy of its word (::before) keeps the width the same when
// it becomes current, so its neighbors don't move. The side padding, taken back by the margin,
// keeps the inset ring off the letters.
const item =
  '-mx-1 inline-flex flex-col items-center px-1 py-3 text-small text-on-masthead underline-offset-4 before:invisible before:h-0 before:overflow-hidden before:font-bold before:content-[attr(data-label)] aria-[current]:font-bold aria-[current]:shadow-[inset_0_-3px_0_var(--on-masthead)]';
const searchPlace = 'col-start-3 row-start-1 justify-self-end tablet:row-start-3 tablet:ml-5 tablet:justify-self-start';

export function Seal({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true" className={`${className} shrink-0 fill-none stroke-gold-rule stroke-[1.5] [stroke-linejoin:round]`}>
      <circle cx="14" cy="14" r="12.5" />
      <path d="M7 20h14M8.5 18V12M12 18V12M16 18V12M19.5 18V12M6.5 11h15L14 6.5z" />
    </svg>
  );
}

// The Congress the page shows (?congress=), else the current one.
export function useCongressParam() {
  return parseCongressParam(useSearchParams().get('congress'));
}

// Picking a Congress: a list that takes ?congress= keeps its tab and drops its paging;
// anywhere else goes to the first list of the section (or Bills) for that Congress.
function useCongressPicker() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const congress = useCongressParam();
  const pick = (c: string) => {
    const section = sectionOf(pathname);
    const tab = section && activeTab(section, pathname, sp);
    // /search reads its query in the picked Congress, so it stays put too.
    if (tab?.byCongress || pathname === '/search') {
      const params = Object.fromEntries(sp);
      delete params.offset;
      delete params.page;
      router.push(withParams(pathname, { ...params, congress: Number(c) === currentCongress() ? '' : c }));
      return;
    }
    const first = section?.tabs.find((t) => t.byCongress) ?? SECTIONS[0].tabs[0];
    const [path, query] = first.href.split('?');
    router.push(withParams(path, { ...Object.fromEntries(new URLSearchParams(query)), congress: c }));
  };
  return { congress, pick };
}

function CongressSelect() {
  const { congress, pick } = useCongressPicker();
  return (
    <Select
      label="Congress"
      options={congressesSince(93).map((c) => ({ id: String(c), label: congressLabel(c) }))}
      value={String(congress)}
      onChange={pick}
    />
  );
}

export function Masthead() {
  const pathname = usePathname();
  const active = sectionOf(pathname);
  // Search reads its query in the Congress the page shows.
  const congress = useSearchParams().get('congress');
  return (
    <header className="bg-masthead text-on-masthead">
      <div className={grid}>
        <div className="col-start-1 row-start-1 justify-self-start tablet:hidden">
          <PhoneMenu active={active} />
        </div>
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

// The phone menu: every section with its tabs (the current one open), the Congress picker
// and All collections. A modal dialog: focus is trapped inside, Escape closes it.
function PhoneMenu({ active }: { active?: Section }) {
  const [isOpen, setOpen] = useState(false);
  const [open, setOpenSection] = useState<string | null>(active?.key ?? null);
  const close = () => setOpen(false);
  return (
    <>
      <Button
        onPress={() => {
          setOpenSection(active?.key ?? null);
          setOpen(true);
        }}
        className={`-mx-1 cursor-pointer border-0 bg-transparent px-1 py-3 text-small text-on-masthead ${focus}`}
      >
        Menu
      </Button>
      <ModalOverlay isOpen={isOpen} onOpenChange={setOpen} isDismissable className="fixed inset-0 z-40 bg-navy/40">
        <Modal className="fixed inset-0 flex flex-col bg-surface text-ink outline-hidden">
          <Dialog aria-label="Menu" className="flex h-full flex-col outline-hidden">
            <div className="flex items-center gap-1 border-b-3 border-gold-rule bg-navy py-2 pr-2 pl-4 text-on-navy">
              <Seal />
              <span className="ml-2 font-serif text-heading font-semibold">Congress</span>
              <Link href="/search" onClick={close} aria-label="Search" className={`ml-auto flex size-11 items-center justify-center text-on-navy ${focus}`}>
                <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5 fill-none stroke-current stroke-2 [stroke-linecap:round]">
                  <circle cx="8.5" cy="8.5" r="5.5" />
                  <path d="M13 13l4.5 4.5" />
                </svg>
              </Link>
              <Button
                slot="close"
                aria-label="Close menu"
                onPress={close}
                className={`flex size-11 cursor-pointer items-center justify-center rounded-control border-0 bg-on-navy/10 text-on-navy ${focus}`}
              >
                <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5 fill-none stroke-current stroke-2 [stroke-linecap:round]">
                  <path d="M5 5l10 10M15 5L5 15" />
                </svg>
              </Button>
            </div>
            <nav aria-label="Sections" className="flex-1 overflow-y-auto">
              {SECTIONS.map((s) => {
                const expanded = open === s.key;
                return (
                  <div key={s.key} className="border-b border-line">
                    <div className={`flex min-h-13 items-center ${active?.key === s.key ? 'bg-surface-2' : ''}`}>
                      <Link
                        href={s.tabs[0].href}
                        onClick={close}
                        aria-current={active?.key === s.key ? 'page' : undefined}
                        className="flex flex-1 items-center gap-3 self-stretch px-5 text-heading font-semibold text-ink hover:no-underline"
                      >
                        <span className="num text-label text-gold">{s.n}</span>
                        {s.name}
                      </Link>
                      {s.tabs.length > 1 && (
                        <Button
                          aria-label={`${s.name} lists`}
                          aria-expanded={expanded}
                          onPress={() => setOpenSection(expanded ? null : s.key)}
                          className={`mr-2 flex size-11 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-muted ${menuFocus}`}
                        >
                          <svg viewBox="0 0 16 16" aria-hidden="true" className={`size-4 fill-none stroke-current stroke-2 transition-transform ${expanded ? 'rotate-180' : ''}`}>
                            <path d="M4 6l4 4 4-4" />
                          </svg>
                        </Button>
                      )}
                    </div>
                    {expanded && s.tabs.length > 1 && (
                      <div className="flex flex-col bg-bg pb-2 pl-12">
                        {s.tabs.map((t) => (
                          <Link key={t.href} href={t.href} onClick={close} className="flex min-h-11 items-center text-body text-ink hover:no-underline">
                            {t.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
            <div className="flex flex-col gap-3 border-t border-line bg-bg px-5 pt-4 pb-6">
              <CongressSelect />
              <Link href="/browse" onClick={close} className="text-control">
                All collections
              </Link>
            </div>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  );
}
