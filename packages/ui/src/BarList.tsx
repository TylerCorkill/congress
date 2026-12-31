import { barPct, type BarItem, type BarListProps } from './BarList.types';
import { BarBody } from './BarListBody';
import { BarChoice, BarLink } from './BarListRows';
import { cx } from './cx';

export type { BarItem, BarListProps };

// Counts as horizontal bars from one zero line, each under its label and number. A row is
// plain, a link (href) or, with onSelect, an on/off choice. No hooks here: the rows that
// can be used are client components (BarListRows.tsx).
export function BarList({ label, items, selected, onSelect, className }: BarListProps) {
  if (!items.length) return null;
  return (
    <ul aria-label={label} className={cx('m-0 flex min-w-0 list-none flex-col gap-4 p-0', className)}>
      {items.map((item) => {
        const body = { label: item.label, value: item.value, note: item.note, pct: barPct(item.value, items) };
        return (
          <li key={item.id} className="min-w-0">
            {onSelect && !item.disabled ? (
              <BarChoice {...body} chosen={selected === item.id} onChange={(on) => onSelect(on ? item.id : null)} />
            ) : item.href ? (
              <BarLink {...body} href={item.href} />
            ) : onSelect ? (
              // lined up with the choices, which keep a 3px edge
              <div className="border-l-3 border-solid border-transparent pl-3">
                <BarBody {...body} />
              </div>
            ) : (
              <BarBody {...body} />
            )}
          </li>
        );
      })}
    </ul>
  );
}
