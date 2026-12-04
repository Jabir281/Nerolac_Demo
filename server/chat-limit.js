import { createHash, randomUUID } from 'node:crypto';

const consume = `
local count = tonumber(ARGV[1])
if #KEYS > count and redis.call('EXISTS', KEYS[#KEYS]) == 1 then
  return -1
end
local retry = 0
for i = 1, count do
  local used = tonumber(redis.call('GET', KEYS[i]) or '0')
  if used >= tonumber(ARGV[i * 2]) then
    retry = math.max(retry, redis.call('TTL', KEYS[i]), 1)
  end
end
if retry > 0 then return retry end
for i = 1, count do
  if redis.call('INCR', KEYS[i]) == 1 then
    redis.call('EXPIRE', KEYS[i], ARGV[i * 2 + 1])
  end
end
if #KEYS > count then
  redis.call('SET', KEYS[#KEYS], ARGV[#ARGV], 'EX', 110)
end
return 0
`;
const unlock = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0
`;

export function chatLimiter({ redisUrl, redisToken, budget, fetchImpl }) {
  async function evaluate(script, keys, args) {
    const response = await fetchImpl(redisUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${redisToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['EVAL', script, String(keys.length), ...keys, ...args.map(String)]),
      redirect: 'error',
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error('Limiter unavailable');
    const { result } = await response.json();
    if (!Number.isSafeInteger(result)) throw new Error('Invalid limiter response');
    return result;
  }

  return async (action, ip, sender) => {
    const network = createHash('sha256').update(ip).digest('hex');
    const prefix = 'nerolac:chat:v1';
    const limits = {
      session: [[`session:ip:${network}`, 15, 600], ['session:global', 200, 60]],
      message: [[`send:ip:${network}`, 15, 600], [`send:id:${sender}`, 8, 60], ['send:budget', budget, 86400]],
      messages: [[`poll:ip:${network}`, 80, 60], [`poll:id:${sender}`, 15, 60], ['poll:global', 300, 60]],
      health: [[`health:ip:${network}`, 6, 60], ['health:global', 60, 60]],
    }[action];
    const keys = limits.map(([key]) => `${prefix}:${key}`);
    const args = [limits.length, ...limits.flatMap(([, max, seconds]) => [max, seconds])];
    const lock = action === 'message' ? `${prefix}:lock:${sender}` : null;
    const owner = lock ? randomUUID() : null;
    if (lock) {
      keys.push(lock);
      args.push(owner);
    }
    const result = await evaluate(consume, keys, args);
    if (result < -1) throw new Error('Invalid limiter result');
    return { result, release: lock ? () => evaluate(unlock, [lock], [owner]) : undefined };
  };
}
