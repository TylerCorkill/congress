// Avatar props on every platform (Avatar.tsx: <img>, Avatar.native.tsx: expo-image), and
// the initials both fall back to.
export type AvatarProps = { url?: string; name?: string; size?: 'md' | 'lg' };

/** md: 52px (lists), lg: 96px (a member's page). */
export const AVATAR_PX = { md: 52, lg: 96 } as const;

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
