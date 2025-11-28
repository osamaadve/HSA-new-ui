// =====================================================
// ACCOUNT LOCKOUT MECHANISM
// =====================================================
// Prevents brute force attacks by locking accounts after failed attempts
// =====================================================

/**
 * Lockout configuration
 */
export const LOCKOUT_CONFIG = {
  // Number of failed attempts before lockout
  maxAttempts: 5,
  
  // Duration of lockout (in milliseconds)
  lockoutDuration: 15 * 60 * 1000, // 15 minutes
  
  // Window for counting attempts (in milliseconds)
  attemptWindow: 30 * 60 * 1000, // 30 minutes
  
  // Progressive lockout durations
  progressiveLockout: [
    5 * 60 * 1000,   // 5 minutes (first lockout)
    15 * 60 * 1000,  // 15 minutes (second lockout)
    30 * 60 * 1000,  // 30 minutes (third lockout)
    60 * 60 * 1000,  // 1 hour (fourth lockout)
    24 * 60 * 60 * 1000, // 24 hours (fifth+ lockout)
  ],
  
  // Auto-unlock after duration expires
  autoUnlock: true,
} as const

/**
 * Login attempt record
 */
export interface LoginAttempt {
  email: string
  timestamp: number
  ipAddress: string
  userAgent?: string
  success: boolean
}

/**
 * Account lockout record
 */
export interface LockoutRecord {
  email: string
  lockoutCount: number // Number of times locked out
  lockedAt: number
  lockedUntil: number
  attempts: LoginAttempt[]
  ipAddress: string
  reason: string
}

/**
 * In-memory store for lockout records
 * In production, use Redis or database
 */
const lockoutStore = new Map<string, LockoutRecord>()
const attemptStore = new Map<string, LoginAttempt[]>()

/**
 * Record a login attempt
 */
export function recordLoginAttempt(
  email: string,
  ipAddress: string,
  success: boolean,
  userAgent?: string
): void {
  const attempt: LoginAttempt = {
    email: email.toLowerCase(),
    timestamp: Date.now(),
    ipAddress,
    userAgent,
    success
  }

  const key = email.toLowerCase()
  const attempts = attemptStore.get(key) || []
  
  // Add new attempt
  attempts.push(attempt)
  
  // Clean up old attempts (outside window)
  const cutoff = Date.now() - LOCKOUT_CONFIG.attemptWindow
  const recentAttempts = attempts.filter(a => a.timestamp > cutoff)
  
  attemptStore.set(key, recentAttempts)
  
  // Check if account should be locked
  if (!success) {
    checkAndLockAccount(email, ipAddress, recentAttempts)
  } else {
    // Clear attempts on successful login
    attemptStore.delete(key)
    unlockAccount(email)
  }
}

/**
 * Check if account should be locked
 */
function checkAndLockAccount(
  email: string,
  ipAddress: string,
  attempts: LoginAttempt[]
): void {
  const failedAttempts = attempts.filter(a => !a.success)
  
  if (failedAttempts.length >= LOCKOUT_CONFIG.maxAttempts) {
    lockAccount(email, ipAddress, failedAttempts)
  }
}

/**
 * Lock an account
 */
export function lockAccount(
  email: string,
  ipAddress: string,
  attempts: LoginAttempt[]
): LockoutRecord {
  const key = email.toLowerCase()
  const existing = lockoutStore.get(key)
  
  // Determine lockout duration (progressive)
  const lockoutCount = (existing?.lockoutCount || 0) + 1
  const durationIndex = Math.min(lockoutCount - 1, LOCKOUT_CONFIG.progressiveLockout.length - 1)
  const lockoutDuration = LOCKOUT_CONFIG.progressiveLockout[durationIndex]
  
  const now = Date.now()
  const lockoutRecord: LockoutRecord = {
    email: key,
    lockoutCount,
    lockedAt: now,
    lockedUntil: now + lockoutDuration,
    attempts: attempts.slice(-10), // Keep last 10 attempts
    ipAddress,
    reason: `Too many failed login attempts (${attempts.length})`
  }
  
  lockoutStore.set(key, lockoutRecord)
  
  console.log(`Account locked: ${email} until ${new Date(lockoutRecord.lockedUntil).toISOString()}`)
  
  return lockoutRecord
}

/**
 * Unlock an account
 */
export function unlockAccount(email: string): void {
  const key = email.toLowerCase()
  lockoutStore.delete(key)
  attemptStore.delete(key)
}

/**
 * Check if account is locked
 */
export function isAccountLocked(email: string): {
  locked: boolean
  lockoutRecord?: LockoutRecord
  timeLeft?: number
} {
  const key = email.toLowerCase()
  const record = lockoutStore.get(key)
  
  if (!record) {
    return { locked: false }
  }
  
  const now = Date.now()
  
  // Check if lockout has expired
  if (LOCKOUT_CONFIG.autoUnlock && now >= record.lockedUntil) {
    unlockAccount(email)
    return { locked: false }
  }
  
  return {
    locked: true,
    lockoutRecord: record,
    timeLeft: record.lockedUntil - now
  }
}

/**
 * Get login attempts for an email
 */
export function getLoginAttempts(email: string): LoginAttempt[] {
  const key = email.toLowerCase()
  return attemptStore.get(key) || []
}

/**
 * Get failed attempt count
 */
export function getFailedAttemptCount(email: string): number {
  const attempts = getLoginAttempts(email)
  return attempts.filter(a => !a.success).length
}

/**
 * Get remaining attempts before lockout
 */
export function getRemainingAttempts(email: string): number {
  const failed = getFailedAttemptCount(email)
  return Math.max(0, LOCKOUT_CONFIG.maxAttempts - failed)
}

/**
 * Format time left for lockout
 */
export function formatLockoutTime(milliseconds: number): string {
  const minutes = Math.floor(milliseconds / 60000)
  const hours = Math.floor(minutes / 60)
  
  if (hours > 0) {
    const remainingMinutes = minutes % 60
    return `${hours}h ${remainingMinutes}m`
  }
  
  if (minutes > 0) {
    return `${minutes} minute${minutes !== 1 ? 's' : ''}`
  }
  
  const seconds = Math.floor(milliseconds / 1000)
  return `${seconds} second${seconds !== 1 ? 's' : ''}`
}

/**
 * Clean up expired records (call periodically)
 */
export function cleanupExpiredRecords(): void {
  const now = Date.now()
  
  // Clean up lockout records
  Array.from(lockoutStore.entries()).forEach(([email, record]) => {
    if (now >= record.lockedUntil) {
      lockoutStore.delete(email)
    }
  })
  
  // Clean up old attempts
  Array.from(attemptStore.entries()).forEach(([email, attempts]) => {
    const cutoff = now - LOCKOUT_CONFIG.attemptWindow
    const recent = attempts.filter((a: LoginAttempt) => a.timestamp > cutoff)
    
    if (recent.length === 0) {
      attemptStore.delete(email)
    } else {
      attemptStore.set(email, recent)
    }
  })
}

/**
 * Get lockout statistics
 */
export function getLockoutStats(): {
  totalLocked: number
  totalAttempts: number
  lockedAccounts: string[]
} {
  return {
    totalLocked: lockoutStore.size,
    totalAttempts: Array.from(attemptStore.values()).reduce((sum, attempts) => sum + attempts.length, 0),
    lockedAccounts: Array.from(lockoutStore.keys())
  }
}

/**
 * Reset account lockout (admin use)
 */
export function resetAccountLockout(email: string): void {
  unlockAccount(email)
  console.log(`Account lockout reset for: ${email}`)
}

// Cleanup interval - run every 5 minutes
if (typeof setInterval !== 'undefined') {
  setInterval(cleanupExpiredRecords, 5 * 60 * 1000)
}

/**
 * Middleware helper for checking lockout
 */
export function checkAccountLockout(email: string): {
  allowed: boolean
  error?: string
  timeLeft?: number
  attemptsRemaining?: number
} {
  const lockStatus = isAccountLocked(email)
  
  if (lockStatus.locked) {
    return {
      allowed: false,
      error: `Account is temporarily locked due to too many failed login attempts. Please try again in ${formatLockoutTime(lockStatus.timeLeft!)}`,
      timeLeft: lockStatus.timeLeft
    }
  }
  
  const remaining = getRemainingAttempts(email)
  
  return {
    allowed: true,
    attemptsRemaining: remaining
  }
}
