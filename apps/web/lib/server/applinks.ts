// The files that tie the website to the native app (apps/mobile), so a link to
// https://<site>/bill/119/hr/1 opens the bill in the app when it's installed:
// /.well-known/apple-app-site-association (iOS universal links) and
// /.well-known/assetlinks.json (Android App Links). Both come from the environment
// (apps/web/.env):
//
//   APPLE_TEAM_ID        the Apple Developer team ID (10 characters)
//   ANDROID_CERT_SHA256  the SHA-256 fingerprints of the app signing certificates, comma- or
//                        space-separated (Play Console > App integrity; add the upload/EAS
//                        key's too to test locally signed builds)
//   APP_BUNDLE_ID        the iOS bundle ID and Android package (default below)
//
// Without its variables a file is a 404, so the OS treats the site as unclaimed.
import { HttpError } from './errors';
import { errorResponse, json } from './http';

/** apps/mobile/app.config.ts BUNDLE_ID. */
export const DEFAULT_APP_ID = 'io.github.tylercorkill.congress';

const appId = () => (process.env.APP_BUNDLE_ID ?? '').trim() || DEFAULT_APP_ID;

/** The apple-app-site-association document: every page opens in the app except the API, Next's assets, these files and /privacy (the app has no such screen). */
export function appSiteAssociation() {
  const team = (process.env.APPLE_TEAM_ID ?? '').trim();
  if (!/^[A-Z0-9]{10}$/.test(team)) throw new HttpError(404, 'Not found');
  return {
    applinks: {
      details: [
        {
          appIDs: [`${team}.${appId()}`],
          components: [{ '/': '/api/*', exclude: true }, { '/': '/_next/*', exclude: true }, { '/': '/.well-known/*', exclude: true }, { '/': '/privacy', exclude: true }, { '/': '*' }],
        },
      ],
    },
  };
}

/** ANDROID_CERT_SHA256 parsed: each fingerprint as 32 colon-separated uppercase hex bytes (keytool's form), with or without colons given. */
export const certFingerprints = (env: string) =>
  env
    .split(/[,\s]+/)
    .map((f) => f.replaceAll(':', '').toUpperCase())
    .filter((h) => /^[0-9A-F]{64}$/.test(h))
    .map((h) => h.match(/../g)!.join(':'));

/** The assetlinks.json document for the Android app. */
export function assetLinks() {
  const certs = certFingerprints(process.env.ANDROID_CERT_SHA256 ?? '');
  if (!certs.length) throw new HttpError(404, 'Not found');
  return [
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: appId(), sha256_cert_fingerprints: certs },
    },
  ];
}

/** A /.well-known document as application/json, cacheable for an hour (Apple's CDN and Google's verifier fetch it; never a redirect). */
export function wellKnown(doc: () => unknown): Response {
  try {
    return json(200, doc(), { 'Cache-Control': 'public, max-age=3600' });
  } catch (e) {
    return errorResponse(e);
  }
}
