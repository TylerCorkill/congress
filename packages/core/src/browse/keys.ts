// Collection keys, importable from server components (collections.tsx is client-only).
export const COLLECTION_KEYS = [
  'amendments', 'summaries', 'house-votes', 'nominations', 'treaties', 'committees', 'reports', 'prints', 'meetings',
  'hearings', 'house-communications', 'senate-communications', 'requirements', 'daily-record', 'bound-record', 'crs', 'congresses',
] as const;

export type CollectionKey = (typeof COLLECTION_KEYS)[number];

export function isCollectionKey(key: string): key is CollectionKey {
  return COLLECTION_KEYS.some((k) => k === key);
}
