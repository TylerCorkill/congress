'use client';

import { Link, ToggleButton } from 'react-aria-components';
import { BarBody } from './BarListBody';
import { cx, focusRing } from './styles';

// BarList's rows that can be used: React Aria, so client components.

const row = `flex min-h-11 w-full cursor-pointer flex-col justify-center text-left text-body text-ink no-underline underline-offset-4 ${focusRing}`;
const hoverLabel = 'group-data-hovered:underline group-data-pressed:underline';

type Row = { label: string; value: number; pct: number; note?: string };

export function BarLink({ href, ...body }: Row & { href: string }) {
  return (
    <Link href={href} className={cx('group', row)}>
      <BarBody {...body} labelClass={hoverLabel} />
    </Link>
  );
}

export function BarChoice({ chosen, onChange, ...body }: Row & { chosen: boolean; onChange: (chosen: boolean) => void }) {
  return (
    // the 3px edge is kept on every row, so all bars start at one line
    <ToggleButton
      isSelected={chosen}
      onChange={onChange}
      className={cx('group', row, 'rounded-none border-0 border-l-3 border-solid border-transparent bg-transparent py-0 pr-0 pl-1.5 font-sans data-selected:border-accent data-selected:font-bold')}
    >
      <BarBody {...body} labelClass={hoverLabel} />
    </ToggleButton>
  );
}
