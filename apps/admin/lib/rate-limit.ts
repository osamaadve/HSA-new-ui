/**
 * Rate Limiter
 * 
 * Token bucket implementation for chat rate limiting
 */

interface RateLimitConfig {
  maxTokens: number       // Max requests in window
  refillRate: number      // Tokens added per second
  windowMs: number        // Window size in ms
}

interface RateLimitEntry {
  tokens: number
  lastRefill: number
}

// In-memory store (use Redis in production)
const store = new Map<string, RateLimitEntry>()

// Default configs
export const RATE_LIMITS = {
  // Per-session: 10 messages per minute
  session: {
    maxTokens: 10,
    refillRate: 0.167, // ~10 per minute
    windowMs: 60000,
  },
  // Per-user: 100 messages per day
  user: {
    maxTokens: 100,
    refillRate: 0.00116, // ~100 per day
    windowMs: 86400000,
  },
  // Global burst protection: 3 per second
  burst: {
    maxTokens: 3,
    refillRate: 3,
    windowMs: 1000,
  },
} satisfies Record<string, RateLimitConfig>

/**
 * Check rate limit and consume token if allowed
 */
export function checkRateLimit(
  key: string,
  config: RateLimitConfig
): { allowed: boolean; remaining: number; retryAfter?: number } {
  const now = Date.now()
  let entry = store.get(key)

  if (!entry) {
    entry = { tokens: config.maxTokens, lastRefill: now }
    store.set(key, entry)
  }

  // Refill tokens based on time elapsed
  const elapsed = now - entry.lastRefill
  const tokensToAdd = elapsed * (config.refillRate / 1000)
  entry.tokens = Math.min(config.maxTokens, entry.tokens + tokensToAdd)
  entry.lastRefill = now

  if (entry.tokens >= 1) {
    entry.tokens -= 1
    return { 
      allowed: true, 
      remaining: Math.floor(entry.tokens) 
    }
  }

  // Calculate retry time
  const tokensNeeded = 1 - entry.tokens
  const retryAfter = Math.ceil((tokensNeeded / config.refillRate) * 1000)

  return { 
    allowed: false, 
    remaining: 0,
    retryAfter,
  }
}

/**
 * Apply multiple rate limits
 */
export function applyRateLimits(
  sessionId: string,
  userId?: string
): { allowed: boolean; error?: string; retryAfter?: number } {
  // Check burst limit
  const burstKey = `burst:${sessionId}`
  const burstResult = checkRateLimit(burstKey, RATE_LIMITS.burst)
  if (!burstResult.allowed) {
    return {
      allowed: false,
      error: 'الرجاء الانتظار قليلاً قبل إرسال رسالة أخرى',
      retryAfter: burstResult.retryAfter,
    }
  }

  // Check session limit
  const sessionKey = `session:${sessionId}`
  const sessionResult = checkRateLimit(sessionKey, RATE_LIMITS.session)
  if (!sessionResult.allowed) {
    return {
      allowed: false,
      error: 'لقد تجاوزت الحد المسموح من الرسائل. يرجى الانتظار دقيقة.',
      retryAfter: sessionResult.retryAfter,
    }
  }

  // Check user limit (if user ID provided)
  if (userId) {
    const userKey = `user:${userId}`
    const userResult = checkRateLimit(userKey, RATE_LIMITS.user)
    if (!userResult.allowed) {
      return {
        allowed: false,
        error: 'لقد وصلت للحد اليومي من الرسائل. يرجى المحاولة غداً.',
        retryAfter: userResult.retryAfter,
      }
    }
  }

  return { allowed: true }
}

/**
 * Clear rate limit entry (for testing)
 */
export function clearRateLimit(key: string): void {
  store.delete(key)
}

/**
 * Get remaining tokens for a key
 */
export function getRateLimitInfo(
  key: string,
  config: RateLimitConfig
): { remaining: number; resetAt: number } {
  const entry = store.get(key)
  if (!entry) {
    return { remaining: config.maxTokens, resetAt: Date.now() }
  }

  const now = Date.now()
  const elapsed = now - entry.lastRefill
  const tokensToAdd = elapsed * (config.refillRate / 1000)
  const currentTokens = Math.min(config.maxTokens, entry.tokens + tokensToAdd)

  return {
    remaining: Math.floor(currentTokens),
    resetAt: entry.lastRefill + config.windowMs,
  }
}
