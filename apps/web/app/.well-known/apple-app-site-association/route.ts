import { appSiteAssociation, wellKnown } from '@/lib/server/applinks';

// iOS universal links: which of this site's paths open in the native app
// (lib/server/applinks.ts; 404 without APPLE_TEAM_ID). Read at request time.
export const dynamic = 'force-dynamic';

export function GET() {
  return wellKnown(appSiteAssociation);
}
