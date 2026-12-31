import crypto from 'crypto';

/**
 * Access policy for POST /api/*.
 *
 * Public (no user token, rate-limited): chat, scan, study, backtest, meeting,
 * lot calculator and strategy comparison. Chat has a stricter limit.
 * Admin (OWNER_API_TOKEN always required; fail-closed if absent): config, agent actions,
 * risk request/confirm/cancel, kill switch, paper-trade close, MT5 test.
 * Any unknown POST route fails closed as admin.
 */
export type ApiPostAccess = 'chat' | 'public' | 'admin';

export const CHAT_RATE_LIMIT_PER_MINUTE = 20;
export const POST_RATE_LIMIT_PER_MINUTE = 60;
export const RATE_LIMIT_WINDOW_MS = 60_000;

const PUBLIC_POST_PATHS = new Set([
  '/api/scan',
  '/api/study',
  '/api/backtest',
  '/api/meeting',
  '/api/mt5/lot-calc',
  '/api/strategy-lab/compare',
  '/api/work-tasks',
  '/api/research/search',
]);

const ADMIN_POST_PATHS = new Set([
  '/api/config',
  '/api/risk/request',
  '/api/risk/confirm',
  '/api/risk/cancel',
  '/api/kill-switch',
  '/api/mt5/test',
  '/api/ai/providers/test',
]);

const ADMIN_POST_PATTERNS = [
  /^\/api\/agents\/[^/]+\/action$/,
  /^\/api\/paper-trades\/[^/]+\/close$/,
];

export function classifyApiPost(pathname: string): ApiPostAccess {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (path === '/api/chat') return 'chat';
  if (PUBLIC_POST_PATHS.has(path)) return 'public';
  if (ADMIN_POST_PATHS.has(path)) return 'admin';
  if (ADMIN_POST_PATTERNS.some((pattern) => pattern.test(path))) return 'admin';
  return 'admin';
}

export function requiresOwnerToken(pathname: string): boolean {
  return classifyApiPost(pathname) === 'admin';
}

/** True only when a configured token is supplied correctly (Bearer). */
export function hasValidOwnerToken(
  authorizationHeader: string | undefined,
  configuredToken: string | undefined,
): boolean {
  const expected = configuredToken?.trim() ?? '';
  if (!expected) return false;
  const auth = authorizationHeader ?? '';
  const supplied = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Admin authorization: when no OWNER_API_TOKEN is configured the deployment
 * is local/open (previous behaviour); when one is configured, only a valid
 * Bearer token authorizes admin routes and admin chat directives.
 */
export function isOwnerAuthorized(
  authorizationHeader: string | undefined,
  configuredToken: string | undefined,
): boolean {
  if (!configuredToken?.trim()) return false;
  return hasValidOwnerToken(authorizationHeader, configuredToken);
}

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

export class FixedWindowRateLimiter {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number = RATE_LIMIT_WINDOW_MS,
  ) {}

  check(key: string, now: number = Date.now()): RateLimitDecision {
    let bucket = this.buckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      bucket = { count: 0, resetAt: now + this.windowMs };
      this.buckets.set(key, bucket);
    }
    if (this.buckets.size > 5000) {
      for (const [bucketKey, value] of this.buckets) {
        if (now > value.resetAt) this.buckets.delete(bucketKey);
      }
    }
    bucket.count += 1;
    return {
      allowed: bucket.count <= this.limit,
      remaining: Math.max(0, this.limit - bucket.count),
      resetAt: bucket.resetAt,
    };
  }
}
