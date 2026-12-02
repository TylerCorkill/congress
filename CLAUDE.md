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
(cd apps/web && gofmt -l app internal && go vet ./internal/...)   # Go route handlers (route packages only compile under Next)
npm run codegen        # turbo run codegen: openapi/patch.mjs, then RTK Query codegen → packages/congress-api/src/congressApi.generated.ts
npm run spec:update    # re-download the official spec to packages/congress-api/openapi/congress.json
npm run sample         # re-sample the live API → openapi/observed.json (needs a real key in apps/web/.env, ~600 requests)
npm run storybook      # Storybook for @congress/ui → http://localhost:6006 (light/dark toolbar toggle, a11y panel)
npm run build-storybook   # static Storybook → packages/ui/storybook-static/ (gitignored)
```

- Next.js 16.5+ (App Router, Turbopack), React 19, TypeScript 6 (strict), Tailwind CSS 4, Redux Toolkit + RTK Query. There is no test suite.
- The API endpoints are Go Route Handlers (`experimental.goRoutes`, docs in `node_modules/next/dist/docs/app/api-reference/file-conventions/route-go.md`). `next dev` and `next build` need Go 1.24+ on `PATH` (or `TURBOPACK_GO`); `next start` doesn't. The Go process inherits `apps/web/.env` and runs in `apps/web`.
- Without a key the server uses `DEMO_KEY` (~10 requests/hour). The layout reads it server-side and seeds `state.config.demoKey`; views skip per-item detail lookups (supporter counts, list enrichment, charts) in demo mode.
- To force fresh upstream data, delete `apps/web/.next/cache/congress-api/`, pass `?fresh=1` to `/api/cg/...`, or use an RTK Query forced refetch (it sends `Cache-Control: no-cache`, which the proxy honors).
- Next 16 docs ship in `node_modules/next/dist/docs/`; check them for APIs that changed (async `params`/`searchParams`, ESLint flat config, etc.). `next dev` writes `apps/web/AGENTS.md`.

## Architecture

### Monorepo (Turborepo + npm workspaces)
- `apps/web` (`@congress/web`): the Next.js app. Paths below without a package prefix (`app/`, `components/`, `lib/`, `store/`) are in here; `@/*` resolves to `apps/web/*`.
- `packages/congress-api` (`@congress/api`): the OpenAPI spec, codegen scripts and generated endpoints. Exports `@congress/api/generated` (endpoints + response types), `@congress/api/types` (record types), `@congress/api/base` (`emptyApi`).
- `packages/ui` (`@congress/ui`): the component library, its Storybook (`.storybook/`, React + Vite, `@tailwindcss/vite`) and the design tokens (`@congress/ui/tokens.css`). Only app-independent code: no `next/*` or `@/` imports. See "Component library" below.
- `packages/tsconfig` (`base`, `nextjs`, `react-library`) and `packages/eslint-config` (`next`, `react-library`): shared configs.
- Workspace packages ship TypeScript source, no build step: the app compiles them via `transpilePackages` in `next.config.ts`. A new package the app imports must be added there.
- `turbo.json`: `build`/`dev`/`lint`/`typecheck` depend on `^codegen`; `lint`/`typecheck` also depend on the no-op `^transit` task so a change in a dependency package busts their cache (source-only packages have no `build` to carry that). `CONGRESS_API_KEY` is in `globalEnv`, `PORT` passes through to `dev`. Run one package with `npx turbo run <task> --filter=@congress/web`.

### API types and endpoints: generated (`packages/congress-api`)
Every congress.gov endpoint and type comes from RTK Query codegen (`openapi-config.ts`); paths in this section are relative to `packages/congress-api`. **Never edit `src/congressApi.generated.ts`**; fix the spec instead.
- `openapi/congress.json` is the official spec, untouched. Its response schemas describe only the inner record (it says `getBill` returns `BillDetail`, but the API returns `{ bill, request }`), and many fields are missing.
- `openapi/sample.mjs` crawls the live API (seed paths, then the `url` links inside responses), samples each spec path up to 10 times, and writes the inferred JSON schema per path to `openapi/observed.json` (committed).
- `openapi/patch.mjs` writes `openapi/congress.patched.json` (gitignored): it drops the `format`/`api_key` params (the proxy sends them) and XML responses, adds `sort` to bill/law lists, makes `nominationNumber` a string (`1272-5`), and replaces every 200 response with the sampled envelope, keeping the spec's component names for the records. Fields too rare for sampling go in `KNOWN_FIELDS`/`NESTED` there, each checked against `Documentation/*Endpoint.md` in the LoC repo. If code needs a field the generated type lacks, confirm it exists in the API (or docs), then add it there and rerun `npm run codegen`.
- `src/api-types.ts` (`@congress/api/types`) picks record types out of the envelopes by indexed access (`BillDetail`, `BillAction`, ...).

### Server (`apps/web/app/api/**/route.go`, `apps/web/internal/server/`): Go
Each endpoint is a `route.go` (package `route`, `func GET(w, r)`); shared code is the `internal/server` package of the `congress-tracker` Go module (`apps/web/go.mod`). Next compiles each route in dev and all of them into one executable for `next start`. Responses must stay byte-compatible with what the client expects (`@congress/api/base` in `packages/congress-api/src/emptyApi.ts`, `store/senateApi.ts`, `lib/votes.ts` types). Paths below are under `apps/web/`.
- `app/api/cg/[...path]/route.go`: proxy to `https://api.congress.gov/v3/<path>`, always `format=json`, key added server-side. Only first segments in `AllowedPrefixes` (`internal/server/congress.go`) pass, and each segment must be plain ID characters; add a prefix there before calling a new congress.gov collection.
- `internal/server/cache.go`: disk cache in `apps/web/.next/cache/congress-api/<sha1(key)>.json` (`{t, key, body}`; relative to the Go process's working directory, which Next sets to `apps/web`), keyed by API path plus sorted params (no `api_key`/`fresh`). Query strings are parsed and serialized like `URLSearchParams` (last value of a repeated name wins), so keys match what the old TypeScript proxy wrote. TTLs in `TTLFor()`: 30 min default, 24 h `member`, 7 days `congress` and Record issues, 30 days roll calls. It must stay out of watched project dirs: writes there make `next dev` rebuild and reload the page in a loop.
- Senate roll calls aren't in the congress.gov API: `app/api/vote/senate/{congress}/{session}/{roll}` and `app/api/votes/senate/{congress}/{session}` parse senate.gov XML with regexes (`internal/server/senate.go`; its structs mirror `RollCall`/`SenateVoteList` in `lib/votes.ts`, keep them in step). These are the only hand-written endpoints (`store/senateApi.ts`). House roll calls use the generated `house-vote` endpoints; `lib/votes.ts` maps both chambers to one `RollCall` shape.
- Handlers call `server.Handle(w, func() (any, error))` (`internal/server/http.go`): a value is sent as JSON with `Cache-Control: no-store`; an `Errorf(status, msg)` error becomes `{error}` JSON with that status (anything else 500). `server.Int` parses path numbers like JS `Number()`.
- `app/api/config/route.go` returns `{demoKey}`; `app/layout.tsx` checks `CONGRESS_API_KEY` itself.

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

### Component library (`packages/ui/src`)
One file per component, exported from `index.ts`, with a `*.stories.tsx` beside it (every variant and state; keyboard notes in the docs description).
- Interactive ones are `'use client'` and built on React Aria Components: `Button`/`LinkButton`/`ToggleButton` (variants `secondary`, `primary`, `tracked`, `quiet`; toggle `button`/`icon`), `SegmentedControl` (needs `aria-label`), `Tabs`/`TabList`/`Tab` (`count`)/`TabPanel`, `Select`/`ComboBox` (`options: {id, label, disabled?}[]`, `''` is a valid id), `TextField`/`SearchField`, `Checkbox`/`Switch`, `Tooltip`, `Pagination`, `Loading`/`Spinner`/`ProgressBar`. Style them with Tailwind's data-attribute variants on React Aria's state (`data-selected:`, `data-hovered:`, `data-focus-visible:`, `data-disabled:`), not `.active` classes; shared class strings are in `styles.ts` (`focusRing`, `fieldBox`, ...).
- Presentational ones have no hooks and no React Aria import, so server components can use them: `Card`, `Section`, `Facts`/`Fact`, `Notice`, `ErrorBox`, `Pill` (`tone`), `Party`, `VoteTag`, `Badge`, `Empty`, `Stack`, `Spacer` (`Avatar` is a client component). Keep React Aria out of their imports (`cx.ts`, not `styles.ts`): RAC at module level breaks server rendering.
- Links (`LinkButton`, `Pagination`) navigate through React Aria's `RouterProvider`, set up with `router.push` in `app/providers.tsx`; `routerOptions={{ scroll: false }}` keeps the scroll position (`router.ts` types it).
- React Aria elements carry `data-rac`; the base `button` rules in `globals.css` skip them (they remain for raw buttons, e.g. chart bar labels). `components/ui.tsx` re-exports the library pieces the views use and adds app-aware wrappers (`ErrorBox` from an RTK error, `StagePill`).
- Each story runs axe (`@storybook/addon-a11y`, `a11y.test: 'error'`); keep the panel clean in both themes.

### Charts (`components/charts/`)
Hand-written SVG React components (no chart library): `billCharts.tsx` (progress/amendments, support over time, Yes share by party) and `viz.tsx` (party-line map, bar rows, Senate margins, calendar heatmap, Record pages, treemap, monthly bars). `ChartFrame` measures width with a ResizeObserver; one global tooltip (`tooltip.tsx`, `showTip`/`hideTip`, drawn by `<TooltipLayer>` in the layout). Colors are CSS variables from `packages/ui/src/tokens.css` (`--c-D`, `--yes`, ...). When a mark is clickable, spread `tipProps()` before `style`, since it sets `style.cursor`.

### Styling
Tailwind utilities in JSX. The design system (the "Congress App Design System" canvas, #2) is the Tailwind theme in `packages/ui/src/tokens.css`; `app/globals.css` imports it and `@source`s `packages/ui/src` so classes used there are generated. Use theme values, not arbitrary ones (`text-small`, not `text-[0.85rem]`).
- Colors: Tailwind's default palette is reset (`--color-*: initial`). Seven 11-step OKLCH ramps replace it (`neutral` with an extra 850, `blue`, `red`, `green`, `gold`, `orange`, `purple`; plus `white`). Semantic tokens are CSS variables pointing at ramp steps, light and `prefers-color-scheme: dark` (`--bg`, `--surface`, `--surface-2`, `--border`, `--border-strong`, `--text`, `--muted`, `--navy`, `--on-navy`, `--accent`, `--accent-soft`, `--on-accent`, `--gold`, `--gold-soft`, `--success`/`--warning`/`--danger` and `-soft`, party `--dem`/`--rep`/`--ind` and `-soft`, votes `--yes`/`--no` and `-soft` (aliases of success/danger), chart marks `--c-*`). The `@theme inline` block exposes them as utilities: `bg-surface`, `text-ink`, `text-muted`, `border-line`, `border-line-strong`, `text-accent`, `bg-danger-soft text-danger`, ... Use a ramp step only when no token fits (sequential chart scales: blue 100 → 800). Party colors only mark party, vote colors only votes, gold is ornament only.
- Type: `font-sans` Public Sans (UI, data), `font-serif` Source Serif 4 (h1/h2, names and titles), `font-mono`; loaded by `next/font` in `app/layout.tsx` as `--font-public-sans`/`--font-source-serif`. Scale (sets size, line height and, where fixed, weight and tracking): `text-display-xl`, `text-display` (h1), `text-title` (h2), `text-heading` (h3, card/chart titles), `text-body-lg`, `text-body` (default 15px), `text-control` (14px: buttons, inputs, selects, tabs), `text-small` (meta, pills, legends), `text-label` (caps field labels and table heads), `text-caption` (chart ticks), `text-figure`. Display sizes are phone first and step up at `48rem` via a `:root` override. Weights `normal`/`medium`/`semibold`/`bold`; tracking `tight`/`caps`; `num` utility for tabular lining figures.
- Radii `rounded-tag` (3px), `rounded-control` (4px), `rounded-card` (6px); shadows `shadow-card` (none in dark), `shadow-pop` (tooltips). Spacing, breakpoints (`md` = 48rem is the phone/desktop split), leading and the other scales are Tailwind's defaults.
- Controls, pills, tags and avatars come from `@congress/ui`. The remaining class-based primitives (`.card`, `.tracker`, `.tally`, `.bill-item`, `.person`, `.timeline`, chart SVG classes) are in `@layer components` in `app/globals.css`, using the same variables.
- Dark mode follows `prefers-color-scheme` unless `<html data-theme="light|dark">` forces one (Storybook's toggle); the two dark blocks in `tokens.css` must stay identical.
