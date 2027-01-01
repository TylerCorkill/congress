'use client';

import Link from 'next/link';
import { FactList, Frame } from '@congress/ui';
import type { BillFact, BillTab } from '@congress/core/views/bill';
import type { LinkedGroup } from '@congress/core/ui';
import { AT_A_GLANCE, RELATED_RECORDS } from '@congress/core/views/billWords';
import { useOpenTab } from './openTab';

// The frames beside the bill's story: "At a glance" (useBillPage().facts) and "Related
// records" (useBillPage().records). Each is left out when it has nothing.

// A link of its own, not one in a sentence: 44px tall on a phone.
const link = 'underline underline-offset-4 max-tablet:inline-flex max-tablet:min-h-11 max-tablet:min-w-6 max-tablet:items-center';

export function BillFrames({ facts, records, tab, setTab }: { facts: BillFact[]; records: LinkedGroup[]; tab: BillTab; setTab: (t: BillTab) => void }) {
  // A count opens its tab.
  const open = useOpenTab(tab, setTab);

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
