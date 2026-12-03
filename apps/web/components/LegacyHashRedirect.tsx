'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { legacyHashTarget } from '@congress/core/legacy';

// The old app used hash routes (#/bill/119/hr/1, #/bills?congress=118). Those never
// reach the server, so map any old link to its real path here. The mapping is shared
// with the native app's deep links (@congress/core/legacy).
export function LegacyHashRedirect() {
  const router = useRouter();
  useEffect(() => {
    const target = legacyHashTarget(location.hash);
    if (target) router.replace(target);
  }, [router]);
  return null;
}
