# Releasing the Congress app

How the native app is built, linked to the website, tested and shipped. Commands run in
`apps/mobile` unless they say otherwise. Nothing here has been run against Expo, Apple or
Google yet: the first section is what the owner sets up once.

## One-time setup (owner)

1. **Domain.** Deploy the web app (`apps/web`, with Go) at its production URL over https,
   e.g. `https://congress.example.org`, and a staging one if wanted. Replace the
   placeholder origins in `eas.json` (`preview` and `production` `env.EXPO_PUBLIC_API_ORIGIN`).
   The app shares and opens links on the same origin unless `EXPO_PUBLIC_WEB_ORIGIN` says
   otherwise (add it to the profile's `env` if the site and the API differ).
2. **Expo.** `npx eas-cli@latest login`, then `npx eas-cli init` here. It prints the
   project ID (a UUID): put it in `eas.json` for every profile (`env.EAS_PROJECT_ID`,
   replacing `REPLACE_WITH_EAS_PROJECT_ID`). `app.config.ts` ignores anything that isn't a
   UUID, so builds before this have OTA updates off. Create an access token
   (expo.dev > Account settings > Access tokens) and add it to the GitHub repository as
   the `EXPO_TOKEN` secret.
3. **Apple.** An Apple Developer Program membership. Create the app in App Store Connect
   with bundle ID `io.github.tylercorkill.congress` (or change `BUNDLE_ID` in
   `app.config.ts` and `APP_BUNDLE_ID` on the server). Put the App Store Connect app ID
   and the team ID in `eas.json` `submit.production.ios`. The first `eas build -p ios`
   (interactive, from a terminal) creates the certificates and the provisioning profile and
   enables the Associated Domains capability; after that CI can build non-interactively.
4. **Google.** A Google Play developer account; create the app with package
   `io.github.tylercorkill.congress`. The first upload to Play must be manual: run
   `eas build -p android --profile production`, download the `.aab` and upload it to
   Internal testing in the Play Console. Create a service account with release access
   (Play Console > Setup > API access), save its JSON key as
   `apps/mobile/google-play-service-account.json` (gitignored) for local `eas submit`, or
   upload it to EAS (`eas credentials` > Android > Google Service Account) for CI.
5. **Universal links / App Links.** On the web server's environment (`apps/web/.env` or
   the host's settings):
   - `APPLE_TEAM_ID`: the 10-character team ID.
   - `ANDROID_CERT_SHA256`: the SHA-256 fingerprint of the **app signing key** (Play
     Console > Test and release > App integrity > App signing), plus the upload key's
     (`eas credentials` > Android > Keystore) to test EAS-signed builds installed outside
     Play. Comma-separated; with or without colons.
   - `APP_BUNDLE_ID` only if the bundle ID changed.

   Check: `curl -i https://<domain>/.well-known/apple-app-site-association` and
   `.../assetlinks.json` answer 200, `Content-Type: application/json`, with no redirect.
   Builds get the associated domain from the profile's https origin automatically
   (`app.config.ts`: `ios.associatedDomains`, Android `intentFilters` with `autoVerify`).
   On Android, `adb shell pm get-app-links io.github.tylercorkill.congress` should show
   the domain `verified` a minute after install. Apple's CDN caches the AASA file for up
   to a day.

## Profiles (`eas.json`)

| Profile | What | Distribution | Channel | API |
| --- | --- | --- | --- | --- |
| `development` | Debug build that loads JS from Metro (iOS: simulator) | internal | `development` | the Metro host, port 3000 |
| `preview` | Release build for testers (Android APK, iOS ad hoc: register devices with `eas device:create`) | internal | `preview` | staging origin |
| `production` | Store build, build number auto-incremented (`appVersionSource: remote`) | store | `production` | production origin |

The store version is `version` in `app.config.ts`: bump it for each store release.

## Updates (OTA)

`runtimeVersion: { policy: 'fingerprint' }`: the runtime version is a hash of everything
native (native dependencies, config plugins, the native parts of `app.config.ts`). A
JS-only change keeps the hash, so `eas update` reaches existing builds; any native change
(a new `npx expo install` package, an SDK bump, a config change that alters the native
projects) makes a new hash, and builds on the old one never receive the update. No one has
to remember to bump anything; the trade-off is that a native change always needs a new
build (as it should). `appVersion` was the alternative, but it relies on bumping
`version` by hand whenever native code changes, and forgetting ships a JS bundle to a
binary that can't run it.

The hash includes config that depends on env (e.g. cleartext http is allowed only when
`EXPO_PUBLIC_API_ORIGIN` isn't https), so publish with the profile's env:
the **EAS update** workflow (Actions > EAS update) reads it from `eas.json`; by hand:
`EXPO_PUBLIC_API_ORIGIN=https://... EAS_PROJECT_ID=... npx eas-cli update --channel production --message "..."`.
`npx expo-updates fingerprint:generate --platform ios` shows the runtime version locally.

## Release steps

1. `npm run lint && npm run typecheck` at the root; run the Maestro flows (below) on both
   platforms against a preview build or a local release build.
2. Bump `version` in `app.config.ts` if this is a new store version; commit.
3. Tag `v<version>` and push the tag: the **EAS build** workflow builds production for
   both platforms and submits them (TestFlight, Play internal track as a draft). Or run the
   workflow by hand (any profile/platform, submit optional), or locally:
   `npx eas-cli build --platform all --profile production --auto-submit`.
4. TestFlight: add testers; App Store: fill in the listing below and submit for review.
   Play: promote the internal release when ready.

## Smoke tests (Maestro)

Flows in `.maestro/` (`config.yaml` runs the top-level ones and skips those tagged
`pending`). Install the CLI without sudo:
`curl -fsSL https://get.maestro.mobile.dev | bash` (installs to `~/.maestro`). With the app
installed on a booted simulator/emulator (and the API it points at running):

```bash
npm run mobile:e2e                       # from the root: every flow not tagged pending
maestro --device emulator-5554 test apps/mobile/.maestro/deep-link.yaml
```

If a run hangs before the first step (Maestro starting its driver on a slow emulator),
stop it and run again with `--no-reinstall-driver`.

- `bills.yaml`: Bills list → first bill → Back.
- `bill-member.yaml`: Bills list → a bill → its sponsor → Back.
- `main-path.yaml`: `congress://bill/119/hr/11270` → "See how each member voted" → a member →
  Back to the vote.
- `votes-list.yaml`: Votes → a vote → Back.
- `votes.yaml`: the House votes → a roll call → one of its members → Back.
- `search.yaml`: Search "HR 1" → the 119th Congress's bill → Back.
- `browse.yaml`: Browse → Nominations → a record → Back.
- `committee.yaml`: Browse → Committees → a committee → one of its records → Back twice.
- `record.yaml`: Browse → Daily Record → the newest issue → Back.
- `deep-link.yaml`: `congress://member/...` from another tab opens in Members over the list;
  Back returns to the list. A legacy `congress:///#/bill/118/s/5` opens the bill in Bills.

The flows rely on these testIDs: list rows `bill-row`, `member-row`, `vote-row`,
`collection-row`; Browse hub tiles `collection-<key>` (`packages/core/src/browse/keys.ts`);
the search box's button `search-go` and its rows `search-row`; the bill page's `sponsor-link`
and `vote-link`; the screens `house-vote-screen`, `senate-vote-screen` and `member-screen`; detail tabs `tab-<name>`;
the share button `share-button`. On iOS the custom-scheme prompt ("Open in Congress?") is accepted by the
`open-link` subflow.

## Store listing

**Name:** Congress
**Subtitle (iOS, 30 chars):** Bills, votes and members
**Category:** Reference (secondary: News). Google Play: Books & Reference.
**Age rating:** 4+ / Everyone (no user-generated content, no ads, no purchases).

**Promotional text / short description (80 chars):**
Follow bills, roll-call votes and members of the U.S. Congress, from congress.gov.

**Description:**
Congress puts the official record of the U.S. Congress in your pocket.

- Bills and resolutions: search and filter every measure, see where each one stands
  (introduced, in committee, passed a chamber, sent to the President, law), its actions,
  sponsors and cosponsors, text, amendments and related bills.
- Votes: House and Senate roll calls, how each party voted, and every member's vote.
- Members: every senator and representative, current and past, with what they sponsored
  and cosponsored and their legislative fingerprint.
- Committees, nominations, treaties, hearings, reports, communications and the
  Congressional Record, all in one place.
- Light and dark themes, Dynamic Type, VoiceOver and TalkBack.

Data comes from the Library of Congress's congress.gov API and senate.gov. This app is not
affiliated with or endorsed by the U.S. Congress or the Library of Congress. No account,
no ads, no tracking.

**Keywords (iOS, 100 chars):** congress,bill,senate,house,vote,legislation,representative,senator,law,government

**Support URL / Marketing URL:** the web app's URL. **Privacy policy URL:** required by both
stores: `https://www.congress.report/privacy`.

**Screenshots:** from the iOS Simulator (6.9" iPhone, 13" iPad) and an Android emulator:
Bills list, a bill (progress and actions), a roll call, a member, the Browse hub; light
mode, plus one dark. `xcrun simctl io <device> screenshot file.png`;
`adb exec-out screencap -p > file.png`. Icon: `assets/icon.png` (1024×1024, no
transparency, as iOS wants) and `assets/adaptive-icon.png` (Android's foreground), drawn by
`scripts/app-assets.swift` from the design tokens, which also draws the splash,
`assets/splash-icon.png`. A new icon or splash needs a new build: an over-the-air update
can't change them.

## Privacy

The privacy policy is the website's `/privacy` page (`apps/web/app/privacy/page.tsx`), at
`https://www.congress.report/privacy`. The text below is that page's mobile part, word for
word. The two texts change together.

**Privacy policy (text):** The Congress app has no analytics, no accounts, no ads and no
tracking. To show records, it asks our server, which gets them from congress.gov and
senate.gov. Each request contains what you are looking up and the app's version. Our server
and its host, Vercel, see your IP address. We use it to limit how many requests one address
can make. It can appear in server logs, which are kept for a short time.

Photos of members load directly from GitHub and congress.gov, and the app checks Expo's
update service for new versions, sending a random ID made for your installation. Those
services see your IP address. On your device, the app saves a temporary copy of public data,
that ID and any update it downloads.

**App Store privacy label (App Privacy):** "Data Not Collected". Tracking: No.
(No third-party SDKs that collect data: no analytics, crash reporting or ads.)
Export compliance: uses only standard HTTPS (`ITSAppUsesNonExemptEncryption: false` in
`app.config.ts`).

**Google Play Data safety:**
- Does your app collect or share any of the required user data types? **No.**
- Is all of the user data collected by your app encrypted in transit? **Yes** (HTTPS only
  in release builds).
- Do you provide a way for users to request that their data is deleted? Not applicable (no
  data collected).
- Ads: **No ads.** Target audience: 13+ (general audience; not designed for children).
- Content rating questionnaire: Reference, no violence/sexual content/gambling/user
  interaction; government info app.
- Permissions: INTERNET only (plus VIBRATE, a normal permission from React Native;
  `app.config.ts` blocks Expo's default storage and overlay permissions).
- Government apps declaration: the app is **not** affiliated with a government entity:
  state that in the listing (done above).

## Optional: crash reporting

Not included. If wanted, `npx expo install @sentry/react-native`, add its config plugin
and DSN (as an EAS secret), and then update the privacy answers: crash logs and
diagnostics become "collected, not linked to identity" (App Store) and "Crash logs /
Diagnostics, collected, not shared" (Play).
