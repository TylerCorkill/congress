'use client';

import Link from 'next/link';
import { useEffect, useRef, type MouseEvent } from 'react';
import { FactList, Frame } from '@congress/ui';
import type { BillFact, BillTab } from '@congress/core/views/bill';
import type { LinkedGroup } from '@congress/core/ui';
import { AT_A_GLANCE, RELATED_RECORDS } from '@congress/core/views/billWords';

// The frames beside the bill's story: "At a glance" (useBillPage().facts) and "Related
// records" (useBillPage().records). Each is left out when it has nothing.

const link = 'underline underline-offset-4';

export function BillFrames({ facts, records, tab, setTab }: { facts: BillFact[]; records: LinkedGroup[]; tab: BillTab; setTab: (t: BillTab) => void }) {
  // A count opens its tab: once that tab is the selected one, focus goes to it.
  const wanted = useRef<BillTab>(undefined);
  const focusTab = () => {
    wanted.current = undefined;
    const el = document.querySelector<HTMLElement>('#bill-tabs [role="tab"][aria-selected="true"]')!;
    el.scrollIntoView({ block: 'start' });
    el.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (wanted.current === tab) focusTab();
  }, [tab]);
  const open = (e: MouseEvent, t: BillTab) => {
    // A modified click opens the address in a new tab or window, as any link does.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (t === tab) return focusTab();
    wanted.current = t;
    setTab(t);
  };

  return (
    <>
      {facts.length > 0 && (
        <Frame title={AT_A_GLANCE}>
          <FactList
            facts={facts.map((f) => ({
              label: f.label,
              value: f.tab ? (
                <a href={f.href} className={link} aria-label={f.name} onClick={(e) => open(e, f.tab!)}>
                  {f.value}
                </a>
              ) : (
                <>
                  {f.href ? (
                    <Link href={f.href} className={link} aria-label={f.name} data-testid={f.label === 'Sponsor' ? 'sponsor-link' : undefined}>
                      {f.value}
                    </Link>
                  ) : (
                    f.value
                  )}
                  {/* The space stays outside, so a long name breaks before the note, not inside itself. */}
                  {f.note && ' '}
                  {f.note && <span className="whitespace-nowrap">{f.note}</span>}
                </>
              ),
            }))}
          />
        </Frame>
      )}
      {records.length > 0 && (
        <Frame title={RELATED_RECORDS}>
          {records.map((g) => (
            <div key={g.section} className="border-t border-line py-3">
              <h3 className="m-0 pb-1 font-sans text-small font-normal text-muted">{g.section}</h3>
              <ul className="m-0 flex list-none flex-col gap-2 p-0 text-body wrap-anywhere">
                {g.items.map((it, i) => (
                  <li key={i}>
                    {!it.href ? (
                      it.label
                    ) : it.external ? (
                      <a href={it.href} target="_blank" rel="noopener" className={link}>
                        {it.label}
                      </a>
                    ) : (
                      <Link href={it.href} className={link}>
                        {it.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Frame>
      )}
    </>
  );
}
