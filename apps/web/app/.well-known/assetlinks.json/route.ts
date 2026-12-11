import { assetLinks, wellKnown } from '@/lib/server/applinks';

// Android App Links: the app allowed to open this site's links
// (lib/server/applinks.ts; 404 without ANDROID_CERT_SHA256). Read at request time.
export const dynamic = 'force-dynamic';

export function GET() {
  return wellKnown(assetLinks);
}
