# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
cp apps/web/.env.example apps/web/.env   # set CONGRESS_API_KEY (free key: https://api.congress.gov/sign-up/)
npm install            # installs every workspace
npm run dev            # turbo run dev → next dev → http://localhost:3000 (PORT=4000 npm run dev to change; PORT in .env is ignored)
npm run build && npm start
npm run typecheck      # turbo run typecheck (tsc --noEmit in each package)
npm run lint           # turbo run lint (eslint, shared flat configs)
npm run codegen        # turbo run codegen: openapi/patch.mjs, then RTK Query codegen → packages/congress-api/src/congressApi.generated.ts
npm run spec:update    # re-download the official spec to packages/congress-api/openapi/congress.json
npm run sample         # re-sample the live API → openapi/observed.json (needs a real key in apps/web/.env, ~600 requests)
```

- Next.js 16 (App Router, Turbopack), React 19, TypeScript 5.9 (strict), Tailwind CSS 4, Redux Toolkit + RTK Query. There is no test suite.
- Without a key the server uses `DEMO_KEY` (~10 requests/hour). The layout reads it server-side and seeds `state.config.demoKey`; views skip per-item detail lookups (supporter counts, list enrichment, charts) in demo mode.
- To force fresh upstream data, delete `apps/web/.next/cache/congress-api/`, pass `?fresh=1` to `/api/cg/...`, or use an RTK Query forced refetch (it sends `Cache-Control: no-cache`, which the proxy honors).
- Next 16 docs ship in `node_modules/next/dist/docs/`; check them for APIs that changed (async `params`/`searchParams`, ESLint flat config, etc.). `next dev` writes `apps/web/AGENTS.md`.

## Architecture

### Monorepo (Turborepo + npm workspaces)
- `apps/web` (`@congress/web`): the Next.js app. Paths below without a package prefix (`app/`, `components/`, `lib/`, `store/`) are in here; `@/*` resolves to `apps/web/*`.
- `packages/congress-api` (`@congress/api`): the OpenAPI spec, codegen scripts and generated endpoints. Exports `@congress/api/generated` (endpoints + response types), `@congress/api/types` (record types), `@congress/api/base` (`emptyApi`).
- `packages/ui` (`@congress/ui`): shared components and the design tokens (`@congress/ui/tokens.css`). The React Aria library and Storybook (#7) go here. Only app-independent code: no `next/*` or `@/` imports.
- `packages/tsconfig` (`base`, `nextjs`, `react-library`) and `packages/eslint-config` (`next`, `react-library`): shared configs.
- Workspace packages ship TypeScript source, no build step: the app compiles them via `transpilePackages` in `next.config.ts`. A new package the app imports must be added there.
- `turbo.json`: `build`/`dev`/`lint`/`typecheck` depend on `^codegen`; `lint`/`typecheck` also depend on the no-op `^transit` task so a change in a dependency package busts their cache (source-only packages have no `build` to carry that). `CONGRESS_API_KEY` is in `globalEnv`, `PORT` passes through to `dev`. Run one package with `npx turbo run <task> --filter=@congress/web`.

### API types and endpoints: generated (`packages/congress-api`)
Every congress.gov endpoint and type comes from RTK Query codegen (`openapi-config.ts`); paths in this section are relative to `packages/congress-api`. **Never edit `src/congressApi.generated.ts`**; fix the spec instead.
- `openapi/congress.json` is the official spec, untouched. Its response schemas describe only the inner record (it says `getBill` returns `BillDetail`, but the API returns `{ bill, request }`), and many fields are missing.
- `openapi/sample.mjs` crawls the live API (seed paths, then the `url` links inside responses), samples each spec path up to 10 times, and writes the inferred JSON schema per path to `openapi/observed.json` (committed).
- `openapi/patch.mjs` writes `openapi/congress.patched.json` (gitignored): it drops the `format`/`api_key` params (the proxy sends them) and XML responses, adds `sort` to bill/law lists, makes `nominationNumber` a string (`1272-5`), and replaces every 200 response with the sampled envelope, keeping the spec's component names for the records. Fields too rare for sampling go in `KNOWN_FIELDS`/`NESTED` there, each checked against `Documentation/*Endpoint.md` in the LoC repo. If code needs a field the generated type lacks, confirm it exists in the API (or docs), then add it there and rerun `npm run codegen`.
- `src/api-types.ts` (`@congress/api/types`) picks record types out of the envelopes by indexed access (`BillDetail`, `BillAction`, ...).

### Server (`app/api/`, `lib/server/`)
- `app/api/cg/[...path]/route.ts`: proxy to `https://api.congress.gov/v3/<path>`, always `format=json`, key added server-side. Only first segments in `ALLOWED_PREFIXES` (`lib/server/congress.ts`) pass, and each segment must be plain ID characters; add a prefix there before calling a new congress.gov collection.
- `lib/server/cache.ts`: disk cache in `apps/web/.next/cache/congress-api/<sha1(key)>.json` (from `process.cwd()`, which is `apps/web` under turbo and npm workspaces), keyed by API path plus sorted params (no `api_key`/`fresh`). TTLs in `ttlFor()`: 30 min default, 24 h `member`, 7 days `congress` and Record issues, 30 days roll calls. It must stay out of watched project dirs: writes there make `next dev` rebuild and reload the page in a loop.
- Senate roll calls aren't in the congress.gov API: `app/api/vote/senate/{congress}/{session}/{roll}` and `app/api/votes/senate/{congress}/{session}` parse senate.gov XML with regexes (`lib/server/senate.ts`). These are the only hand-written endpoints (`store/senateApi.ts`). House roll calls use the generated `house-vote` endpoints; `lib/votes.ts` maps both chambers to one `RollCall` shape.
- Route handlers wrap with `handle()` (`lib/server/http.ts`): throw `HttpError(status, msg)` → `{error}` JSON.

### Client state (`store/`)
- `store/store.ts`: `congressApi` (generated) + `senateApi` + `watchlist` + `config`. One store per browser session (`app/providers.tsx`).
- `@congress/api/base` (`packages/congress-api/src/emptyApi.ts`) is the codegen base (`baseUrl: '/api/cg'`, this app's proxy).
- Watchlist (`store/watchlistSlice.ts`) lives in the browser: localStorage via `store/persist.ts` (loaded after mount, so SSR markup matches). Each item keeps a `current` snapshot; `refreshWatchlist` refetches each bill through the generated `getBill` (forced, so the proxy cache is skipped), records `history` and sets `unread`. It runs on app load if the last check is over 6 hours old, and from the Watchlist page.

### Pages and views
- Each `app/**/page.tsx` is a thin server component: it awaits `params`/`searchParams`, validates them (`notFound()`), and renders a `'use client'` view with a `key` so views remount on navigation. Filters and paging are URL query params (`withParams()` in `lib/routes.ts`); views change them with `router.push`/`<Link>`.
- Bills `/`, bill `/bill/{c}/{type}/{n}`, members `/members?state=`, member `/member/{id}`, watchlist `/watchlist` (`components/views/`). Old `#/...` links are redirected client-side by `components/LegacyHashRedirect.tsx`.
- Browse (`components/browse/`): `/browse` hub, `/browse/{key}` collection pages driven by the `COLLECTIONS` registry in `collections.tsx` (list call via generated endpoints, sub-filter, row renderer, optional `enrich` detail call, `keyOf`, optional `Viz` chart component). Detail routes mirror the API path (`/nomination/119/1272-5`, `/committee/senate/ssju00`, ...) so `apiHref()` turns any `api.congress.gov` URL into an in-app link; views are in `details.tsx`. To add a record type: a `COLLECTIONS` entry, a detail view and route, and (if new) the API prefix in `ALLOWED_PREFIXES`. Keep `components/browse/keys.ts` in step with `COLLECTIONS`.
- Many list endpoints return only IDs, so `useRowDetails`/`usePooledDetails` fetch each row's detail 6 at a time (skipped in demo mode). Some sub-lists come oldest first with no sort option; `SubList` pages them back from the end.
- Data loading: single requests use the generated hooks (`useGetBillQuery`, ...). Multi-page or composed loads use `useAsync` (`lib/fetching.ts`) with `allPages()` over `dispatch(endpoint.initiate(arg, { subscribe: false })).unwrap()`. `useAsync` tags results with their deps and aborts stale runs, so a late response never lands on the wrong page.
- React escapes everything; the only raw HTML is CRS summary / treaty text through `<SafeHtml>` (allowlist sanitizer in `lib/sanitize.ts`).
- Render must stay pure (the React 19 lint rules enforce it): use `useNow()` instead of `Date.now()` in render, and avoid `setState` directly in effects.

### Shared logic (`lib/`)
- `lib/status.ts`: congress.gov has no status field, so the bill stage is inferred from Library of Congress action codes plus regexes on action text (`RULES`, in priority order). `stageFromLatest` guesses from a single latest action (lists, watchlist snapshots); `progressFromActions` / `milestonesFromActions` use the full history (bill page); `stagesFor` gives the chamber order.
- `lib/format.ts`: labels, dates, constants. `lib/senateRefs.ts`: Senate nomination/treaty actions only cite roll calls in text ("Record Vote Number: 274"); this parses them and works out the session.

### Charts (`components/charts/`)
Hand-written SVG React components (no chart library): `billCharts.tsx` (progress/amendments, support over time, Yes share by party) and `viz.tsx` (party-line map, bar rows, Senate margins, calendar heatmap, Record pages, treemap, monthly bars). `ChartFrame` measures width with a ResizeObserver; one global tooltip (`tooltip.tsx`, `showTip`/`hideTip`, drawn by `<TooltipLayer>` in the layout). Colors are CSS variables from `packages/ui/src/tokens.css` (`--c-D`, `--yes`, ...). When a mark is clickable, spread `tipProps()` before `style`, since it sets `style.cursor`.

### Styling
Tailwind utilities in JSX. Design tokens are CSS variables in `packages/ui/src/tokens.css` (light + `prefers-color-scheme: dark`), exposed as Tailwind colors (`bg-surface`, `text-muted`, `border-line`, `text-accent`, ...) by its `@theme inline` block; `app/globals.css` imports it and `@source`s `packages/ui/src` so classes used there are generated. Reused primitives (`.card`, `.pill`, `.party`, `.seg`, `.tabs`, `.tracker`, `.tally`, `.bill-item`, chart SVG classes) are in `@layer components` there.
