'use client';

import { useState } from 'react';
import { initials, type AvatarProps } from './Avatar.types';
import { cx } from './cx';

export { initials };
export type { AvatarProps };

// Member photo, falling back to initials when there's no photo or it fails to load.
// Decorative (alt=""): the member's name is always next to it.
export function Avatar({ url, name, size = 'md' }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const cls = cx('shrink-0 rounded-full bg-line object-cover', size === 'lg' ? 'size-24' : 'size-13');
  if (url && !failed) return <img className={cls} src={url} alt="" loading="lazy" onError={() => setFailed(true)} />;
  return (
    <div aria-hidden="true" className={cx(cls, 'grid place-items-center font-bold text-muted')}>
      {initials(name)}
    </div>
  );
}
