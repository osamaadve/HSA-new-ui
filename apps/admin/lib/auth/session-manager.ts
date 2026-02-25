// =====================================================
// HSA SESSION MANAGER
// =====================================================
// Comprehensive session management with tenant context
// persistence and restoration capabilities
// =====================================================

import { createSupabaseAdminClient } from '../supabase'
import { getTenantClaims, type TenantClaims } from './jwt-claims'
import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'

export interface PersistentSessionData {
  sessionId: string
  authUserId: string
  tenantContext: {
    tenantId: string
    tenantName: string
    schemaName: string
    tenantRole: string
    subscriptionTier: string
    userId: string
  }
  sessionData: Record<string, unknown>
  expiresAt: string
}

export interface DeviceInfo {
  deviceType: 'web' | 'mobile' | 'tablet' | 'desktop'
  browserInfo: {
    name?: string
    version?: string
    userAgent: string
  }
  osInfo: {
    name?: string
    version?: string
    platform?: string
  }
  fingerprint: string
}

export class SessionManager {
  // Note: Only admin client needed for session management (service role operations)
  private supabaseAdmin = createSupabaseAdminClient()
  
  private static readonly COOKIE_NAME = 'hsa_session_id'
  private static readonly COOKIE_OPTIONS = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 7 * 24 * 60 * 60 // 7 days in seconds
  }

  /**
   * Create a new persistent session
   */
  async createSession(
    authUserId: string,
    tenantId: string,
    deviceInfo?: Partial<DeviceInfo>,
    request?: NextRequest
  ): Promise<{ success: boolean; sessionId?: string; error?: string }> {
    try {
      // Generate unique session ID
      const sessionId = this.generateSessionId()
      
      // Extract device and request info
      const fullDeviceInfo = this.buildDeviceInfo(deviceInfo, request)
      const ipAddress = this.getClientIP(request)
      const userAgent = request?.headers.get('user-agent') || ''

      // Create persistent session in database
      const { data: sessionResult, error: sessionError } = await this.supabaseAdmin
        .rpc('create_persistent_session', {
          session_id_param: sessionId,
          auth_user_id_param: authUserId,
          tenant_id_param: tenantId,
          device_info_param: fullDeviceInfo,
          ip_address_param: ipAddress,
          user_agent_param: userAgent,
          expires_in_hours: 168 // 7 days
        })

      if (sessionError) {
        console.error('Failed to create persistent session:', sessionError)
        return { success: false, error: 'Failed to create session' }
      }

      const result = sessionResult[0]
      if (!result?.success) {
        return { success: false, error: result?.message || 'Session creation failed' }
      }

      // Track device if fingerprint available
      if (fullDeviceInfo.fingerprint) {
        await this.trackDevice(authUserId, fullDeviceInfo)
      }

      return { success: true, sessionId }

    } catch (error) {
      console.error('Session creation error:', error)
      return { success: false, error: 'Session creation failed' }
    }
  }

  /**
   * Restore session from cookie or session ID
   */
  async restoreSession(sessionId?: string): Promise<{
    success: boolean
    sessionData?: PersistentSessionData
    error?: string
  }> {
    try {
      // Get session ID from parameter or cookie
      const targetSessionId = sessionId || this.getSessionIdFromCookie()
      
      if (!targetSessionId) {
        return { success: false, error: 'No session ID found' }
      }

      // Restore session from database
      const { data: sessionResult, error: sessionError } = await this.supabaseAdmin
        .rpc('restore_persistent_session', {
          session_id_param: targetSessionId,
          refresh_activity: true
        })

      if (sessionError) {
        console.error('Failed to restore session:', sessionError)
        return { success: false, error: 'Failed to restore session' }
      }

      const result = sessionResult[0]
      if (!result?.success) {
        // Clear invalid session cookie
        this.clearSessionCookie()
        return { success: false, error: result?.message || 'Session restore failed' }
      }

      // Build session data
      const sessionData: PersistentSessionData = {
        sessionId: targetSessionId,
        authUserId: result.auth_user_id,
        tenantContext: result.tenant_context,
        sessionData: result.session_data || {},
        expiresAt: result.expires_at
      }

      return { success: true, sessionData }

    } catch (error) {
      console.error('Session restoration error:', error)
      return { success: false, error: 'Session restoration failed' }
    }
  }

  /**
   * Extend current session expiry
   */
  async extendSession(sessionId?: string, extendByHours = 24): Promise<{
    success: boolean
    newExpiresAt?: string
    error?: string
  }> {
    try {
      const targetSessionId = sessionId || this.getSessionIdFromCookie()
      
      if (!targetSessionId) {
        return { success: false, error: 'No session ID found' }
      }

      const { data: result, error } = await this.supabaseAdmin
        .rpc('extend_session_expiry', {
          session_id_param: targetSessionId,
          extend_by_hours: extendByHours
        })

      if (error) {
        console.error('Failed to extend session:', error)
        return { success: false, error: 'Failed to extend session' }
      }

      const extendResult = result[0]
      if (!extendResult?.success) {
        return { success: false, error: extendResult?.message || 'Session extension failed' }
      }

      return {
        success: true,
        newExpiresAt: extendResult.new_expires_at
      }

    } catch (error) {
      console.error('Session extension error:', error)
      return { success: false, error: 'Session extension failed' }
    }
  }

  /**
   * Invalidate sessions for user
   */
  async invalidateSessions(
    authUserId: string,
    tenantId?: string,
    keepCurrentSession?: string
  ): Promise<{ success: boolean; sessionsInvalidated?: number; error?: string }> {
    try {
      const { data: result, error } = await this.supabaseAdmin
        .rpc('invalidate_sessions', {
          auth_user_id_param: authUserId,
          tenant_id_param: tenantId || null,
          keep_current_session: keepCurrentSession || null
        })

      if (error) {
        console.error('Failed to invalidate sessions:', error)
        return { success: false, error: 'Failed to invalidate sessions' }
      }

      const invalidateResult = result[0]
      return {
        success: true,
        sessionsInvalidated: invalidateResult.sessions_invalidated
      }

    } catch (error) {
      console.error('Session invalidation error:', error)
      return { success: false, error: 'Session invalidation failed' }
    }
  }

  /**
   * Set session cookie in response
   */
  setSessionCookie(sessionId: string, response?: NextResponse): void {
    const cookieValue = `${SessionManager.COOKIE_NAME}=${sessionId}; ${Object.entries(SessionManager.COOKIE_OPTIONS)
      .map(([key, value]) => `${key}=${value}`)
      .join('; ')}`

    if (response) {
      response.headers.set('Set-Cookie', cookieValue)
    } else {
      // For server components, set via cookies() function
      try {
        cookies().set(SessionManager.COOKIE_NAME, sessionId, SessionManager.COOKIE_OPTIONS)
      } catch (error) {
        console.warn('Could not set session cookie:', error)
      }
    }
  }

  /**
   * Clear session cookie
   */
  clearSessionCookie(response?: NextResponse): void {
    const expiredCookie = `${SessionManager.COOKIE_NAME}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/`

    if (response) {
      response.headers.set('Set-Cookie', expiredCookie)
    } else {
      try {
        cookies().delete(SessionManager.COOKIE_NAME)
      } catch (error) {
        console.warn('Could not clear session cookie:', error)
      }
    }
  }

  /**
   * Get session ID from cookie
   */
  getSessionIdFromCookie(): string | null {
    try {
      const cookieStore = cookies()
      const sessionCookie = cookieStore.get(SessionManager.COOKIE_NAME)
      return sessionCookie?.value || null
    } catch (error) {
      console.warn('Could not read session cookie:', error)
      return null
    }
  }

  /**
   * Validate session with JWT claims
   */
  async validateSessionWithClaims(sessionData: PersistentSessionData): Promise<boolean> {
    try {
      // Get current JWT claims
      const claims = await getTenantClaims()
      
      if (!claims || !claims.tenant_id) {
        return false
      }

      // Verify claims match session data
      return (
        claims.tenant_id === sessionData.tenantContext.tenantId &&
        claims.schema_name === sessionData.tenantContext.schemaName &&
        claims.tenant_role === sessionData.tenantContext.tenantRole
      )

    } catch (error) {
      console.error('Session validation error:', error)
      return false
    }
  }

  /**
   * Get enhanced session data with current JWT claims
   */
  async getEnhancedSessionData(): Promise<{
    sessionData: PersistentSessionData | null
    jwtClaims: TenantClaims | null
    isValid: boolean
  }> {
    try {
      // Restore session
      const sessionResult = await this.restoreSession()
      
      if (!sessionResult.success || !sessionResult.sessionData) {
        return {
          sessionData: null,
          jwtClaims: null,
          isValid: false
        }
      }

      // Get JWT claims
      const jwtClaims = await getTenantClaims()
      
      // Validate session against claims
      const isValid = jwtClaims ? 
        await this.validateSessionWithClaims(sessionResult.sessionData) : 
        false

      return {
        sessionData: sessionResult.sessionData,
        jwtClaims,
        isValid
      }

    } catch (error) {
      console.error('Enhanced session data error:', error)
      return {
        sessionData: null,
        jwtClaims: null,
        isValid: false
      }
    }
  }

  // =====================================================
  // PRIVATE HELPER METHODS
  // =====================================================

  private generateSessionId(): string {
    return `sess_${Date.now()}_${Math.random().toString(36).substring(2, 15)}_${Math.random().toString(36).substring(2, 15)}`
  }

  private buildDeviceInfo(partial?: Partial<DeviceInfo>, request?: NextRequest): DeviceInfo {
    const userAgent = request?.headers.get('user-agent') || ''
    
    return {
      deviceType: this.detectDeviceType(userAgent),
      browserInfo: {
        userAgent,
        name: this.extractBrowserName(userAgent),
        version: this.extractBrowserVersion(userAgent)
      },
      osInfo: {
        name: this.extractOSName(userAgent),
        platform: request?.headers.get('sec-ch-ua-platform') || undefined
      },
      fingerprint: this.generateDeviceFingerprint(userAgent, request),
      ...partial
    }
  }

  private getClientIP(request?: NextRequest): string | null {
    if (!request) return null

    const forwarded = request.headers.get('x-forwarded-for')
    if (forwarded) {
      return forwarded.split(',')[0].trim()
    }

    return request.headers.get('x-real-ip') || 
           request.headers.get('cf-connecting-ip') || 
           null
  }

  private detectDeviceType(userAgent: string): DeviceInfo['deviceType'] {
    if (/Mobile|Android|iPhone|iPad/.test(userAgent)) {
      return /iPad/.test(userAgent) ? 'tablet' : 'mobile'
    }
    return 'web'
  }

  private extractBrowserName(userAgent: string): string {
    if (userAgent.includes('Firefox')) return 'Firefox'
    if (userAgent.includes('Chrome')) return 'Chrome'
    if (userAgent.includes('Safari')) return 'Safari'
    if (userAgent.includes('Edge')) return 'Edge'
    return 'Unknown'
  }

  private extractBrowserVersion(userAgent: string): string {
    const matches = userAgent.match(/(Firefox|Chrome|Safari|Edge)\/([^\s]+)/)
    return matches ? matches[2] : 'Unknown'
  }

  private extractOSName(userAgent: string): string {
    if (userAgent.includes('Windows')) return 'Windows'
    if (userAgent.includes('Macintosh')) return 'macOS'
    if (userAgent.includes('Linux')) return 'Linux'
    if (userAgent.includes('Android')) return 'Android'
    if (userAgent.includes('iPhone') || userAgent.includes('iPad')) return 'iOS'
    return 'Unknown'
  }

  private generateDeviceFingerprint(userAgent: string, request?: NextRequest): string {
    const components = [
      userAgent,
      request?.headers.get('accept-language') || '',
      request?.headers.get('accept-encoding') || '',
      this.detectDeviceType(userAgent),
      this.extractBrowserName(userAgent)
    ]
    
    // Create simple hash of components
    const hash = components.join('|').split('').reduce((a, b) => {
      a = ((a << 5) - a) + b.charCodeAt(0)
      return a & a
    }, 0)
    
    return `fp_${Math.abs(hash).toString(36)}`
  }

  private async trackDevice(authUserId: string, deviceInfo: DeviceInfo): Promise<void> {
    try {
      await this.supabaseAdmin.rpc('track_session_device', {
        auth_user_id_param: authUserId,
        device_fingerprint_param: deviceInfo.fingerprint,
        device_type_param: deviceInfo.deviceType,
        browser_info_param: deviceInfo.browserInfo,
        os_info_param: deviceInfo.osInfo
      })
    } catch (error) {
      console.warn('Device tracking failed:', error)
      // Don't fail session creation for tracking issues
    }
  }
}

// Export singleton instance
export const sessionManager = new SessionManager()
