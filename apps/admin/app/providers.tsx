'use client'

import React, { createContext, useContext, ReactNode, useState, useEffect, useRef } from 'react'
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs'
import type { SupabaseClient } from '@supabase/supabase-js' // Used in context typing
import { CSRFProvider, useSecureFetch } from '@/lib/security/csrf-provider'
import { getSessionManager, formatTimeLeft } from '@/lib/security/session-manager'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import { toast as shadcnToast } from "@/components/ui/use-toast"
import { ThemeProvider } from 'next-themes'
import { SWRProvider } from '@/lib/context/swr-provider'
import { NavigationProvider } from '@/components/layout/navigation-provider'

// ✅ OPTIMIZATION: Lazy load non-critical providers after first paint
const Toaster = dynamic(
  () => import("@/components/ui/toaster").then(mod => mod.Toaster),
  { 
    ssr: false,
    loading: () => null
  }
)

const NotificationToastProvider = dynamic(
  () => import("@/components/realtime/notification-toast-provider").then(mod => mod.NotificationToastProvider),
  { 
    ssr: false,
    loading: () => null
  }
)

// Types
interface User {
  id: string
  email: string
  name?: string
  role: string
  is_system_admin?: boolean
  tenant_id?: string | null
  avatar_url?: string
  settings?: any
}

interface ProvidersProps {
  children: React.ReactNode
}

// Supabase Context
const SupabaseContext = createContext<SupabaseClient | undefined>(undefined)

export function useSupabase() {
  const context = useContext(SupabaseContext)
  if (context === undefined) {
    throw new Error('useSupabase must be used within a SupabaseProvider')
  }
  return context
}

// Auth Context
interface AuthContextType {
  user: User | null
  loading: boolean
  signIn: (email: string, password: string, rememberMe?: boolean) => Promise<{
    error?: string
    locked?: boolean
    timeLeft?: number
    attemptsRemaining?: number
    warning?: string
    requires_verification?: boolean
    email?: string
    message?: string
    user?: { id: string; email: string; name?: string; role?: string; tenant_id?: string }
  }>
  signOut: () => Promise<void>
  updateUser: (updates: Partial<User>) => Promise<void>
  sessionInfo: {
    expiresAt?: Date
    timeLeft?: number
    isExpiringSoon?: boolean
  } | null
  extendSession: () => Promise<boolean>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

// Auth Provider Implementation
function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [sessionInfo, setSessionInfo] = useState<any>(null)
  // Use the shared Supabase client from context to prevent duplicate token refresh calls
  const supabase = useSupabase()
  const [csrfToken, setCsrfToken] = useState<string | null>(null)
  const [sessionManager] = useState(() => getSessionManager())
  const router = useRouter()
  
  // Track initialization to prevent duplicate API calls
  const initRef = useRef(false)
  const sessionMonitoringStarted = useRef(false)

  // ✅ OPTIMIZATION: Coordinate all initialization in a single useEffect to prevent duplicate API calls
  useEffect(() => {
    // Prevent duplicate initialization
    if (initRef.current) return
    initRef.current = true
    
    // Initialize session manager with shared Supabase client
    sessionManager.setSupabaseClient(supabase)
    
    // Check if we're on a public page
    const publicPaths = ['/login', '/signup', '/forgot-password', '/reset-password', '/verify-email', '/landing']
    const isPublicPage = publicPaths.some(path => window.location.pathname.startsWith(path))
    
    // ✅ OPTIMIZATION: Get initial session WITHOUT triggering refresh
    // Use getSession() instead of refreshSession() to avoid unnecessary API call on mount
    const getInitialSession = async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession()
        
        // If there's an error (like invalid refresh token), sign out to clear stale cookies
        if (error) {
          console.error('Session error, clearing stale session:', error.message)
          await supabase.auth.signOut()
          setLoading(false)
          return
        }

        if (session?.user) {
          // Role priority: app_metadata.tenant_role > user_metadata.role > 'customer'
          const userRole = session.user.app_metadata?.tenant_role ||
            session.user.user_metadata?.role ||
            'customer'

          const userData = {
            id: session.user.id,
            email: session.user.email || '',
            name: session.user.user_metadata?.name || '',
            role: userRole,
            is_system_admin: session.user.app_metadata?.is_system_admin || false,
            tenant_id: session.user.app_metadata?.tenant_id || session.user.user_metadata?.tenant_id || null,
            avatar_url: session.user.user_metadata?.avatar_url,
            settings: session.user.user_metadata?.settings
          }

          setUser(userData)

          // ✅ SESSION: Get session info (uses cache if available)
          const info = await sessionManager.getSessionInfo()
          setSessionInfo(info)
          
          // ✅ OPTIMIZATION: Only start session monitoring on authenticated pages
          if (!isPublicPage && !sessionMonitoringStarted.current) {
            sessionMonitoringStarted.current = true
            
            // Start session monitoring
            sessionManager.startMonitoring()

            // Handle session warnings (5 min before expiry)
            sessionManager.onWarning((timeLeft) => {
              console.log(`Session expiring in ${formatTimeLeft(timeLeft)}`)
            })

            // Handle session expiry
            sessionManager.onExpiry(() => {
              setUser(null)
              router.push('/login?error=session_expired')
            })
          }
        }
      } catch (err) {
        console.error('Failed to get session, clearing:', err)
        // Clear any stale session data
        await supabase.auth.signOut()
      }

      setLoading(false)
    }

    // ✅ OPTIMIZATION: Fetch CSRF token in parallel with session initialization
    const fetchCSRFToken = async () => {
      try {
        const response = await fetch('/api/auth/csrf', { cache: 'no-store' })
        if (response.ok) {
          const data = await response.json()
          setCsrfToken(data.token)
        }
      } catch (error) {
        console.error('Failed to fetch CSRF token:', error)
      }
    }
    
    // Execute both in parallel to reduce initialization time
    Promise.all([
      getInitialSession(),
      fetchCSRFToken()
    ])

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        console.log('Auth state change:', event, session ? 'has session' : 'no session')
        
        if (event === 'SIGNED_IN' && session?.user) {
          // Role priority: app_metadata.tenant_role > user_metadata.role > 'customer'
          const userRole = session.user.app_metadata?.tenant_role ||
            session.user.user_metadata?.role ||
            'customer'

          const userData = {
            id: session.user.id,
            email: session.user.email || '',
            name: session.user.user_metadata?.name || '',
            role: userRole,
            is_system_admin: session.user.app_metadata?.is_system_admin || false,
            tenant_id: session.user.app_metadata?.tenant_id || session.user.user_metadata?.tenant_id || null,
            avatar_url: session.user.user_metadata?.avatar_url,
            settings: session.user.user_metadata?.settings
          }

          setUser(userData)
        } else if (event === 'SIGNED_OUT' || (event === 'TOKEN_REFRESHED' && !session)) {
          // Clear user state when signed out or token refresh fails
          setUser(null)
          
          // Stop session monitoring to prevent further refresh attempts
          sessionManager.stopMonitoring()
          sessionMonitoringStarted.current = false
        }

        setLoading(false)
      }
    )

    return () => {
      subscription.unsubscribe()
      if (sessionMonitoringStarted.current) {
        sessionManager.stopMonitoring()
        sessionMonitoringStarted.current = false
      }
    }
  }, [supabase, sessionManager, router])

  // ✅ SECURITY: Use new login API with account lockout and session management
  const signIn = async (email: string, password: string, rememberMe?: boolean) => {
    try {
      // Get CSRF token - ensure we have a valid token before proceeding
      let tokenToUse: string = csrfToken || ''
      if (!tokenToUse) {
        const csrfResponse = await fetch('/api/auth/csrf', { cache: 'no-store' })
        if (csrfResponse.ok) {
          const data = await csrfResponse.json()
          tokenToUse = data.token
          setCsrfToken(data.token)
        } else {
          console.error('Failed to fetch CSRF token:', csrfResponse.status)
          return { error: 'Failed to initialize security token. Please refresh the page.' }
        }
      }

      if (!tokenToUse) {
        console.error('No CSRF token available')
        return { error: 'Security token not available. Please refresh the page.' }
      }

      // Call login API
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': tokenToUse
        },
        body: JSON.stringify({ email, password, rememberMe })
      })

      const result = await response.json()

      // Add detailed error logging
      if (!response.ok) {
        console.error('Login failed:', {
          status: response.status,
          statusText: response.statusText,
          error: result.error,
          result
        })
      }

      if (!response.ok) {
        return {
          error: result.error || 'Login failed',
          locked: result.locked,
          timeLeft: result.timeLeft,
          attemptsRemaining: result.attemptsRemaining,
          warning: result.warning
        }
      }

      // Set session using Supabase client
      if (result.session) {
        await supabase.auth.setSession(result.session)
      }

      // Update user state
      if (result.user) {
        setUser(result.user)
      }

      // Get session info
      const info = await sessionManager.getSessionInfo()
      setSessionInfo(info)

      // Return user for role-based redirect
      return { user: result.user }
    } catch (error) {
      console.error('Sign in error:', error)
      return { error: 'An unexpected error occurred' }
    }
  }

  const signOut = async () => {
    // ✅ SESSION: End session properly
    await sessionManager.endSession()

    // ✅ API: Call logout endpoint for proper server-side cleanup
    try {
      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken || ''
        }
      })

      if (!response.ok) {
        console.error('Logout API failed:', await response.text())
      }
    } catch (apiError) {
      console.error('Logout API error:', apiError)
      // Continue with client-side logout even if API fails
    }

    // ✅ CLIENT: Sign out from Supabase (client-side)
    const { error } = await supabase.auth.signOut()
    if (error) {
      console.error('Sign out error:', error)
    }

    setUser(null)
    setSessionInfo(null)
  }

  // ✅ SESSION: Extend session manually
  const extendSession = async () => {
    try {
      const success = await sessionManager.extendSession()
      if (success) {
        const info = await sessionManager.getSessionInfo()
        setSessionInfo(info)
      }
      return success
    } catch (error) {
      console.error('Failed to extend session:', error)
      return false
    }
  }

  const updateUser = async (updates: Partial<User>) => {
    if (!user) return

    try {
      const { error } = await supabase.auth.updateUser({
        data: updates
      })

      if (!error) {
        setUser({ ...user, ...updates })
      }
    } catch (error) {
      console.error('Update user error:', error)
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        signIn,
        signOut,
        updateUser,
        sessionInfo,
        extendSession
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

// Toast Context
interface ToastContextType {
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void
}

const ToastContext = createContext<ToastContextType | undefined>(undefined)

export function useToast() {
  const context = useContext(ToastContext)
  if (context === undefined) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return context
}

function ToastProvider({ children }: { children: React.ReactNode }) {
  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    shadcnToast({
      title: type === 'info' ? 'Information' : type.charAt(0).toUpperCase() + type.slice(1),
      description: message,
      variant: type === 'error' ? 'destructive' : type === 'success' ? 'success' : 'default',
    })
  }

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <Toaster />
    </ToastContext.Provider>
  )
}



// Loading Context
interface LoadingContextType {
  isLoading: boolean
  setLoading: (loading: boolean) => void
  loadingMessage?: string
  setLoadingMessage: (message?: string) => void
}

const LoadingContext = createContext<LoadingContextType | undefined>(undefined)

export function useLoading() {
  const context = useContext(LoadingContext)
  if (context === undefined) {
    throw new Error('useLoading must be used within a LoadingProvider')
  }
  return context
}

function LoadingProvider({ children }: { children: React.ReactNode }) {
  const [isLoading, setIsLoading] = useState(false)
  const [loadingMessage, setLoadingMessage] = useState<string | undefined>()

  const setLoading = (loading: boolean) => {
    setIsLoading(loading)
    if (!loading) {
      setLoadingMessage(undefined)
    }
  }

  return (
    <LoadingContext.Provider
      value={{
        isLoading,
        setLoading,
        loadingMessage,
        setLoadingMessage
      }}
    >
      {children}
    </LoadingContext.Provider>
  )
}

// Main Providers component
export function Providers({ children }: ProvidersProps) {
  const [supabase] = useState(() => createClientComponentClient())
  const [showNotifications, setShowNotifications] = useState(false)

  // Mark as hydrated when providers mount
  useEffect(() => {
    document.body.classList.add('hydrated')
    
    // ✅ OPTIMIZATION: Defer notification provider until after first paint
    // This prevents blocking the critical rendering path
    requestAnimationFrame(() => {
      setShowNotifications(true)
    })
  }, [])

  return (
    <SupabaseContext.Provider value={supabase}>
      <CSRFProvider>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <NavigationProvider>
            <SWRProvider>
              <LoadingProvider>
                <ToastProvider>
                  <AuthProvider>
                    {showNotifications ? (
                      <NotificationToastProvider>
                        {children}
                      </NotificationToastProvider>
                    ) : (
                      children
                    )}
                  </AuthProvider>
                </ToastProvider>
              </LoadingProvider>
            </SWRProvider>
          </NavigationProvider>
        </ThemeProvider>
      </CSRFProvider>
    </SupabaseContext.Provider>
  )
}
