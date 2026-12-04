import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';

type Mod = typeof import('./emptyApi');

// emptyApi.ts keeps the origin and client id in module state: load a fresh copy per test.
function load(): Mod {
  let mod!: Mod;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('./emptyApi') as Mod;
  });
  return mod;
}

const realFetch = globalThis.fetch;
let fetchMock: jest.Mock<(input: unknown, init?: RequestInit) => Promise<Response>>;

beforeEach(() => {
  fetchMock = jest.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

const api = { signal: new AbortController().signal, abort: () => {}, dispatch: jest.fn(), getState: () => ({}), extra: undefined, endpoint: 'x', type: 'query' as const };

function lastRequest(): Request {
  return fetchMock.mock.calls.at(-1)?.[0] as Request;
}

describe('setApiOrigin / getApiOrigin', () => {
  it('defaults to the same origin', () => {
    expect(load().getApiOrigin()).toBe('');
  });

  it.each(['https://example.com', 'http://localhost:3000', 'HTTPS://Example.com'])('accepts %s', (value) => {
    const m = load();
    m.setApiOrigin(value);
    expect(m.getApiOrigin()).toBe(value);
  });

  it('strips trailing slashes', () => {
    const m = load();
    m.setApiOrigin('https://example.com///');
    expect(m.getApiOrigin()).toBe('https://example.com');
  });

  it('accepts the empty origin', () => {
    const m = load();
    m.setApiOrigin('https://example.com');
    m.setApiOrigin('');
    expect(m.getApiOrigin()).toBe('');
  });

  it.each(['example.com', 'ftp://example.com', 'https://', '/api', 'https:///x'])('throws on %s', (value) => {
    const m = load();
    expect(() => m.setApiOrigin(value)).toThrow(/expected '' or an http\(s\) origin/);
    expect(m.getApiOrigin()).toBe('');
  });
});

describe('apiBaseQuery', () => {
  it('builds the URL from the origin, path and endpoint', async () => {
    const m = load();
    m.setApiOrigin('http://api.test');
    const res = await m.apiBaseQuery('/api/cg')('/bill/119/hr/1', api, {});
    expect(res.data).toEqual({ ok: true });
    expect(lastRequest().url).toBe('http://api.test/api/cg/bill/119/hr/1');
    expect(lastRequest().headers.get('Cache-Control')).toBeNull();
    expect(lastRequest().headers.get('X-Congress-Client')).toBeNull();
  });

  it('sends Cache-Control: no-cache on a forced refetch', async () => {
    const m = load();
    m.setApiOrigin('http://api.test');
    await m.apiBaseQuery('/api/cg')('/x', { ...api, forced: true }, {});
    expect(lastRequest().headers.get('Cache-Control')).toBe('no-cache');
  });

  it('sends X-Congress-Client only once it is set, and keeps it when later calls omit it', async () => {
    const m = load();
    m.setApiOrigin('http://api.test');
    const q = m.apiBaseQuery('/api');
    await q('/a', api, {});
    expect(lastRequest().headers.get('X-Congress-Client')).toBeNull();
    m.setApiOrigin('http://api.test', 'mobile/1.0.0');
    await q('/a', api, {});
    expect(lastRequest().headers.get('X-Congress-Client')).toBe('mobile/1.0.0');
    m.setApiOrigin('http://api.test');
    await q('/a', api, {});
    expect(lastRequest().headers.get('X-Congress-Client')).toBe('mobile/1.0.0');
  });

  it('follows the origin per request and reuses one query per base', async () => {
    const m = load();
    const q = m.apiBaseQuery('/api');
    m.setApiOrigin('http://one.test');
    await q('/a', api, {});
    await q('/b', api, {});
    expect(lastRequest().url).toBe('http://one.test/api/b');
    m.setApiOrigin('http://two.test');
    await q('/a', api, {});
    expect(lastRequest().url).toBe('http://two.test/api/a');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('reports a failed response as an error', async () => {
    const m = load();
    m.setApiOrigin('http://api.test');
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'nope' }), { status: 404, headers: { 'Content-Type': 'application/json' } }));
    const res = await m.apiBaseQuery('/api')('/a', api, {});
    expect(res.error).toMatchObject({ status: 404, data: { error: 'nope' } });
  });
});

describe('fetchServerConfig', () => {
  function reply(body: BodyInit | null, init: ResponseInit) {
    fetchMock.mockResolvedValueOnce(new Response(body, init));
  }

  it('reads demoKey and sends Accept', async () => {
    const m = load();
    m.setApiOrigin('http://api.test/');
    reply(JSON.stringify({ demoKey: true }), { status: 200 });
    await expect(m.fetchServerConfig()).resolves.toEqual({ demoKey: true });
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://api.test/api/config');
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.headers).toEqual({ Accept: 'application/json' });
    expect(init?.signal).toBeUndefined();
  });

  it('adds the client id and passes the abort signal', async () => {
    const m = load();
    m.setApiOrigin('http://api.test', 'mobile/2.0.0');
    reply(JSON.stringify({ demoKey: false }), { status: 200 });
    const ac = new AbortController();
    await expect(m.fetchServerConfig({ signal: ac.signal })).resolves.toEqual({ demoKey: false });
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.headers).toEqual({ Accept: 'application/json', 'X-Congress-Client': 'mobile/2.0.0' });
    expect(init?.signal).toBe(ac.signal);
  });

  it.each([
    ['missing', {}, false],
    ['null body', null, false],
    ['a string body', 'x', false],
    ['truthy non-boolean', { demoKey: 1 }, true],
    ['falsy', { demoKey: 0 }, false],
  ])('coerces demoKey: %s', async (_name, body, want) => {
    const m = load();
    m.setApiOrigin('http://api.test');
    reply(JSON.stringify(body), { status: 200 });
    await expect(m.fetchServerConfig()).resolves.toEqual({ demoKey: want });
  });

  it('treats an unparseable 200 body as demoKey false', async () => {
    const m = load();
    m.setApiOrigin('http://api.test');
    reply('<html>', { status: 200 });
    await expect(m.fetchServerConfig()).resolves.toEqual({ demoKey: false });
  });

  it('throws with the error from a JSON body', async () => {
    const m = load();
    m.setApiOrigin('http://api.test');
    reply(JSON.stringify({ error: 'Rate limit hit' }), { status: 429 });
    await expect(m.fetchServerConfig()).rejects.toThrow('GET /api/config: 429 Rate limit hit');
  });

  it.each([
    ['non-JSON body', '<html>bad gateway</html>'],
    ['JSON without error', JSON.stringify({ other: 1 })],
    ['JSON null', 'null'],
  ])('falls back to the status text: %s', async (_name, text) => {
    const m = load();
    m.setApiOrigin('http://api.test');
    reply(text, { status: 502, statusText: 'Bad Gateway' });
    await expect(m.fetchServerConfig()).rejects.toThrow('GET /api/config: 502 Bad Gateway');
  });
});

describe('emptyApi', () => {
  it('is a createApi with the congressApi reducer path', () => {
    expect(load().emptyApi.reducerPath).toBe('congressApi');
  });
});
