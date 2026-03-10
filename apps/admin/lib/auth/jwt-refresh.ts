// =====================================================
// ES JWT REFRESH MECHANISM
// =====================================================
// Automatic JWT token refresh for tenant context changes
// =====================================================

import { createSupabaseClient } from '../supabase'
import { getTenantClaims, type TenantClaims, type JWTPayload } from './jwt-claims'

// Re-export TenantClaims type for external use
export type { TenantClaims } from './jwt-claims'

interface RefreshConfig {
  enabled: boolean
  refreshThreshold: number // Minutes before expiry to refresh
  maxRetries: number
  retryDelay: number // Milliseconds
}

interface RefreshState {
  isRefreshing: boolean
  lastRefresh: number
  lastFailure: number
  retryCount: number
  refreshPromise: Promise<boolean> | null
  fatalError: boolean // Stop all refresh attempts
}

class JWTRefreshManager {
  private config: RefreshConfig
  private state: RefreshState
  private refreshTimer: NodeJS.Timeout | null = null
  private listeners: Set<(claims: TenantClaims | null) => void> = new Set()

  constructor() {
    this.config = {
      enabled: true,
      refreshThreshold: 5, // Refresh 5 minutes before expiry
      maxRetries: 3,
      retryDelay: 1000
    }

    this.state = {
      isRefreshing: false,
      lastRefresh: 0,
      lastFailure: 0,
      retryCount: 0,
      refreshPromise: null,
      fatalError: false
    }

    // Start monitoring session
    if (typeof window !== 'undefined') {
      this.startSessionMonitoring()
    }
  }

  /**
   * Start monitoring the JWT session for expiry
   */
  private startSessionMonitoring() {
    // Check every minute
    this.refreshTimer = setInterval(() => {
      this.checkAndRefreshIfNeeded()
    }, 60 * 1000)

    // Listen for tab focus events to check session
    window.addEventListener('focus', () => {
      this.checkAndRefreshIfNeeded()
    })

    // Listen for storage events (multi-tab sync)
    window.addEventListener('storage', (e) => {
      if (e.key === 'supabase.auth.token' && e.newValue !== e.oldValue) {
        this.handleTokenChange()
      }
    })
  }

  /**
   * Stop session monitoring
   */
  public stop() {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer)
      this.refreshTimer = null
    }
  }

  /**
   * Reset the manager state (call after successful login)
   */
  public reset() {
    this.state = {
      isRefreshing: false,
      lastRefresh: 0,
      lastFailure: 0,
      retryCount: 0,
      refreshPromise: null,
      fatalError: false
    }
    // Restart monitoring if not already running
    if (typeof window !== 'undefined' && !this.refreshTimer) {
      this.startSessionMonitoring()
    }
  }

  /**
   * Check if token needs refresh and refresh if needed
   */
  public async checkAndRefreshIfNeeded(): Promise<boolean> {
    // Don't attempt refresh if disabled, already refreshing, or had a fatal error
    if (!this.config.enabled || this.state.isRefreshing || this.state.fatalError) {
      return false
    }
    
    // Rate limit: Don't retry within 30 seconds of a failure
    const timeSinceFailure = Date.now() - this.state.lastFailure
    if (this.state.lastFailure > 0 && timeSinceFailure < 30000) {
      return false
    }

    try {
      const supabase = createSupabaseClient()
      const { data: { session } } = await supabase.auth.getSession()

      if (!session?.access_token) {
        return false
      }

      // Parse JWT to get expiry
      const payload = this.parseJWTPayload(session.access_token)
      if (!payload?.exp) {
        return false
      }

      const now = Math.floor(Date.now() / 1000)
      const timeToExpiry = payload.exp - now
      const refreshThresholdSeconds = this.config.refreshThreshold * 60

      // Check if we need to refresh
      if (timeToExpiry <= refreshThresholdSeconds) {
        console.log('JWT token needs refresh, time to expiry:', timeToExpiry)
        return await this.refreshToken()
      }

      return true
    } catch (error) {
      console.error('Error checking token expiry:', error)
      return false
    }
  }

  /**
   * Force refresh the JWT token
   */
  public async refreshToken(force = false): Promise<boolean> {
    if (this.state.isRefreshing && !force) {
      // Wait for existing refresh to complete
      return await (this.state.refreshPromise || Promise.resolve(false))
    }

    this.state.isRefreshing = true
    this.state.refreshPromise = this.performTokenRefresh()

    try {
      const result = await this.state.refreshPromise
      return result
    } finally {
      this.state.isRefreshing = false
      this.state.refreshPromise = null
    }
  }

  /**
   * Perform the actual token refresh
   */
  private async performTokenRefresh(): Promise<boolean> {
    try {
      const supabase = createSupabaseClient()
      
      // Refresh the session
      const { data: { session }, error } = await supabase.auth.refreshSession()
      
      if (error) {
        console.error('Token refresh error:', error)
        
        // Check for fatal refresh token errors - don't retry these
        const errorCode = (error as { code?: string })?.code || ''
        const errorMessage = error.message?.toLowerCase() || ''
        const isFatalTokenError = 
          errorCode === 'refresh_token_not_found' ||
          errorMessage.includes('refresh token not found') ||
          errorMessage.includes('invalid refresh token') ||
          errorMessage.includes('refresh token expired')
        
        if (isFatalTokenError) {
          console.warn('Refresh token is invalid, stopping all refresh attempts')
          this.state.fatalError = true
          this.state.lastFailure = Date.now()
          this.stop() // Stop the refresh timer
          this.handleRefreshFailure(error)
          return false
        }
        
        // Track failure time to prevent rapid retries
        this.state.lastFailure = Date.now()
        
        if (this.state.retryCount < this.config.maxRetries) {
          this.state.retryCount++
          console.log(`Retrying token refresh (${this.state.retryCount}/${this.config.maxRetries})`)
          
          await this.delay(this.config.retryDelay * this.state.retryCount)
          return await this.performTokenRefresh()
        }
        
        // Max retries reached, handle as failed refresh
        this.handleRefreshFailure(error)
        return false
      }

      if (session) {
        this.state.lastRefresh = Date.now()
        this.state.retryCount = 0
        
        console.log('JWT token refreshed successfully')
        
        // Notify listeners of the new token
        await this.notifyClaimsUpdate()
        
        return true
      }

      return false
    } catch (error) {
      console.error('Unexpected error during token refresh:', error)
      return false
    }
  }

  /**
   * Handle token refresh failure
   */
  private handleRefreshFailure(error: unknown) {
    console.error('JWT refresh failed after max retries:', error)
    
    // Clear any cached session data
    this.clearSessionData()
    
    // Redirect to login if in browser
    if (typeof window !== 'undefined') {
      const currentUrl = window.location.pathname + window.location.search
      // Redirect to landing page (which has login form)
      const loginUrl = `/?returnUrl=${encodeURIComponent(currentUrl)}&error=session_expired`
      
      window.location.href = loginUrl
    }
  }

  /**
   * Handle token change from external source (e.g., other tabs)
   */
  private async handleTokenChange() {
    console.log('JWT token changed externally')
    await this.notifyClaimsUpdate()
  }

  /**
   * Notify all listeners of claims update
   */
  private async notifyClaimsUpdate() {
    try {
      const claims = await getTenantClaims()
      this.listeners.forEach(listener => {
        try {
          listener(claims)
        } catch (error) {
          console.error('Error in JWT refresh listener:', error)
        }
      })
    } catch (error) {
      console.error('Error getting updated claims:', error)
    }
  }

  /**
   * Subscribe to JWT refresh events
   */
  public onRefresh(callback: (claims: TenantClaims | null) => void): () => void {
    this.listeners.add(callback)
    
    // Return unsubscribe function
    return () => {
      this.listeners.delete(callback)
    }
  }

  /**
   * Get current refresh status
   */
  public getRefreshStatus() {
    return {
      isRefreshing: this.state.isRefreshing,
      lastRefresh: this.state.lastRefresh,
      retryCount: this.state.retryCount,
      enabled: this.config.enabled
    }
  }

  /**
   * Update refresh configuration
   */
  public updateConfig(newConfig: Partial<RefreshConfig>) {
    this.config = { ...this.config, ...newConfig }
  }

  /**
   * Clear session data
   */
  private clearSessionData() {
    if (typeof window !== 'undefined') {
      // Clear localStorage items related to auth
      const keysToRemove = [
        'supabase.auth.token',
        'sb-auth-token',
        'ES-tenant-context'
      ]
      
      keysToRemove.forEach(key => {
        try {
          localStorage.removeItem(key)
        } catch (error) {
          console.warn('Failed to remove localStorage item:', key, error)
        }
      })
    }
  }

  /**
   * Parse JWT payload
   */
  private parseJWTPayload(token: string): JWTPayload | null {
    try {
      const base64Url = token.split('.')[1]
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      )
      return JSON.parse(jsonPayload) as JWTPayload
    } catch (error) {
      console.error('Error parsing JWT payload:', error)
      return null
    }
  }

  /**
   * Utility delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }
}

// Singleton instance
let refreshManager: JWTRefreshManager | null = null

/**
 * Get the JWT refresh manager instance
 */
export function getJWTRefreshManager(): JWTRefreshManager {
  if (!refreshManager) {
    refreshManager = new JWTRefreshManager()
  }
  return refreshManager
}

/**
 * Initialize JWT refresh for the application
 */
export function initializeJWTRefresh(config?: Partial<RefreshConfig>): JWTRefreshManager {
  const manager = getJWTRefreshManager()
  
  if (config) {
    manager.updateConfig(config)
  }
  
  return manager
}

/**
 * Manually trigger token refresh
 */
export async function refreshJWTToken(force = false): Promise<boolean> {
  const manager = getJWTRefreshManager()
  return await manager.refreshToken(force)
}

/**
 * Get refresh status
 */
export function getJWTRefreshStatus() {
  const manager = getJWTRefreshManager()
  return manager.getRefreshStatus()
}

/**
 * Subscribe to JWT refresh events
 */
export function onJWTRefresh(callback: (claims: TenantClaims | null) => void): () => void {
  const manager = getJWTRefreshManager()
  return manager.onRefresh(callback)
}

/**
 * Cleanup JWT refresh manager
 */
export function cleanupJWTRefresh() {
  if (refreshManager) {
    refreshManager.stop()
    refreshManager = null
  }
}

/**
 * Reset JWT refresh manager state (call after successful login)
 */
export function resetJWTRefresh() {
  if (refreshManager) {
    refreshManager.reset()
  }
}
