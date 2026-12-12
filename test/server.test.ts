import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleMcp, ALL_TOOLS } from '../src/server.ts';
import { normalizeHostId, authHeader } from '../src/webmaster.ts';

type Call = { method: string; url: URL; auth: string | null; body?: string };

function fakeWm(routes: Record<string, (c: Call) => Response>) {
  const calls: Call[] = [];
  const impl: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const c = { method: init?.method ?? 'GET', url, auth: new Headers(init?.headers).get('authorization'), body: typeof init?.body === 'string' ? init.body : undefined };
    calls.push(c);
    const h = routes[`${c.method} ${url.pathname}`];
    return h ? h(c) : new Response('{"error_code":"NOPE"}', { status: 404 });
  };
  return { impl, calls };
}

let n = 0;
function rpc(method: string, params: unknown, token = `tok-${++n}`): Request {
  return new Request('http://x/mcp', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'x-yandex-oauth-token': token },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
}
const call = (name: string, args: unknown, token?: string) => rpc('tools/call', { name, arguments: args }, token);

test('normalizeHostId accepts id, URL and domain', () => {
  assert.equal(normalizeHostId('https:Example.com:443'), 'https:example.com:443');
  assert.equal(normalizeHostId('https://Example.com/path'), 'https:example.com:443');
  assert.equal(normalizeHostId('http://example.com'), 'http:example.com:80');
  assert.equal(normalizeHostId('example.com'), 'https:example.com:443');
  assert.throws(() => normalizeHostId('???'));
});

test('authHeader adds or normalizes OAuth scheme', () => {
  assert.equal(authHeader('y0_abc'), 'OAuth y0_abc');
  assert.equal(authHeader('Bearer y0_abc'), 'OAuth y0_abc');
  assert.equal(authHeader('OAuth y0_abc'), 'OAuth y0_abc');
});

test('initialize is stateless JSON', async () => {
  const res = await handleMcp(rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } }));
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('mcp-session-id'), null);
  assert.equal((await res.json()).result.serverInfo.name, 'yandex-webmaster');
});

test('tools/list exposes every tool, unique names, destructive flags', async () => {
  const body = await (await handleMcp(rpc('tools/list', {}))).json();
  const tools = body.result.tools as Array<{ name: string; annotations: Record<string, boolean> }>;
  assert.equal(tools.length, ALL_TOOLS.length);
  assert.equal(new Set(tools.map((t) => t.name)).size, tools.length);
  assert.equal(tools.find((t) => t.name === 'webmaster_site_delete')!.annotations.destructiveHint, true);
  assert.equal(tools.find((t) => t.name === 'webmaster_sites_list')!.annotations.readOnlyHint, true);
});

test('missing token → 401 with explanation', async () => {
  const res = await handleMcp(new Request('http://x/mcp', { method: 'POST', body: '{}' }));
  assert.equal(res.status, 401);
  assert.match((await res.json()).error.message, /X-Yandex-Oauth-Token/);
});

test('host tools resolve user id, encode host id, send OAuth header, cache user id', async () => {
  const f = fakeWm({
    'GET /v4/user': () => Response.json({ user_id: 777 }),
    'GET /v4/user/777/hosts/https%3Aexample.com%3A443/summary': () => Response.json({ sqi: 10 }),
  });
  const r1 = await (await handleMcp(call('webmaster_site_summary', { host: 'https://example.com/' }, 'same'), f.impl)).json();
  assert.equal(r1.result.isError, undefined);
  assert.match(r1.result.content[0].text, /"sqi": 10/);
  await handleMcp(call('webmaster_site_summary', { host: 'example.com' }, 'same'), f.impl);
  assert.equal(f.calls.filter((c) => c.url.pathname === '/v4/user').length, 1);
  assert.equal(f.calls[0].auth, 'OAuth same');
});

test('popular queries pass repeated indicators and order_by', async () => {
  const f = fakeWm({
    'GET /v4/user': () => Response.json({ user_id: 1 }),
    'GET /v4/user/1/hosts/https%3Aa.ru%3A443/search-queries/popular': () => Response.json({ queries: [] }),
  });
  await handleMcp(call('webmaster_popular_queries', { host: 'a.ru', order_by: 'TOTAL_CLICKS', indicators: ['TOTAL_SHOWS', 'TOTAL_CLICKS'] }), f.impl);
  const c = f.calls.find((x) => x.url.pathname.endsWith('/popular'))!;
  assert.deepEqual(c.url.searchParams.getAll('query_indicator'), ['TOTAL_SHOWS', 'TOTAL_CLICKS']);
  assert.equal(c.url.searchParams.get('order_by'), 'TOTAL_CLICKS');
});

test('POST tools send JSON bodies', async () => {
  const f = fakeWm({
    'GET /v4/user': () => Response.json({ user_id: 1 }),
    'POST /v4/user/1/hosts': () => Response.json({ host_id: 'https:b.ru:443' }),
    'POST /v4/user/1/hosts/https%3Ab.ru%3A443/recrawl/queue': () => Response.json({ task_id: 't1', quota_remainder: 9 }),
  });
  await handleMcp(call('webmaster_site_add', { url: 'https://b.ru' }), f.impl);
  assert.equal(f.calls.find((c) => c.method === 'POST' && c.url.pathname === '/v4/user/1/hosts')!.body, '{"host_url":"https://b.ru"}');
  await handleMcp(call('webmaster_recrawl_url', { host: 'b.ru', url: 'https://b.ru/x' }), f.impl);
  assert.equal(f.calls.at(-1)!.body, '{"url":"https://b.ru/x"}');
});

test('API errors become actionable agent text', async () => {
  const f = fakeWm({
    'GET /v4/user': () => Response.json({ user_id: 1 }),
    'GET /v4/user/1/hosts/https%3Aa.ru%3A443/summary': () => new Response('{"error_code":"HOST_NOT_VERIFIED","error_message":"x"}', { status: 404 }),
  });
  const body = await (await handleMcp(call('webmaster_site_summary', { host: 'a.ru' }), f.impl)).json();
  assert.equal(body.result.isError, true);
  assert.match(body.result.content[0].text, /не подтверждены/);
});

test('401 from Yandex explains the token problem', async () => {
  const f = fakeWm({ 'GET /v4/user': () => new Response('{"error_code":"INVALID_OAUTH_TOKEN"}', { status: 401 }) });
  const body = await (await handleMcp(call('webmaster_sites_list', {}), f.impl)).json();
  assert.match(body.result.content[0].text, /токен не принят/);
});

test('403 INVALID_OAUTH_TOKEN is reported as a bad token, not missing rights', async () => {
  const f = fakeWm({ 'GET /v4/user': () => new Response('{"error_code":"INVALID_OAUTH_TOKEN"}', { status: 403 }) });
  const body = await (await handleMcp(call('webmaster_sites_list', {}), f.impl)).json();
  assert.match(body.result.content[0].text, /токен не принят/);
});

test('Authorization: Bearer token (router OAuth) is accepted and sent as OAuth', async () => {
  const f = fakeWm({ 'GET /v4/user': () => Response.json({ user_id: 5 }), 'GET /v4/user/5/hosts': () => Response.json({ hosts: [] }) });
  const req = new Request('http://x/mcp', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: 'Bearer y0_router' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'webmaster_sites_list', arguments: {} } }) });
  const body = await (await handleMcp(req, f.impl)).json();
  assert.equal(body.result.isError, undefined);
  assert.equal(f.calls[0].auth, 'OAuth y0_router');
});
