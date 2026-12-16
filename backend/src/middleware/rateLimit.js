/**
 * In-memory sliding-window API rate limiter middleware.
 * Protects login/register endpoints against brute-force attempts and throttles
 * expensive AI and network-probe operations without external dependencies.
 */

export function createRateLimiter({
  windowMs = 15 * 60 * 1000,
  max = 10,
  keyGenerator = (req) => req.ip || req.socket?.remoteAddress || 'unknown',
  message = 'Too many requests. Please try again later.',
  skipSuccessfulRequests = false,
} = {}) {
  const store = new Map();

  // Periodic cleanup of expired buckets (.unref() keeps test/CLI shutdown instant)
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [k, entry] of store.entries()) {
      if (entry.resetAt <= now) {
        store.delete(k);
      }
    }
  }, Math.max(30000, windowMs));
  cleanupTimer.unref?.();

  return function rateLimitMiddleware(req, res, next) {
    const now = Date.now();
    const key = String(keyGenerator(req));
    let entry = store.get(key);

    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      store.set(key, entry);
    }

    if (entry.count >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', '0');
      return res.status(429).json({ error: message, retryAfterSeconds: retryAfterSec });
    }

    entry.count += 1;
    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, max - entry.count)));

    if (skipSuccessfulRequests) {
      res.on('finish', () => {
        if (res.statusCode < 400) {
          store.delete(key);
        }
      });
    }

    next();
  };
}
