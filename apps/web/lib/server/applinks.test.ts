import { describe, expect, test } from '@jest/globals';
import { appSiteAssociation, assetLinks, certFingerprints, wellKnown } from './applinks';
import { read, serverTest } from './testkit';

serverTest();

const HEX = 'ab'.repeat(32);
const COLONS = Array(32).fill('AB').join(':');

describe('appSiteAssociation', () => {
  test('404 without a valid team ID', async () => {
    for (const v of [undefined, '', 'short', 'abcdefghij', 'ABCDEFGHIJK']) {
      if (v === undefined) delete process.env.APPLE_TEAM_ID;
      else process.env.APPLE_TEAM_ID = v;
      const r = await read(wellKnown(appSiteAssociation));
      expect([r.status, r.body]).toEqual([404, { error: 'Not found' }]);
    }
  });

  test('every page but the API, assets, these files and the privacy page', async () => {
    process.env.APPLE_TEAM_ID = ' ABCDE12345 ';
    const r = await read(wellKnown(appSiteAssociation));
    expect(r.status).toBe(200);
    expect(r.header('Cache-Control')).toBe('public, max-age=3600');
    expect(r.header('Content-Type')).toBe('application/json');
    expect(r.body).toEqual({
      applinks: {
        details: [
          {
            appIDs: ['ABCDE12345.io.github.tylercorkill.congress'],
            components: [{ '/': '/api/*', exclude: true }, { '/': '/_next/*', exclude: true }, { '/': '/.well-known/*', exclude: true }, { '/': '/privacy', exclude: true }, { '/': '*' }],
          },
        ],
      },
    });
    process.env.APP_BUNDLE_ID = ' com.example.app ';
    expect(appSiteAssociation().applinks.details[0].appIDs).toEqual(['ABCDE12345.com.example.app']);
  });
});

test.each([
  ['', []],
  [HEX, [COLONS]],
  [COLONS.toLowerCase(), [COLONS]],
  [`${HEX}, ${'0'.repeat(64)}\nnothex`, [COLONS, Array(32).fill('00').join(':')]],
  ['ab:cd', []],
  ['g'.repeat(64), []],
])('certFingerprints(%j)', (env, want) => expect(certFingerprints(env)).toEqual(want));

describe('assetLinks', () => {
  test('404 without fingerprints', async () => {
    expect((await read(wellKnown(assetLinks))).status).toBe(404);
  });

  test('the Android app and its certificates', async () => {
    process.env.ANDROID_CERT_SHA256 = HEX;
    expect((await read(wellKnown(assetLinks))).body).toEqual([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: { namespace: 'android_app', package_name: 'io.github.tylercorkill.congress', sha256_cert_fingerprints: [COLONS] },
      },
    ]);
  });
});
