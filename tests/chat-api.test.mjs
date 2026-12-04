import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { test } from 'node:test';
import { chatRoute } from '../server/chat.js';

const origin = 'https://preview.example';
const env = {
  NEROLAC_CHAT_API_KEY: randomBytes(32).toString('hex'),
  NEROLAC_CHAT_SESSION_SECRET: randomBytes(32).toString('hex'),
  NEROLAC_CHAT_ALLOWED_ORIGINS: origin,
  UPSTASH_REDIS_REST_URL: 'https://example.upstash.io',
  UPSTASH_REDIS_REST_TOKEN: randomBytes(32).toString('hex'),
};
const bot = (fields = {}) => ({
  reply: 'বাংলা and Banglish', conversation_id: 42, status: 'open', language: 'bn',
  human_takeover: false, bot_suppressed: false, escalated: false, ...fields,
});
const json = (data, status = 200) => Response.json(data, { status });

function harness(upstream, limiter = () => json({ result: 0 }), config = env) {
  const calls = [];
  const fetchImpl = async (target, options) => {
    const url = new URL(target);
    if (url.hostname.endsWith('.upstash.io')) return limiter(JSON.parse(options.body));
    calls.push({ url, options });
    return upstream(url, options);
  };
  async function call(action, { method = action === 'messages' || action === 'health' ? 'GET' : 'POST',
    suffix = '', cookie, session, body, headers = {} } = {}) {
    const raw = typeof body === 'string' ? body : body === undefined ? undefined : JSON.stringify(body);
    const request = Object.assign(Readable.from(raw === undefined ? [] : [Buffer.from(raw)]), {
      method, url: `/api/chat/${action}${suffix}`,
      headers: {
        host: 'preview.example', ...(method === 'POST' ? { origin } : {}),
        'sec-fetch-site': 'same-origin', 'x-nerolac-chat': '1', 'x-vercel-forwarded-for': '192.0.2.10',
        ...(raw === undefined ? {} : { 'content-type': 'application/json' }),
        ...(cookie ? { cookie } : {}), ...(session ? { 'x-nerolac-session': session } : {}), ...headers,
      },
    });
    const result = { headers: {} };
    const response = {
      setHeader(name, value) { result.headers[name] = value; },
      end(data) { result.data = JSON.parse(data); result.status = this.statusCode; },
    };
    await chatRoute(action, { env: config, fetchImpl })(request, response);
    assert.match(result.headers['Cache-Control'], /no-store/);
    return result;
  }
  async function createSession() {
    const result = await call('session');
    assert.equal(result.status, 200);
    assert.match(result.headers['Set-Cookie'], /^__Host-nerolac-chat=.*; Path=\/; Max-Age=28800; HttpOnly; Secure; SameSite=Strict$/);
    return { session: result.data.session, cookie: result.headers['Set-Cookie'].split(';')[0] };
  }
  return { calls, call, createSession };
}

test('the proxy uses fixed paths and isolates distinct sessions and cursors', async () => {
  const h = harness(url => url.pathname.endsWith('/messages')
    ? json({ messages: [
      { id: 7, role: 'agent', message: 'Old response' },
      { id: 8, role: 'assistant', message: 'Bot response' },
      { id: 9, role: 'agent', message: 'Agent response' },
      { id: 9, role: 'agent', message: 'Agent response' },
    ] })
    : json(bot({ tool_calls: [{ private: 'diagnostics' }], retrieved: ['internal'], product_ids: ['internal'],
      ui: { quick_replies: [{ label: 'Consultation', value: 'consultation' }], secret: 'internal' } })));
  const a = await h.createSession();
  const b = await h.createSession();
  assert.notEqual(a.session, b.session);
  assert.equal((await h.call('session', { cookie: a.cookie })).data.session, a.session);
  const result = await h.call('message', { ...a, body: { message: 'বাংলা and Banglish' } });
  assert.deepEqual(result.data, {
    reply: 'বাংলা and Banglish', ui: { quickReplies: [{ label: 'Consultation', value: 'consultation' }], options: [], prompt: '', dealers: [] },
    humanTakeover: false, botSuppressed: false, escalated: false, resolved: false,
  });
  await h.call('message', { ...b, body: { message: 'Hello' } });
  const aId = JSON.parse(h.calls[0].options.body).sender_id;
  const bId = JSON.parse(h.calls[1].options.body).sender_id;
  assert.notEqual(aId, bId);
  assert.equal(h.calls[0].url.href, 'https://nerolac-chatbot.onrender.com/webhook/web');
  assert.equal(h.calls[0].options.headers['X-API-Key'] === env.NEROLAC_CHAT_API_KEY, true);
  assert.equal(a.cookie.includes(aId), false);
  assert.equal((await h.call('messages', { ...a, session: b.session })).status, 409);
  const tampered = a.cookie.replace(/=(.)/, (_, first) => `=${first === 'A' ? 'B' : 'A'}`);
  assert.equal((await h.call('messages', { ...a, cookie: tampered })).status, 409);
  const poll = await h.call('messages', { ...a, suffix: '?after_id=7' });
  assert.deepEqual(poll.data, { cursor: 9, messages: [{ id: 9, message: 'Agent response' }], resolved: false });
  assert.equal(h.calls[2].url.searchParams.get('sender_id'), aId);
  assert.equal(h.calls[2].url.searchParams.get('include_bot'), 'false');
  assert.equal(h.calls[2].url.searchParams.get('after_id'), '7');
  assert.equal(h.calls.length, 3);
});

test('invalid methods, origin, parameter injection, malformed JSON and oversized bodies are rejected before upstream', async () => {
  const h = harness(() => json(bot()));
  const session = await h.createSession();
  assert.equal((await h.call('message', { method: 'OPTIONS' })).status, 405);
  for (const headers of [
    { origin: 'https://other.example' }, { 'sec-fetch-site': 'same-site' }, { 'x-nerolac-chat': '' }, { origin: undefined },
  ]) assert.equal((await h.call('message', { ...session, headers, body: { message: 'hello' } })).status, 403);
  for (const suffix of ['?sender_id=someone-else', '?include_bot=true', '?after_id=1&after_id=2', '?after_id=-1', '?after_id=9007199254740992']) {
    assert.equal((await h.call('messages', { ...session, suffix })).status, 400);
  }
  for (const body of ['{', { message: 'hello', sender_id: 'someone-else' }, { message: 4 }]) {
    assert.equal((await h.call('message', { ...session, body })).status, 400);
  }
  assert.equal((await h.call('message', { ...session, body: { message: ' ' } })).status, 422);
  assert.equal((await h.call('message', { ...session, body: { message: 'a'.repeat(2001) } })).status, 422);
  assert.equal((await h.call('message', { ...session, body: { message: 'a'.repeat(17000) } })).status, 413);
  assert.equal((await h.call('message', { ...session, body: { message: 'a' }, headers: { 'content-type': 'text/plain' } })).status, 415);
  assert.equal(h.calls.length, 0);
});

test('missing credentials and unavailable shared limiter fail closed; quota and lock stop forwarding', async () => {
  for (const name of ['NEROLAC_CHAT_API_KEY', 'NEROLAC_CHAT_SESSION_SECRET', 'UPSTASH_REDIS_REST_TOKEN', 'UPSTASH_REDIS_REST_URL']) {
    const h = harness(() => json(bot()), undefined, { ...env, [name]: '' });
    assert.deepEqual((await h.call('session')).data, { error: 'chat_unavailable' });
    assert.equal(h.calls.length, 0);
  }
  const unavailable = harness(() => json(bot()), () => json({ result: null }, 503));
  assert.equal((await unavailable.call('session')).status, 503);
  for (const [result, status, code] of [[45, 429, 'rate_limited'], [-1, 409, 'message_pending']]) {
    const h = harness(() => json(bot()), command => {
      assert.equal(command[0], 'EVAL');
      const send = command.some(value => value.includes('nerolac:chat:v1:send:budget'));
      return json({ result: send ? result : 0 });
    });
    const session = await h.createSession();
    const response = await h.call('message', { ...session, body: { message: 'hello' } });
    assert.equal(response.status, status);
    assert.equal(response.data.error, code);
    if (status === 429) assert.equal(response.headers['Retry-After'], '45');
    assert.equal(h.calls.length, 0);
  }
});

test('upstream failures are sanitized, null replies are supported, and invalid poll senders fail closed', async () => {
  for (const [status, code] of [[401, 'upstream_auth'], [422, 'invalid_message'], [429, 'upstream_quota'], [500, 'upstream_unavailable']]) {
    const h = harness(() => json({ detail: 'Internal trace', key: env.NEROLAC_CHAT_API_KEY }, status));
    const session = await h.createSession();
    assert.deepEqual((await h.call('message', { ...session, body: { message: 'hello' } })).data, { error: code });
    assert.equal(h.calls.length, 1);
  }
  const h = harness(url => url.pathname === '/health' ? json({ status: 'ok', private: 'internal' })
    : url.pathname.endsWith('/messages') ? json([{ id: 1, sender_id: 'unexpected', role: 'agent', message: 'private' }])
    : json(bot({ reply: null, human_takeover: true, bot_suppressed: true, escalated: true })));
  assert.deepEqual((await h.call('health')).data, { status: 'ok' });
  const session = await h.createSession();
  assert.equal((await h.call('messages', session)).status, 502);
  assert.deepEqual((await h.call('message', { ...session, body: { message: 'hello' } })).data,
    { reply: null, ui: null, humanTakeover: true, botSuppressed: true, escalated: true, resolved: false });
});

test('the reply adapter projects consultation and estimate fields and drops unsafe swatch values', async () => {
  const h = harness(() => json(bot({ ui: {
    consultation: { prompt: 'Area?', options: [{ label: 'A room', value: 'room' }], input: { type: 'number', min: 1, unit: 'sq ft' } },
    summary: { shades: [{ name: 'Ivory', hex: '#fff4dc' }, { name: 'Other', hex: 'url(unsafe)' }],
      products: [{ name: 'Emulsion', litres: 5, pack_sizes: [{ size_l: 5, count: 1 }] }],
      estimated_cost_bdt: 2500, assumptions: ['Two coats'] },
    dealers: [{ name: 'Nerolac dealer', phone: '+880 123456789' }],
  } })));
  const session = await h.createSession();
  const { data } = await h.call('message', { ...session, body: { message: 'hello' } });
  assert.equal(data.ui.options[0].value, 'room');
  assert.equal(data.ui.numeric.min, 1);
  assert.equal(data.ui.summary.shades[0].hex, '#fff4dc');
  assert.equal(data.ui.summary.shades[1].hex, undefined);
  assert.equal(data.ui.summary.products[0].packs[0].size, 5);
  assert.equal(data.ui.summary.costBdt, 2500);
  assert.equal(data.ui.dealers[0].name, 'Nerolac dealer');
});
