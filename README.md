# Congress Tracker

A small web app for following the U.S. Congress: where each bill stands, who
sponsors and cosponsors it, how each member voted on its roll calls, and every
other collection in the congress.gov API (nominations, treaties, committees,
reports, hearings, communications, the Congressional Record and more).

Data comes from [api.congress.gov](https://api.congress.gov). Senate roll calls,
which that API doesn't have, come from Senate.gov.

## Run it

```bash
cp apps/web/.env.example apps/web/.env   # then paste your key into CONGRESS_API_KEY
npm install                              # installs every workspace
npm run dev                              # http://localhost:3000  (production: npm run build && npm start)
```

You need Node 26 or newer (`.nvmrc` pins the current LTS).

To use another port, set it in the environment:
`PORT=4000 npm run dev` (Next.js ignores `PORT` in `.env`).

Other scripts: `npm run lint`, `npm run typecheck`, `npm test`, `npm run codegen`. They run
through [Turborepo](https://turborepo.com/), so unchanged packages replay from cache.

`npm run storybook` opens the component library's Storybook at <http://localhost:6006>
(light/dark toggle in the toolbar, accessibility checks in the a11y panel);
`npm run build:storybook` writes a static copy to `packages/ui/storybook-static/`.

Get a free API key at <https://api.congress.gov/sign-up/>. It allows 5,000 requests
an hour. Without a key the app falls back to the shared `DEMO_KEY`, which allows
only about 10 requests an hour.

## Analytics

The web app can count page views and a few usage events with [Umami](https://umami.is).
It is off unless you set a website ID, so your copy sends nothing by default.

| Variable | What it does |
| -- | -- |
| `UMAMI_WEBSITE_ID` | Names your website in Umami. Unset or blank: no script, nothing sent |
| `UMAMI_SCRIPT_URL` | Your Umami script (default `https://stats.corkill.io/c.js`) |

Nothing after the `?` or `#` in an address is sent, and browsers that ask not to be tracked
(Do Not Track) send nothing. To turn tracking off, remove `UMAMI_WEBSITE_ID` and redeploy.
To leave your own browser out, run `localStorage.setItem('umami.disabled', '1')` in its
console on the site.

## Features

- **Bills**: browse the most recently updated bills by Congress and type,
  including bills that became law. Each row shows its number of supporters
  (sponsor + active cosponsors), and you can sort the page by most supporters.
  Filter the current page, or jump to a bill such as `HR 1` or `S. 5`.
- **Bill page**
  - A status tracker: Introduced → Committee → House → Senate → President → Law.
    Vetoed and failed bills are marked.
  - **Supporters**: the sponsor, every cosponsor (with original and withdrawn
    cosponsors marked), a party breakdown bar, a bipartisan label, and a chart
    of support by party over time.
  - **Votes**: every recorded roll call on the bill, with a Yes/No tally by party,
    a searchable list of how each member voted, and a *Yes share by party* chart
    across the bill's roll calls.
  - **Timeline**: how long the bill sat at each stage, every action, and
    amendments per day colored by outcome.
  - The full action history and the latest CRS summary.
- **Members**: each state's current delegation. A member's page lists their
  sponsored and cosponsored legislation, with a *legislative fingerprint*: their
  bills by policy area, where those bills stand, and how many they introduced
  each month.
- **Browse**: every other congress.gov collection, with a detail page for each
  record and charts for House roll calls (a party-line map), nominations (where
  they stand, and how close the Senate votes were), committee meetings (a
  calendar) and the Congressional Record (pages per issue).

## How it works

- A Turborepo monorepo on npm workspaces:
  - `apps/web`: the Next.js app.
  - `packages/congress-api`: the OpenAPI spec, codegen and generated API client.
  - `packages/ui`: the component library (React Aria Components), its Storybook, and the design tokens.
  - `packages/tsconfig`, `packages/eslint-config`: shared configs.
- Next.js (App Router) with TypeScript, Tailwind CSS and Redux Toolkit. The API
  endpoints are Route Handlers (`apps/web/app/api/**/route.ts`) over the server code in
  `apps/web/lib/server/`.
- **Every congress.gov endpoint and type is generated** by
  [RTK Query codegen](https://redux.js.org/toolkit/rtk-query/usage/code-generation)
  from the official [OpenAPI spec](https://github.com/LibraryOfCongress/api.congress.gov/blob/main/Documentation/openapi.json)
  (`npm run codegen` → `packages/congress-api/src/congressApi.generated.ts`). The official spec
  describes each response's inner record rather than the JSON the API actually
  returns, so `openapi/sample.mjs` samples the live API and `openapi/patch.mjs`
  corrects the spec before codegen. See `packages/congress-api/openapi/` for details.
- A route handler (`apps/web/app/api/cg/[...path]/route.ts`) proxies api.congress.gov so the key
  never reaches the browser. It always requests JSON and caches responses on disk
  (30 minutes for bills, 24 hours for members, 30 days for roll calls).
- Charts are hand-written SVG React components (`apps/web/components/charts/`).
- `apps/web/lib/status.ts` works out a bill's stage. congress.gov has no single status
  field, so the stage comes from Library of Congress action codes and action text.
  It is a best guess, especially in the bill list, which only has each bill's
  latest action.

## Limitations

- The congress.gov API has no keyword search for bills. You can browse, filter
  the current page, or go straight to a bill number.
- "Support" means sponsorship and cosponsorship, plus roll-call votes where they
  exist. Many measures pass by voice vote or unanimous consent, which record no
  individual votes.
- House roll calls in the congress.gov API start with the 115th Congress (2017), so
  older House votes show a link to the official record instead of a breakdown.
- The API's bound Congressional Record endpoints for a year or month currently
  return server errors, so the Bound Record page's year filter does too; the
  unfiltered list and single days work.

## License

[GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0-or-later): version 3 or, at your option, any later version.
