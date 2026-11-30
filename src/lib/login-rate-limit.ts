import { getCache } from "@vercel/functions";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export interface RateLimitDecision extends RateLimitResult {
  /** Entry to persist. Null when the stored entry should stay unchanged. */
  next: RateLimitEntry | null;
}

/**
 * Same window as the in-process limiter: `maxAttempts` failures are allowed,
 * and the next check is rejected until `resetAt`. An expired entry starts a new window.
 */
export function advanceLoginRateLimit(
  entry: RateLimitEntry | null,
  now: number,
  maxAttempts: number,
  windowMs: number,
  increment: boolean
): RateLimitDecision {
  const active = entry && now <= entry.resetAt ? entry : null;
  if (!active) {
    if (!increment) {
      return {
        allowed: true,
        remaining: maxAttempts,
        retryAfterSec: 0,
        next: null,
      };
    }
    return {
      allowed: true,
      remaining: Math.max(0, maxAttempts - 1),
      retryAfterSec: 0,
      next: { count: 1, resetAt: now + windowMs },
    };
  }

  if (active.count >= maxAttempts) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((active.resetAt - now) / 1000)),
      next: null,
    };
  }

  if (!increment) {
    return {
      allowed: true,
      remaining: Math.max(0, maxAttempts - active.count),
      retryAfterSec: 0,
      next: null,
    };
  }

  const count = active.count + 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - count),
    retryAfterSec: 0,
    next: { count, resetAt: active.resetAt },
  };
}

export function strictestRateLimit(
  left: RateLimitResult,
  right: RateLimitResult
): RateLimitResult {
  if (!left.allowed || !right.allowed) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(
        left.allowed ? 0 : left.retryAfterSec,
        right.allowed ? 0 : right.retryAfterSec
      ),
    };
  }
  return {
    allowed: true,
    remaining: Math.min(left.remaining, right.remaining),
    retryAfterSec: 0,
  };
}

/**
 * Cross-instance login counter. Vercel injects a regional Runtime Cache into
 * the request context; without that (local dev, tests) this stays a no-op so
 * the existing Mongo/memory limiter is unchanged.
 * Cache errors fail open. The passcode is never part of the key or the value.
 */
export async function checkSharedLoginRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number,
  increment: boolean
): Promise<RateLimitResult> {
  if (!process.env.VERCEL) {
    return { allowed: true, remaining: maxAttempts, retryAfterSec: 0 };
  }

  const open = { allowed: true, remaining: maxAttempts, retryAfterSec: 0 };
  try {
    const cache = getCache({ namespace: "okdoc-login-rate" });
    const decision = advanceLoginRateLimit(
      parseRateLimitEntry(await cache.get(key)),
      Date.now(),
      maxAttempts,
      windowMs,
      increment
    );
    if (decision.next) {
      await cache.set(key, decision.next, {
        ttl: Math.max(1, Math.ceil(windowMs / 1000)),
        name: "okdoc-login-rate",
      });
    }
    return {
      allowed: decision.allowed,
      remaining: decision.remaining,
      retryAfterSec: decision.retryAfterSec,
    };
  } catch {
    return open;
  }
}

export async function clearSharedLoginRateLimit(key: string): Promise<void> {
  if (!process.env.VERCEL) return;
  try {
    await getCache({ namespace: "okdoc-login-rate" }).delete(key);
  } catch {
    // The Mongo/memory limiter is still cleared by the caller.
  }
}

function parseRateLimitEntry(value: unknown): RateLimitEntry | null {
  if (!value || typeof value !== "object") return null;
  const count = (value as { count?: unknown }).count;
  const resetAt = (value as { resetAt?: unknown }).resetAt;
  if (typeof count !== "number" || typeof resetAt !== "number") return null;
  if (!Number.isFinite(count) || !Number.isFinite(resetAt)) return null;
  return { count, resetAt };
}
