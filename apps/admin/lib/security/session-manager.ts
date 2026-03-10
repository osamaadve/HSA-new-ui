// =====================================================
// SESSION MANAGEMENT & TIMEOUT
// =====================================================
// Handles session timeout, idle detection, and session security
// =====================================================

import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Session timeout configuration
 */
export const SESSION_CONFIG = {
  // Session expires after 24 hours
  sessionTimeout: 24 * 60 * 60 * 1000, // 24 hours in milliseconds
  
  // User is considered idle after 30 minutes
  idleTimeout: 30 * 60 * 1000, // 30 minutes in milliseconds
  
  // Warning shown before session expires (5 minutes before)
  warningBefore: 5 * 60 * 1000, // 5 minutes in milliseconds
  
  // Check for activity every 5 minutes (was 1 minute - reduced to prevent excessive API calls)
  checkInterval: 5 * 60 * 1000, // 5 minutes
  
  // Refresh token when this much time is left
  refreshThreshold: 10 * 60 * 1000, // 10 minutes
  
  // Cache session info for this long before re-fetching
  sessionCacheDuration: 30 * 1000, // 30 seconds
  
  // Minimum time between refresh attempts (debounce)
  refreshDebounceMs: 5000, // 5 seconds
} as const

/**
 * Activity tracker for idle detection
 */
export class ActivityTracker {
  private lastActivity: number
  private listeners: ((lastActivity: Date) => void)[] = []
  private checkInterval: NodeJS.Timeout | null = null

  constructor() {
    this.lastActivity = Date.now()
    this.setupActivityListeners()
  }

  private setupActivityListeners() {
    if (typeof window === 'undefined') return

    const events = [
      'mousedown',
      'mousemove',
      'keypress',
      'scroll',
      'touchstart',
      'click'
    ]

    const updateActivity = () => {
      this.lastActivity = Date.now()
      this.notifyListeners()
    }

    events.forEach(event => {
      window.addEventListener(event, updateActivity, { passive: true })
    })
  }

  getLastActivity(): Date {
    return new Date(this.lastActivity)
  }

  getIdleTime(): number {
    return Date.now() - this.lastActivity
  }

  isIdle(timeout: number = SESSION_CONFIG.idleTimeout): boolean {
    return this.getIdleTime() > timeout
  }

  onActivity(callback: (lastActivity: Date) => void) {
    this.listeners.push(callback)
  }

  private notifyListeners() {
    const lastActivity = this.getLastActivity()
    this.listeners.forEach(callback => callback(lastActivity))
  }

  startMonitoring(interval: number = SESSION_CONFIG.checkInterval) {
    if (this.checkInterval) return

    this.checkInterval = setInterval(() => {
      if (this.isIdle()) {
        console.log('User is idle')
      }
    }, interval)
  }

  stopMonitoring() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval)
      this.checkInterval = null
    }
  }
}

/** Cached session info structure */
interface SessionInfo {
  expiresAt: Date
  timeLeft: number
  isExpiringSoon: boolean
  lastActivity: Date
  idleTime: number
  isIdle: boolean
}

/**
 * Session manager for handling session lifecycle
 */
export class SessionManager {
  private supabase: SupabaseClient | null = null
  private activityTracker: ActivityTracker
  private sessionCheckInterval: NodeJS.Timeout | null = null
  private warningCallbacks: ((timeLeft: number) => void)[] = []
  private expiryCallbacks: (() => void)[] = []
  private cachedSession: { data: SessionInfo; timestamp: number } | null = null
  private isMonitoring = false
  private lastRefreshAttempt: number = 0
  private refreshInProgress: boolean = false

  constructor() {
    this.activityTracker = new ActivityTracker()
  }
  
  /**
   * Set the Supabase client instance (must be called before other methods)
   */
  setSupabaseClient(client: SupabaseClient) {
    this.supabase = client
  }
  
  /**
   * Check if Supabase client is set
   */
  private ensureClient(): SupabaseClient {
    if (!this.supabase) {
      throw new Error('SessionManager: Supabase client not set. Call setSupabaseClient first.')
    }
    return this.supabase
  }

  /**
   * Start session monitoring
   */
  startMonitoring() {
    // Prevent multiple monitoring instances
    if (this.isMonitoring) {
      console.log('Session monitoring already active, skipping...')
      return
    }
    
    this.isMonitoring = true
    
    // Monitor user activity
    this.activityTracker.startMonitoring()

    // Check session validity periodically (every 5 minutes)
    this.sessionCheckInterval = setInterval(async () => {
      await this.checkSession()
    }, SESSION_CONFIG.checkInterval)

    // Check session immediately (once)
    this.checkSession()
    
    console.log('Session monitoring started (interval: 5 min)')
  }

  /**
   * Stop session monitoring
   */
  stopMonitoring() {
    this.activityTracker.stopMonitoring()
    this.isMonitoring = false
    this.cachedSession = null
    
    if (this.sessionCheckInterval) {
      clearInterval(this.sessionCheckInterval)
      this.sessionCheckInterval = null
    }
    
    // Clear callbacks to prevent memory leaks
    this.warningCallbacks = []
    this.expiryCallbacks = []
  }

  /**
   * Check session validity and handle timeout
   */
  private async checkSession() {
    try {
      const client = this.ensureClient()
      const { data: { session } } = await client.auth.getSession()
      
      if (!session) {
        this.handleSessionExpiry()
        return
      }

      // Check if session is about to expire
      const expiresAt = session.expires_at ? session.expires_at * 1000 : 0
      const now = Date.now()
      const timeLeft = expiresAt - now

      // If less than refresh threshold, refresh the session
      if (timeLeft < SESSION_CONFIG.refreshThreshold) {
        await this.refreshSession()
        return
      }

      // If less than warning threshold, show warning
      if (timeLeft < SESSION_CONFIG.warningBefore) {
        this.notifyWarning(timeLeft)
      }

      // ✅ DISABLED: Idle timeout check - handled by Supabase remote config
      // if (this.activityTracker.isIdle(SESSION_CONFIG.idleTimeout)) {
      //   await this.handleIdleTimeout()
      // }
    } catch (error) {
      console.error('Session check error:', error)
    }
  }

  /**
   * Refresh the session (with debouncing to prevent rate limiting)
   */
  async refreshSession(): Promise<boolean> {
    // Debounce: prevent multiple refresh attempts in quick succession
    const now = Date.now()
    if (this.refreshInProgress) {
      console.log('Session refresh already in progress, skipping...')
      return false
    }
    if (now - this.lastRefreshAttempt < SESSION_CONFIG.refreshDebounceMs) {
      console.log('Session refresh debounced, too soon since last attempt')
      return false
    }
    
    this.refreshInProgress = true
    this.lastRefreshAttempt = now
    
    try {
      const client = this.ensureClient()
      const { data, error } = await client.auth.refreshSession()
      
      if (error || !data.session) {
        console.error('Session refresh failed:', error)
        this.handleSessionExpiry()
        return false
      }

      console.log('Session refreshed successfully')
      return true
    } catch (error) {
      console.error('Session refresh error:', error)
      return false
    } finally {
      this.refreshInProgress = false
    }
  }

  /**
   * Handle idle timeout
   * ✅ DISABLED: Idle timeout is now disabled - handled by Supabase remote config
   */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private async handleIdleTimeout() {
    // ✅ DISABLED: Do not sign out or redirect on idle - this is handled by Supabase remote settings
    // The idle timeout feature is disabled as per user preference
    console.log('Idle timeout handler called but disabled')
    return
  }

  /**
   * Handle session expiry
   */
  private handleSessionExpiry() {
    console.log('Session expired')
    this.stopMonitoring()
    this.notifyExpiry()
  }

  /**
   * Register callback for session warning
   */
  onWarning(callback: (timeLeft: number) => void) {
    this.warningCallbacks.push(callback)
  }

  /**
   * Register callback for session expiry
   */
  onExpiry(callback: () => void) {
    this.expiryCallbacks.push(callback)
  }

  /**
   * Notify warning callbacks
   */
  private notifyWarning(timeLeft: number) {
    this.warningCallbacks.forEach(callback => callback(timeLeft))
  }

  /**
   * Notify expiry callbacks
   */
  private notifyExpiry() {
    this.expiryCallbacks.forEach(callback => callback())
  }

  /**
   * Get current session info (with caching to prevent excessive API calls)
   */
  async getSessionInfo() {
    // Return cached session if still valid
    const now = Date.now()
    if (this.cachedSession && (now - this.cachedSession.timestamp) < SESSION_CONFIG.sessionCacheDuration) {
      return this.cachedSession.data
    }
    
    const client = this.ensureClient()
    const { data: { session } } = await client.auth.getSession()
    
    if (!session) {
      this.cachedSession = null
      return null
    }

    const expiresAt = session.expires_at ? session.expires_at * 1000 : 0
    const timeLeft = expiresAt - now
    const idleTime = this.activityTracker.getIdleTime()

    const sessionInfo = {
      expiresAt: new Date(expiresAt),
      timeLeft,
      isExpiringSoon: timeLeft < SESSION_CONFIG.warningBefore,
      lastActivity: this.activityTracker.getLastActivity(),
      idleTime,
      isIdle: this.activityTracker.isIdle()
    }
    
    // Cache the result
    this.cachedSession = { data: sessionInfo, timestamp: now }

    return sessionInfo
  }

  /**
   * Extend session (refresh token)
   */
  async extendSession(): Promise<boolean> {
    // Update activity
    this.activityTracker['lastActivity'] = Date.now()
    
    // Refresh session
    return await this.refreshSession()
  }

  /**
   * End session (sign out)
   */
  async endSession() {
    if (this.supabase) {
      await this.supabase.auth.signOut()
    }
    this.stopMonitoring()
    
    if (typeof window !== 'undefined') {
      window.location.href = '/'
    }
  }
}

/**
 * Singleton instance
 */
let sessionManagerInstance: SessionManager | null = null

export function getSessionManager(): SessionManager {
  if (!sessionManagerInstance) {
    sessionManagerInstance = new SessionManager()
  }
  return sessionManagerInstance
}

/**
 * Format time left for display
 */
export function formatTimeLeft(milliseconds: number): string {
  const minutes = Math.floor(milliseconds / 60000)
  const seconds = Math.floor((milliseconds % 60000) / 1000)
  
  if (minutes > 0) {
    return `${minutes} minute${minutes !== 1 ? 's' : ''}`
  }
  return `${seconds} second${seconds !== 1 ? 's' : ''}`
}
