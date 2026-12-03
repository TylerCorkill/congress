/// <reference types="node" />
// Checks that the API clients work from a non-browser client (what a native app is):
// absolute origin, generated congress.gov endpoints, the Senate endpoints and
// /api/config, all through a running web app. No key is involved on this side.
//
//   npm run build && PORT=4200 npm start            (apps/web, or the repo root)
//   npm run verify:native -w @congress/api -- http://localhost:4200
//
// Exits 1 if any check fails.
import { configureStore, type Middleware } from '@reduxjs/toolkit';
import { createApi } from '@reduxjs/toolkit/query/react';
import { apiBaseQuery, fetchServerConfig, getApiOrigin, setApiOrigin } from '@congress/api/base';
import { congressApi } from '@congress/api/generated';

const origin = process.argv[2] ?? process.env.API_ORIGIN ?? 'http://localhost:4200';
const clientId = 'verify-native/1';

// Mirrors apps/web/store/senateApi.ts (the hand-written Senate endpoints), with
// just the fields checked here.
type RollCall = { chamber: 'Senate'; congress: number; session: number; roll: number; members: unknown[] };
type SenateVoteList = { chamber: 'Senate'; congress: number; session: number; votes: { roll: number }[] };
const senateApi = createApi({
  reducerPath: 'senateApi',
  baseQuery: apiBaseQuery('/api'),
  endpoints: (build) => ({
    getSenateVote: build.query<RollCall, { congress: number; session: number; roll: number }>({
      query: ({ congress, session, roll }) => `vote/senate/${congress}/${session}/${roll}`,
    }),
    getSenateVoteList: build.query<SenateVoteList, { congress: number; session: number }>({
      query: ({ congress, session }) => `votes/senate/${congress}/${session}`,
    }),
  }),
});

type Meta = { request?: Request; response?: Response };

// The raw request/response of each query, by requestId (the web's responseMeta
// middleware reads the same field).
const metas = new Map<string, Meta>();
const captureMeta: Middleware = () => (next) => (action) => {
  const meta = (action as { meta?: { requestId?: string; baseQueryMeta?: Meta } }).meta;
  if (meta?.requestId && meta.baseQueryMeta) metas.set(meta.requestId, meta.baseQueryMeta);
  return next(action);
};

const store = configureStore({
  reducer: { [congressApi.reducerPath]: congressApi.reducer, [senateApi.reducerPath]: senateApi.reducer },
  middleware: (getDefault) =>
    getDefault({ serializableCheck: false, immutableCheck: false }).concat(congressApi.middleware, senateApi.middleware, captureMeta),
});

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`);
}

type Settled = { data?: unknown; error?: unknown; meta?: Meta };

// Runs one query through the store and returns its data and the raw request/response.
async function run(thunk: unknown): Promise<Settled> {
  const result = (await store.dispatch(thunk as never)) as Settled & { requestId: string };
  return { data: result.data, error: result.error, meta: metas.get(result.requestId) };
}

function describeError(e: unknown) {
  return JSON.stringify(e).slice(0, 200);
}

async function endpoint(name: string, thunk: unknown, expectPath: string, ok: (data: never) => boolean) {
  const { data, error, meta } = await run(thunk);
  const url = meta?.request?.url ?? '';
  check(`${name} url`, url.startsWith(`${origin}${expectPath}`), url);
  if (error || !data) return check(name, false, describeError(error));
  check(name, ok(data as never), `HTTP ${meta?.response?.status}, X-Fetched-At ${meta?.response?.headers.get('X-Fetched-At') ?? '-'}`);
  check(`${name} sends X-Congress-Client`, meta?.request?.headers.get('X-Congress-Client') === clientId);
}

async function main() {
  // Before setApiOrigin the base is relative, as on the web. Node can't fetch a
  // relative URL, so the request fails while parsing it, which shows the URL used.
  check('default origin is relative', getApiOrigin() === '');
  {
    const consoleError = console.error;
    console.error = () => {}; // RTK Query logs the failed fetch
    const { error } = await run(congressApi.endpoints.getBill.initiate({ congress: 119, billType: 'hr', billNumber: 1 }, { subscribe: false }));
    console.error = consoleError;
    check('the default base is the relative /api/cg', describeError(error).includes('Failed to parse URL from /api/cg/bill/119/hr/1'));
    store.dispatch(congressApi.util.resetApiState());
  }

  setApiOrigin(`${origin}/`, clientId);
  check('setApiOrigin strips the trailing slash', getApiOrigin() === origin);
  let threw = false;
  try {
    setApiOrigin('api.example.com');
  } catch {
    threw = true;
  }
  check('setApiOrigin rejects a non-URL', threw && getApiOrigin() === origin);

  const config = await fetchServerConfig();
  check('fetchServerConfig', typeof config.demoKey === 'boolean', `demoKey=${config.demoKey}`);
  if (config.demoKey) console.log('     (the server is on DEMO_KEY: expect 429s below after ~10 uncached requests)');

  const e = congressApi.endpoints;
  await endpoint('getBill', e.getBill.initiate({ congress: 119, billType: 'hr', billNumber: 1 }, { subscribe: false }), '/api/cg/bill/119/hr/1',
    (d: { bill?: { number?: string } }) => d.bill?.number === '1');
  await endpoint('getBillsByCongress', e.getBillsByCongress.initiate({ congress: 119, limit: 5 }, { subscribe: false }), '/api/cg/bill/119',
    (d: { bills?: unknown[] }) => (d.bills?.length ?? 0) > 0);
  await endpoint('getMemberByBioguideId', e.getMemberByBioguideId.initiate({ bioguideId: 'P000197' }, { subscribe: false }), '/api/cg/member/P000197',
    (d: { member?: { bioguideId?: string } }) => d.member?.bioguideId === 'P000197');
  await endpoint('getHouseVoteByCongressSessionAndVoteNumber',
    e.getHouseVoteByCongressSessionAndVoteNumber.initiate({ congress: 119, session: 1, voteNumber: 1 }, { subscribe: false }), '/api/cg/house-vote/119/1/1',
    (d: { houseRollCallVote?: { rollCallNumber?: number } }) => d.houseRollCallVote?.rollCallNumber === 1);
  await endpoint('getSenateVote', senateApi.endpoints.getSenateVote.initiate({ congress: 119, session: 1, roll: 1 }, { subscribe: false }), '/api/vote/senate/119/1/1',
    (d: RollCall) => d.chamber === 'Senate' && d.roll === 1 && d.members.length > 90);
  await endpoint('getSenateVoteList', senateApi.endpoints.getSenateVoteList.initiate({ congress: 119, session: 1 }, { subscribe: false }), '/api/votes/senate/119/1',
    (d: SenateVoteList) => d.chamber === 'Senate' && d.votes.length > 0);

  // A forced refetch asks the proxy to skip its cache.
  {
    const { meta } = await run(e.getBill.initiate({ congress: 119, billType: 'hr', billNumber: 1 }, { subscribe: false, forceRefetch: true }));
    check('forced refetch sends Cache-Control: no-cache', meta?.request?.headers.get('Cache-Control') === 'no-cache');
  }

  // The proxy's {error} shape on a refused path.
  {
    const res = await fetch(`${origin}/api/cg/not-allowed/1`);
    const body = (await res.json()) as { error?: string };
    check('proxy refuses an unknown prefix with {error}', res.status === 400 && typeof body.error === 'string', `${res.status} ${body.error}`);
  }

  console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
