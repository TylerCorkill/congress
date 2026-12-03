'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

// The old app used hash routes (#/bill/119/hr/1, #/bills?congress=118). Those never
// reach the server, so map any old link to its real path here.
export function LegacyHashRedirect() {
  const router = useRouter();
  useEffect(() => {
    const m = location.hash.match(/^#\/([^?]*)(\?.*)?$/);
    if (!m) return;
    const path = m[1].replace(/\/+$/, '');
    const target = path === '' || path === 'bills' || path === 'watchlist' ? '/' : `/${path}`;
    router.replace(target + (m[2] || ''));
  }, [router]);
  return null;
}
