'use client';

import { useId } from 'react';
import { Button, Link } from 'react-aria-components';
import { countText } from './CountList.types';
import type { StatTile, StatTilesProps } from './StatTiles.types';
import { cx } from './cx';

export type { StatTile, StatTilesProps };

// The large counts a page opens with: the number in serif over its label, a line over each,
// no card. Four across from 700px (a tile stays a quarter wide when there are fewer); two on
// a phone, or one when its text is large (the columns are measured in rem). A tile with href
// or onPress has an underlined label, and the whole tile is its target: the label's link or
// button stretches over it, and reads the count as its description.

// the label's target covers the tile; the ring goes round the tile
const target = 'text-accent underline underline-offset-4 outline-hidden after:absolute after:inset-0 after:cursor-pointer data-hovered:decoration-2 data-pressed:decoration-2';
const box =
  'relative flex min-h-11 min-w-0 flex-col-reverse justify-end border-t border-line-strong pt-3 has-data-focus-visible:outline-3 has-data-focus-visible:outline-offset-3 has-data-focus-visible:outline-solid has-data-focus-visible:outline-(color:--focus-ring,var(--accent))';

function Tile({ item: { label, value, href, onPress }, routerOptions }: { item: StatTile } & Pick<StatTilesProps, 'routerOptions'>) {
  const id = useId();
  return (
    <div className={box}>
      <dt className="min-w-0 text-body text-muted wrap-anywhere">
        {href ? (
          <Link href={href} routerOptions={routerOptions} onPress={onPress} aria-describedby={id} className={target}>
            {label}
          </Link>
        ) : onPress ? (
          <Button onPress={onPress} aria-describedby={id} className={cx(target, 'border-0 bg-transparent p-0 text-left font-sans text-body')}>
            {label}
          </Button>
        ) : (
          label
        )}
      </dt>
      <dd id={id} className="num m-0 min-w-0 font-serif text-figure text-ink wrap-anywhere">
        {countText(value)}
      </dd>
    </div>
  );
}

export function StatTiles({ items, routerOptions, className }: StatTilesProps) {
  if (!items.length) return null;
  return (
    <dl className={cx('m-0 grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,max(8rem,calc(50%-0.875rem))),1fr))] gap-x-7 gap-y-6 tablet:grid-cols-4', className)}>
      {items.map((item) => (
        <Tile key={item.label} item={item} routerOptions={routerOptions} />
      ))}
    </dl>
  );
}
