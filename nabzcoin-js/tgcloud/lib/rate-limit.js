import { cache, EndpointError } from 'sdk';

export async function enforceRateLimit(scope, userId, limit, windowSeconds = 60) {
  const name = String(scope ?? '').trim().toLowerCase();
  const id = Number(userId);
  const maximum = Number(limit);
  const window = Number(windowSeconds);
  if (!/^[a-z0-9_-]{1,40}$/.test(name) || !Number.isSafeInteger(id) || id <= 0
    || !Number.isInteger(maximum) || maximum < 1
    || !Number.isInteger(window) || window < 1 || window > 86_400) {
    throw new TypeError('پارامتر محدودیت درخواست معتبر نیست.');
  }
  const count = await cache.incr('rate:' + name + ':' + id, 1, { ttl: window });
  if (count > maximum) {
    throw new EndpointError('تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.');
  }
  return { count, limit: maximum, windowSeconds: window };
}
