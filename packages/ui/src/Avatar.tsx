'use client';

import { useState } from 'react';
import { cx } from './cx';

// Member photo, falling back to initials when there's no photo or it fails to load.
// Decorative (alt=""): the member's name is always next to it.
export function Avatar({ url, name, size = 'md' }: { url?: string; name?: string; size?: 'md' | 'lg' }) {
  const [failed, setFailed] = useState(false);
  const cls = cx('shrink-0 rounded-full bg-line object-cover', size === 'lg' ? 'size-24' : 'size-13');
  if (url && !failed) return <img className={cls} src={url} alt="" loading="lazy" onError={() => setFailed(true)} />;
  return (
    <div aria-hidden="true" className={cx(cls, 'grid place-items-center font-bold text-muted')}>
      {initials(name)}
    </div>
  );
}

export function initials(name?: string) {
  return String(name || '')
    .replace(/^(Rep|Sen|Del|Resident Commissioner)\.?\s+/i, '')
    .split(/[\s,]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();
}
