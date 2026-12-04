import { createCipheriv, createDecipheriv, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';
import { chatLimiter } from './chat-limit.js';
import { publicMessage, publicPoll } from './chat-response.js';

const upstream = 'https://nerolac-chatbot.onrender.com';
const cookieName = '__Host-nerolac-chat';
const sessionLifetime = 8 * 60 * 60;
const maxBodyBytes = 16 * 1024;
const maxUpstreamBytes = 512 * 1024;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const methods = { session: 'POST', message: 'POST', messages: 'GET', health: 'GET' };

function configure(env) {
  const apiKey = env.NEROLAC_CHAT_API_KEY?.trim();
  const secret = env.NEROLAC_CHAT_SESSION_SECRET?.trim();
  const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  const budget = Number(env.NEROLAC_CHAT_DAILY_SEND_LIMIT ?? '100');
  if (!apiKey || !/^[0-9a-f]{64}$/i.test(secret ?? '') || !token ||
      !Number.isSafeInteger(budget) || budget < 1 || budget > 10000) return null;

  const redis = new URL(env.UPSTASH_REDIS_REST_URL);
  if (redis.protocol !== 'https:' || !redis.hostname.endsWith('.upstash.io') ||
      redis.port || redis.username || redis.password || redis.pathname !== '/' || redis.search || redis.hash) return null;
  const origins = new Set((env.NEROLAC_CHAT_ALLOWED_ORIGINS ?? '').split(',').map(value => value.trim()).filter(Boolean));
  for (const host of [env.VERCEL_URL, env.VERCEL_BRANCH_URL,
    env.VERCEL_ENV === 'production' ? env.VERCEL_PROJECT_PRODUCTION_URL : undefined]) {
    if (host) origins.add(`https://${host}`);
  }
  return { apiKey, key: Buffer.from(secret, 'hex'), redisUrl: redis.href, redisToken: token, origins, budget };
}

function sameOrigin(req, origin, origins) {
  const { headers } = req;
  return origins.has(origin) && (!headers.origin || headers.origin === origin) &&
    (!headers['sec-fetch-site'] || headers['sec-fetch-site'] === 'same-origin') &&
    headers['x-nerolac-chat'] === '1' &&
    (req.method !== 'POST' || headers.origin === origin);
}

function readSession(cookie, key, origin) {
  const value = cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);
  if (!value || !/^[A-Za-z0-9_-]{95,125}$/.test(value)) return null;
  try {
    const bytes = Buffer.from(value, 'base64url');
    const cipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
    cipher.setAAD(Buffer.from(origin));
    cipher.setAuthTag(bytes.subarray(12, 28));
    const plain = Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString();
    const [sender, expiry] = plain.split('.');
    return uuid.test(sender) && Number(expiry) > Date.now() ? sender : null;
  } catch {
    return null;
  }
}

function issueSession(res, key, origin) {
  const sender = randomUUID();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(origin));
  const encrypted = Buffer.concat([cipher.update(`${sender}.${Date.now() + sessionLifetime * 1000}`), cipher.final()]);
  const value = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
  res.setHeader('Set-Cookie', `${cookieName}=${value}; Path=/; Max-Age=${sessionLifetime}; HttpOnly; Secure; SameSite=Strict`);
  return sender;
}

function sessionTag(key, origin, sender) {
  return createHmac('sha256', key).update(`chat-tag\0${origin}\0${sender}`).digest('base64url');
}

function validTag(tag, expected) {
  return typeof tag === 'string' && /^[A-Za-z0-9_-]{43}$/.test(tag) &&
    timingSafeEqual(Buffer.from(tag), Buffer.from(expected));
}

function readBody(req, limit) {
  // Pause on overflow so the handler can send 413 without destroying the response socket.
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    const timer = setTimeout(() => finish(new RequestError(408, 'invalid_request')), 5000);
    function finish(error) {
      clearTimeout(timer);
      req.off('data', onData);
      req.off('end', onEnd);
      req.off('error', onError);
      req.off('aborted', onError);
      if (error) {
        req.pause();
        reject(error);
      } else {
        resolve(Buffer.concat(chunks).toString('utf8'));
      }
    }
    function onData(chunk) {
      size += chunk.length;
      if (size > limit) finish(new RequestError(413, 'message_size'));
      else chunks.push(chunk);
    }
    function onEnd() { finish(); }
    function onError() { finish(new RequestError(400, 'invalid_request')); }
    req.on('data', onData);
    req.once('end', onEnd);
    req.once('error', onError);
    req.once('aborted', onError);
  });
}

class RequestError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

async function readMessage(req) {
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json' ||
      (req.headers['content-encoding'] && req.headers['content-encoding'] !== 'identity')) {
    throw new RequestError(415, 'invalid_request');
  }
  if (Number(req.headers['content-length']) > maxBodyBytes) throw new RequestError(413, 'message_size');
  const raw = await readBody(req, maxBodyBytes);
  let body;
  try { body = JSON.parse(raw); } catch { throw new RequestError(400, 'invalid_request'); }
  if (!body || typeof body.message !== 'string' || Object.keys(body).length !== 1) {
    throw new RequestError(400, 'invalid_request');
  }
  const message = body.message.trim();
  if (!message || [...body.message].length > 2000) throw new RequestError(422, 'message_size');
  return message;
}

function readCursor(action, url) {
  const params = [...url.searchParams];
  if (!params.length && !url.search) return 0;
  const [[name, value] = []] = params;
  if (action !== 'messages' || params.length !== 1 || name !== 'after_id' ||
      !/^\d{1,16}$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new RequestError(400, 'invalid_request');
  }
  return Number(value);
}

async function readUpstreamJson(response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Missing response body');
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxUpstreamBytes) throw new Error('Response too large');
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } finally {
    void reader.cancel().catch(() => {});
  }
}

export function chatRoute(action, { env = process.env, fetchImpl = fetch } = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    let config;
    const send = (status, data) => {
      const body = JSON.stringify(data);
      // Never reflect credentials even if the upstream accidentally embeds one in a display field.
      if (status === 200 && config && body.includes(JSON.stringify(config.apiKey).slice(1, -1))) {
        res.statusCode = 502;
        res.end('{"error":"upstream_unavailable"}');
        return;
      }
      res.statusCode = status;
      res.end(body);
    };
    const fail = (status, error) => send(status, { error });
    try {
      if (req.method !== methods[action]) {
        res.setHeader('Allow', methods[action]);
        return fail(405, 'method');
      }
      try { config = configure(env); } catch { return fail(503, 'chat_unavailable'); }
      if (!config) return fail(503, 'chat_unavailable');

      const origin = `https://${req.headers.host}`;
      if (!sameOrigin(req, origin, config.origins)) return fail(403, 'forbidden');
      if (req.url.length > 1024) return fail(414, 'invalid_request');
      const url = new URL(req.url, origin);
      const cursor = readCursor(action, url);
      const sender = readSession(req.headers.cookie, config.key, origin);
      if (action === 'message' || action === 'messages') {
        if (!sender || !validTag(req.headers['x-nerolac-session'], sessionTag(config.key, origin, sender))) {
          return fail(409, 'session_changed');
        }
      }
      if (action !== 'message' && (Number(req.headers['content-length']) > 0 || req.headers['transfer-encoding'])) {
        return fail(400, 'invalid_request');
      }
      const message = action === 'message' ? await readMessage(req) : undefined;

      // Vercel sets this header at its edge. Never use caller-supplied X-Forwarded-For.
      const ip = req.headers['x-vercel-forwarded-for'];
      if (typeof ip !== 'string' || !isIP(ip)) return fail(503, 'chat_unavailable');
      let admission;
      try {
        admission = await chatLimiter({ ...config, fetchImpl })(action, ip, sender);
      } catch {
        return fail(503, 'chat_unavailable');
      }
      if (admission.result === -1) return fail(409, 'message_pending');
      if (admission.result > 0) {
        res.setHeader('Retry-After', String(admission.result));
        return fail(429, 'rate_limited');
      }
      if (action === 'session') {
        const id = sender ?? issueSession(res, config.key, origin);
        return send(200, { session: sessionTag(config.key, origin, id) });
      }

      const path = action === 'health' ? '/health' : '/webhook/web';
      const target = new URL(path, upstream);
      if (action === 'messages') {
        target.pathname += '/messages';
        target.search = new URLSearchParams({ sender_id: sender, after_id: String(cursor), include_bot: 'false' });
      }
      const signal = AbortSignal.timeout(action === 'message' ? 90000 : action === 'messages' ? 20000 : 10000);
      const release = async () => { await admission.release?.().catch(() => {}); };
      try {
        const response = await fetchImpl(target, {
          method: methods[action],
          headers: { 'X-API-Key': config.apiKey, ...(message ? { 'Content-Type': 'application/json' } : {}) },
          body: message ? JSON.stringify({ sender_id: sender, message }) : undefined,
          redirect: 'error',
          signal,
        });
        if (!response.ok) void response.body?.cancel().catch(() => {});
        if ([401, 403].includes(response.status)) {
          await release();
          return fail(502, 'upstream_auth');
        }
        if ([400, 422].includes(response.status)) {
          await release();
          return fail(422, 'invalid_message');
        }
        if (response.status === 429) {
          await release();
          return fail(429, 'upstream_quota');
        }
        if (!response.ok) return fail(502, 'upstream_unavailable');
        const payload = await readUpstreamJson(response);
        if (action === 'health') return payload?.status === 'ok'
          ? send(200, { status: 'ok' })
          : fail(502, 'upstream_unavailable');
        if (action === 'messages') return send(200, publicPoll(payload, sender, cursor));
        const result = publicMessage(payload);
        if (payload.error) {
          const quota = typeof payload.error === 'string' &&
            /\b(quota|rate.limit|resource.exhausted|429)\b/i.test(payload.error);
          if (quota) await release();
          return fail(quota ? 429 : 502, quota ? 'upstream_quota' : 'upstream_unavailable');
        }
        await release();
        return send(200, result);
      } catch {
        return fail(signal.aborted ? 504 : 502, signal.aborted ? 'timeout' : 'upstream_unavailable');
      }
    } catch (error) {
      if (error instanceof RequestError) return fail(error.status, error.code);
      return fail(503, 'chat_unavailable');
    }
  };
}
