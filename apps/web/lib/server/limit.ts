// Rate limiting for the API routes, in memory. The proxy is a public API (browsers and the
// native apps call it), and every uncached request spends the congress.gov key's 5,000
// requests an hour. Token buckets:
//
//   - requests, per client address: every API request, cached or not (API_RATE_LIMIT a
//     minute, default 600). Cache hits are a disk read, so this only stops floods.
//   - upstream, per client address: requests that miss the cache and go to congress.gov or
//     senate.gov (API_UPSTREAM_LIMIT an hour, default 1000), taken just before the fetch.
//   - upstream, all clients together (API_UPSTREAM_LIMIT_TOTAL an hour, default 4000): a
//     backstop that keeps some of the key's hour for everyone else (and the fingerprint
//     builds, which aren't counted) when many addresses, or a spoofed X-Forwarded-For, get
//     past the per-address limits.
//
// Each bucket starts full (its whole minute or hour may be spent at once) and refills evenly.
// 0 turns a bucket off. Over a limit the route answers 429 {error} with Retry-After, which
// the client's rate-limit banner reads.
//
// The client address is read from X-Forwarded-For, right to left, skipping trusted proxies
// (API_TRUSTED_PROXIES, comma-separated IPs or CIDRs, default loopback). `next start` sets the
// header to the socket's address when a request arrives without one, but passes a client's
// own header on unchanged, so when it faces the internet directly a client can pick its
// address: deploy it behind a reverse proxy that appends the client's address (nginx
// $proxy_add_x_forwarded_for, most load balancers and CDNs; Vercel sets it), and add the
// addresses of any hops in front of that one to API_TRUSTED_PROXIES. IPv6 clients are
// limited per /64.
//
// The state is per server process (on Vercel, per function instance).
import { BlockList, isIP } from 'node:net';
import { HttpError } from './errors';

type Bucket = { tokens: number; at: number }; // at: Unix ms of the last use, 0 = never used
type Limit = { rate: number; burst: number }; // tokens a second, bucket size; burst 0 = unlimited

const newBucket = (): Bucket => ({ tokens: 0, at: 0 });
const off = (l: Limit) => l.burst === 0;

/** Refills b up to burst and spends one token, or returns the ms until one is available. */
export function take(b: Bucket, now: number, l: Limit): number {
  b.tokens = b.at === 0 ? l.burst : Math.min(l.burst, b.tokens + ((now - b.at) / 1000) * l.rate);
  b.at = now;
  if (b.tokens >= 1) {
    b.tokens--;
    return 0;
  }
  return ((1 - b.tokens) / l.rate) * 1000;
}

/** Whether b has refilled since its last use, so it can be forgotten. */
const full = (b: Bucket, now: number, l: Limit) => b.at === 0 || b.tokens + ((now - b.at) / 1000) * l.rate >= l.burst;

export function limitFromEnv(name: string, def: number, perSeconds: number): Limit {
  let n = def;
  const s = (process.env[name] ?? '').trim();
  if (s) {
    if (/^\+?\d+$/.test(s)) n = Number(s);
    else console.warn(`${name}=${JSON.stringify(s)} is not a whole number; using ${def}`);
  }
  return { rate: n / perSeconds, burst: n };
}

// ---------- addresses ----------

const unmap = (a: string) => (/^::ffff:\d+\.\d+\.\d+\.\d+$/i.test(a) ? a.slice(7) : a);

export function parseTrusted(s: string): BlockList {
  const list = new BlockList();
  for (const raw of (s.trim() || '127.0.0.0/8,::1/128').split(',')) {
    const f = raw.trim();
    if (!f) continue;
    const [addr, bits, extra] = f.split('/');
    const a = unmap(addr);
    const family = isIP(a);
    const prefix = bits === undefined ? (family === 6 ? 128 : 32) : /^\d+$/.test(bits) ? Number(bits) : NaN;
    if (!family || extra !== undefined || !(prefix <= (family === 6 ? 128 : 32))) {
      console.warn(`API_TRUSTED_PROXIES: ignoring ${JSON.stringify(f)} (not an IP or CIDR)`);
      continue;
    }
    list.addSubnet(a, prefix, family === 6 ? 'ipv6' : 'ipv4');
  }
  return list;
}

const trusted = (a: string) => config.trusted.check(a, isIP(a) === 6 ? 'ipv6' : 'ipv4');

/** The address a request is limited by: X-Forwarded-For read from the nearest hop back, past trusted proxies; '' if none. */
export function clientAddr(headers: Headers): string {
  const hops = (headers.get('x-forwarded-for') ?? '').split(',');
  let addr = '';
  for (let i = hops.length - 1; i >= 0; i--) {
    const a = unmap(hops[i].trim());
    if (!isIP(a)) break; // garbage: stop at the last address we could trust
    addr = a;
    if (!trusted(a)) break;
  }
  return addr;
}

/** The eight groups of an IPv6 address, as numbers. */
function ipv6Groups(a: string): number[] {
  let s = a.split('%')[0];
  const v4 = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(s);
  if (v4) {
    const [, b0, b1, b2, b3] = v4.map(Number);
    s = s.slice(0, v4.index) + ((b0 << 8) | b1).toString(16) + ':' + ((b2 << 8) | b3).toString(16);
  }
  const [head, tail] = s.split('::');
  const parts = (x?: string) => (x ? x.split(':').map((g) => parseInt(g, 16)) : []);
  const h = parts(head);
  const t = parts(tail);
  return tail === undefined ? h : [...h, ...Array(8 - h.length - t.length).fill(0), ...t];
}

export function visitorKey(a: string): string {
  if (!a) return 'unknown';
  if (isIP(a) === 4) return a;
  return ipv6Groups(a).slice(0, 4).map((g) => g.toString(16)).join(':') + '::/64';
}

// ---------- state ----------

type VisitorState = { requests: Bucket; upstream: Bucket; limitedLogged: number };

const readConfig = () => ({
  request: limitFromEnv('API_RATE_LIMIT', 600, 60),
  upstream: limitFromEnv('API_UPSTREAM_LIMIT', 1000, 3600),
  total: limitFromEnv('API_UPSTREAM_LIMIT_TOTAL', 4000, 3600),
  trusted: parseTrusted(process.env.API_TRUSTED_PROXIES ?? ''),
});

let config = readConfig();
let visitors = new Map<string, VisitorState>();
let totalUpstream = newBucket();
let lastSweep = 0;

/** Rereads the limits from the environment and forgets every client (tests). */
export function resetLimits() {
  config = readConfig();
  visitors = new Map();
  totalUpstream = newBucket();
  lastSweep = 0;
  stats = new Map();
  statsStart = Date.now();
}

// Forgets visitors whose buckets have refilled, at most once a minute.
function sweep(now: number) {
  if (now - lastSweep < 60e3) return;
  lastSweep = now;
  for (const [k, s] of visitors) {
    if (full(s.requests, now, config.request) && full(s.upstream, now, config.upstream)) visitors.delete(k);
  }
}

/** One API request's client: its limit key and X-Congress-Client. */
export class Visitor {
  /** This request's uncached fetches, for the client stats. */
  upstreamCount = 0;

  constructor(
    readonly key: string,
    readonly client: string,
  ) {}

  get label() {
    return this.client || 'web';
  }

  /** Spends one of the visitor's upstream tokens before an uncached fetch, or throws a 429. */
  upstream() {
    this.upstreamCount++;
    this.take('upstream', config.upstream, 'uncached requests', true);
  }

  /** Spends a token from one of the visitor's buckets (and, for an upstream fetch, the all-clients bucket), or throws a 429. */
  take(which: 'requests' | 'upstream', l: Limit, what: string, total: boolean) {
    total = total && !off(config.total);
    if (off(l) && !total) return;
    const now = Date.now();
    sweep(now);
    let s = visitors.get(this.key);
    if (!s) visitors.set(this.key, (s = { requests: newBucket(), upstream: newBucket(), limitedLogged: 0 }));
    const b = s[which];
    if (!off(l)) {
      const wait = take(b, now, l);
      if (wait) throw this.refuse(s, now, wait, `too many ${what} from this address`);
    }
    if (total) {
      const wait = take(totalUpstream, now, config.total);
      if (wait) {
        if (!off(l)) b.tokens++; // not spent after all
        throw this.refuse(s, now, wait, "the server's hourly budget of congress.gov requests is spent");
      }
    }
  }

  private refuse(s: VisitorState, now: number, waitMs: number, why: string) {
    const secs = Math.max(1, Math.ceil(waitMs / 1000));
    if (now - s.limitedLogged > 60e3) {
      s.limitedLogged = now;
      console.warn(`rate limit: ${this.key} (${this.label}): ${why}; retry in ${secs}s`);
    }
    counts(this.label).limited++;
    return new HttpError(429, `Rate limit hit: ${why} (try again in ${secs}s).`, String(secs));
  }
}

/** X-Congress-Client values are logged and counted, so keep them short and plain. */
export const clientId = (h: string | null) => (h ?? '').trim().replace(/[^A-Za-z0-9._/+-]/g, '').slice(0, 40);

/** The request's Visitor, with one request token spent (error is the 429 if there was none). */
export function admit(headers: Headers): { visitor: Visitor; error?: HttpError } {
  const visitor = new Visitor(visitorKey(clientAddr(headers)), clientId(headers.get('x-congress-client')));
  try {
    visitor.take('requests', config.request, 'requests', false);
    return { visitor };
  } catch (error) {
    return { visitor, error: error as HttpError };
  }
}

// ---------- client stats ----------

// Request counts per X-Congress-Client ("web" without one), logged every 10 minutes when
// there were any, so app traffic can be told apart from the web's.
type Counts = { requests: number; upstream: number; limited: number };
export const CLIENT_STATS_EVERY = 10 * 60e3;
const MAX_CLIENT_IDS = 50; // past this, new IDs count as "other"

let stats = new Map<string, Counts>();
let statsStart = Date.now();

function counts(label: string): Counts {
  let c = stats.get(label);
  if (!c) {
    if (stats.size >= MAX_CLIENT_IDS) {
      label = 'other';
      c = stats.get(label);
      if (c) return c;
    }
    stats.set(label, (c = { requests: 0, upstream: 0, limited: 0 }));
  }
  return c;
}

export function countRequest(v: Visitor) {
  const c = counts(v.label);
  c.requests++;
  c.upstream += v.upstreamCount;
  const now = Date.now();
  if (now - statsStart < CLIENT_STATS_EVERY) return;
  const parts = [...stats.keys()].sort().map((l) => {
    const s = stats.get(l)!;
    return `${l}=${s.requests} (upstream ${s.upstream}, limited ${s.limited})`;
  });
  console.log(`api clients, last ${Math.round((now - statsStart) / 1000)}s: ${parts.join(', ')}`);
  stats = new Map();
  statsStart = now;
}
