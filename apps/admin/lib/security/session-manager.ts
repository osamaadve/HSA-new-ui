// =====================================================
// SESSION MANAGEMENT & TIMEOUT
// =====================================================
// Handles session timeout, idle detection, and session security
// =====================================================

import { createClientComponentClient } from '@supabase/auth-helpers-nextjs'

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
  
  // Check for activity every minute
  checkInterval: 60 * 1000, // 1 minute
  
  // Refresh token when this much time is left
  refreshThreshold: 10 * 60 * 1000, // 10 minutes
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

/**
 * Session manager for handling session lifecycle
 */
export class SessionManager {
  private supabase = createClientComponentClient()
  private activityTracker: ActivityTracker
  private sessionCheckInterval: NodeJS.Timeout | null = null
  private warningCallbacks: ((timeLeft: number) => void)[] = []
  private expiryCallbacks: (() => void)[] = []

  constructor() {
    this.activityTracker = new ActivityTracker()
  }

  /**
   * Start session monitoring
   */
  startMonitoring() {
    // Monitor user activity
    this.activityTracker.startMonitoring()

    // Check session validity periodically
    this.sessionCheckInterval = setInterval(async () => {
      await this.checkSession()
    }, SESSION_CONFIG.checkInterval)

    // Check session immediately
    this.checkSession()
  }

  /**
   * Stop session monitoring
   */
  stopMonitoring() {
    this.activityTracker.stopMonitoring()
    
    if (this.sessionCheckInterval) {
      clearInterval(this.sessionCheckInterval)
      this.sessionCheckInterval = null
    }
  }

  /**
   * Check session validity and handle timeout
   */
  private async checkSession() {
    try {
      const { data: { session } } = await this.supabase.auth.getSession()
      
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

      // Check for idle timeout
      if (this.activityTracker.isIdle(SESSION_CONFIG.idleTimeout)) {
        await this.handleIdleTimeout()
      }
    } catch (error) {
      console.error('Session check error:', error)
    }
  }

  /**
   * Refresh the session
   */
  async refreshSession(): Promise<boolean> {
    try {
      const { data, error } = await this.supabase.auth.refreshSession()
      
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
    }
  }

  /**
   * Handle idle timeout
   */
  private async handleIdleTimeout() {
    console.log('User has been idle for too long')
    
    // Sign out due to inactivity
    await this.supabase.auth.signOut()
    
    this.handleSessionExpiry()
    
    // Redirect to login with message
    if (typeof window !== 'undefined') {
      window.location.href = '/login?error=session_idle'
    }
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
   * Get current session info
   */
  async getSessionInfo() {
    const { data: { session } } = await this.supabase.auth.getSession()
    
    if (!session) {
      return null
    }

    const expiresAt = session.expires_at ? session.expires_at * 1000 : 0
    const now = Date.now()
    const timeLeft = expiresAt - now
    const idleTime = this.activityTracker.getIdleTime()

    return {
      expiresAt: new Date(expiresAt),
      timeLeft,
      isExpiringSoon: timeLeft < SESSION_CONFIG.warningBefore,
      lastActivity: this.activityTracker.getLastActivity(),
      idleTime,
      isIdle: this.activityTracker.isIdle()
    }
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
    await this.supabase.auth.signOut()
    this.stopMonitoring()
    
    if (typeof window !== 'undefined') {
      window.location.href = '/login'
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
