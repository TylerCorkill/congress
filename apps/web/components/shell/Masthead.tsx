'use client';

import Form from 'next/form';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Button, Dialog, Modal, ModalOverlay } from 'react-aria-components';
import { SearchField, Select } from '@congress/ui';
import { useTrack, type FilterList } from '@congress/core/analytics';
import { congressesSince, congressFirstYear, currentCongress, ordinal } from '@congress/core/format';
import { SECTIONS, activeTab, sectionOf, type Section, type SectionTab } from '@congress/core/sections';
import { parseCongressParam } from '@congress/core/routeParams';
import { withParams } from '@congress/core/routes';
import { useDemoKey } from '@congress/core/store';

// The navy masthead (#4 "On every page"): seal and wordmark, the six sections, search and
// the Congress picker. Under 48rem it folds into the wordmark, a Demo pill, a search link
// and a menu button that opens PhoneMenu.

const congressLabel = (c: number) => `${ordinal(c)} (${congressFirstYear(c)}–${congressFirstYear(c) + 2})`;
const focus = 'outline-hidden focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-solid focus-visible:outline-gold-rule';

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

// The `filter` event's name for a tab's list: its collection, else Bills, Members or Votes.
function listOf(tab: SectionTab): FilterList {
  if (tab.collection) return tab.collection;
  const path = tab.href.split('?')[0];
  return path === '/members' ? 'members' : path === '/votes' ? 'votes' : 'bills';
}

// Picking a Congress: a list that takes ?congress= keeps its tab and drops its paging;
// anywhere else goes to the first list of the section (or Bills) for that Congress.
function useCongressPicker() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const congress = useCongressParam();
  const track = useTrack();
  const pick = (c: string) => {
    const section = sectionOf(pathname);
    const tab = section && activeTab(section, pathname, sp);
    // /search reads its query in the picked Congress, so it stays put too.
    if (tab?.byCongress || pathname === '/search') {
      track('filter', { list: tab ? listOf(tab) : 'search', name: 'congress' });
      const params = Object.fromEntries(sp);
      delete params.offset;
      delete params.page;
      router.push(withParams(pathname, { ...params, congress: Number(c) === currentCongress() ? '' : c }));
      return;
    }
    const first = section?.tabs.find((t) => t.byCongress) ?? SECTIONS[0].tabs[0];
    const [path, query] = first.href.split('?');
    track('filter', { list: listOf(first), name: 'congress' });
    router.push(withParams(path, { ...Object.fromEntries(new URLSearchParams(query)), congress: c }));
  };
  return { congress, pick };
}

function CongressSelect({ tone }: { tone: 'navy' | 'default' }) {
  const { congress, pick } = useCongressPicker();
  return (
    <Select
      label={tone === 'default' ? 'Congress' : undefined}
      aria-label={tone === 'navy' ? 'Congress' : undefined}
      tone={tone}
      className={tone === 'navy' ? 'w-44' : ''}
      options={congressesSince(93).map((c) => ({ id: String(c), label: congressLabel(c) }))}
      value={String(congress)}
      onChange={pick}
    />
  );
}

// Sends the picked Congress along, so "hr 1" or "roll 369" reads in that Congress.
function SearchBox({ className = '' }: { className?: string }) {
  const sp = useSearchParams();
  const pathname = usePathname();
  const congress = sp.get('congress');
  return (
    <Form action="/search" role="search" className={className}>
      <SearchField key={pathname} name="q" aria-label="Search records" tone="navy" placeholder="H.R. 3684, a member, or a congress.gov link" autoComplete="off" />
      {congress && <input type="hidden" name="congress" value={congress} />}
    </Form>
  );
}

export function Masthead() {
  const pathname = usePathname();
  const active = sectionOf(pathname);
  const demoKey = useDemoKey();
  return (
    <header className="border-b-3 border-gold-rule bg-navy text-on-navy">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-7 gap-y-3 py-2 pr-2 pl-4 md:px-8 md:py-3">
        <Link href="/" className={`flex items-center gap-2.5 text-on-navy hover:no-underline ${focus}`}>
          <Seal />
          <span className="font-serif text-heading font-semibold">Congress</span>
        </Link>
        {demoKey && (
          <span className="rounded-full bg-warning-soft px-2 py-0.5 text-caption font-bold tracking-caps text-warning uppercase md:hidden">Demo</span>
        )}
        <nav aria-label="Sections" className="flex flex-wrap gap-1 max-md:hidden">
          {SECTIONS.map((s) => (
            <Link
              key={s.key}
              href={s.tabs[0].href}
              aria-current={active?.key === s.key ? 'page' : undefined}
              className={`rounded-control px-3 py-2 text-body hover:no-underline ${focus} ${
                active?.key === s.key ? 'bg-on-navy/10 font-semibold text-on-navy' : 'text-on-navy-muted hover:text-on-navy'
              }`}
            >
              {s.name}
            </Link>
          ))}
        </nav>
        {/* /search has its own big search field. */}
        {pathname === '/search' ? <span className="ml-auto max-md:hidden" /> : <SearchBox className="ml-auto max-w-[380px] min-w-0 flex-[1_1_280px] max-md:hidden" />}
        <div className="flex items-center gap-2 text-small text-on-navy-muted max-md:hidden">
          Congress
          <CongressSelect tone="navy" />
        </div>
        <div className="ml-auto flex items-center md:hidden">
          <Link href="/search" aria-label="Search" className={`flex size-11 items-center justify-center rounded-control text-on-navy ${focus}`}>
            <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5 fill-none stroke-current stroke-2 [stroke-linecap:round]">
              <circle cx="8.5" cy="8.5" r="5.5" />
              <path d="M13 13l4.5 4.5" />
            </svg>
          </Link>
          <PhoneMenu active={active} />
        </div>
      </div>
    </header>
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
        aria-label="Open menu"
        onPress={() => {
          setOpenSection(active?.key ?? null);
          setOpen(true);
        }}
        className={`flex size-11 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-on-navy ${focus}`}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5 fill-none stroke-current stroke-2 [stroke-linecap:round]">
          <path d="M3 5h14M3 10h14M3 15h14" />
        </svg>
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
                          className={`mr-2 flex size-11 cursor-pointer items-center justify-center rounded-control border-0 bg-transparent text-muted ${focus}`}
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
              <CongressSelect tone="default" />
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
