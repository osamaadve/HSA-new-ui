'use client'

import React, { createContext, useContext, ReactNode, useState, useEffect } from 'react'
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs'
import type { SupabaseClient } from '@supabase/supabase-js'
import { CSRFProvider, useSecureFetch } from '@/lib/security/csrf-provider'
import { getSessionManager, formatTimeLeft } from '@/lib/security/session-manager'
import { useRouter } from 'next/navigation'
import dynamic from 'next/dynamic'
import { toast as shadcnToast } from "@/components/ui/use-toast"

// Load Toaster client-side only to avoid hydration mismatch
const Toaster = dynamic(
  () => import("@/components/ui/toaster").then(mod => mod.Toaster),
  { ssr: false }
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
  const supabase = createClientComponentClient()
  const [csrfToken, setCsrfToken] = useState<string | null>(null)
  const [sessionManager] = useState(() => getSessionManager())
  const router = useRouter()

  // Fetch CSRF token on mount
  useEffect(() => {
    async function fetchCSRFToken() {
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
    fetchCSRFToken()
  }, [])

  // ✅ SESSION: Initialize session manager (only on authenticated pages)
  useEffect(() => {
    // Check if we're on a public page
    const publicPaths = ['/login', '/signup', '/forgot-password', '/reset-password', '/verify-email']
    const isPublicPage = publicPaths.some(path => window.location.pathname.startsWith(path))
    
    // Don't start session monitoring on public pages
    if (isPublicPage) {
      return
    }
    
    // Only start monitoring if user is logged in
    if (!user && !loading) {
      return
    }

    // Start session monitoring
    sessionManager.startMonitoring()

    // Handle session warnings (5 min before expiry)
    sessionManager.onWarning((timeLeft) => {
      console.log(`Session expiring in ${formatTimeLeft(timeLeft)}`)
      // You can show a toast notification here
    })

    // Handle session expiry
    sessionManager.onExpiry(() => {
      setUser(null)
      router.push('/login?error=session_expired')
    })

    return () => {
      sessionManager.stopMonitoring()
    }
  }, [sessionManager, router, user, loading])

  useEffect(() => {
    const getInitialSession = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      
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

        // ✅ SESSION: Get session info
        const info = await sessionManager.getSessionInfo()
        setSessionInfo(info)
      }
      
      setLoading(false)
    }

    getInitialSession()

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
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
        } else if (event === 'SIGNED_OUT') {
          setUser(null)
        }
        
        setLoading(false)
      }
    )

    return () => {
      subscription.unsubscribe()
    }
  }, [supabase])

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

// Theme Provider
function ThemeProvider({ 
  children, 
  attribute = 'class',
  defaultTheme = 'system',
  enableSystem = true,
  disableTransitionOnChange = false
}: {
  children: React.ReactNode
  attribute?: string
  defaultTheme?: string
  enableSystem?: boolean
  disableTransitionOnChange?: boolean
}) {
  const [theme, setThemeState] = useState<string>(() => {
    // Initialize from localStorage to match blocking script
    if (typeof window !== 'undefined') {
      return localStorage.getItem('theme') || defaultTheme
    }
    return defaultTheme
  })
  const [mounted, setMounted] = useState(false)

  // Handle theme changes
  const setTheme = (newTheme: string) => {
    setThemeState(newTheme)
    if (typeof window !== 'undefined') {
      localStorage.setItem('theme', newTheme)
      
      const isDark = newTheme === 'dark' || (newTheme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
      
      if (disableTransitionOnChange) {
        document.documentElement.classList.add('[&_*]:!transition-none')
      }
      
      if (isDark) {
        document.documentElement.classList.add('dark')
      } else {
        document.documentElement.classList.remove('dark')
      }
      
      if (disableTransitionOnChange) {
        setTimeout(() => {
          document.documentElement.classList.remove('[&_*]:!transition-none')
        }, 0)
      }
    }
  }

  // Initialize theme on mount
  useEffect(() => {
    setMounted(true)
    
    if (enableSystem && typeof window !== 'undefined') {
      const savedTheme = localStorage.getItem('theme') || defaultTheme
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
      
      const applyTheme = () => {
        const currentTheme = localStorage.getItem('theme') || 'system'
        const isDark = currentTheme === 'dark' || (currentTheme === 'system' && mediaQuery.matches)
        
        if (isDark) {
          document.documentElement.classList.add('dark')
        } else {
          document.documentElement.classList.remove('dark')
        }
      }
      
      // Apply theme immediately
      applyTheme()
      
      // Listen for system theme changes
      const handleChange = () => {
        if (theme === 'system') {
          applyTheme()
        }
      }
      
      mediaQuery.addEventListener('change', handleChange)
      
      return () => mediaQuery.removeEventListener('change', handleChange)
    }
  }, [theme, enableSystem, defaultTheme])

  // Prevent hydration mismatch by not rendering until mounted
  if (!mounted) {
    return <>{children}</>
  }

  return (
    <div data-theme={theme}>
      {children}
    </div>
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

  // Mark as hydrated when providers mount
  useEffect(() => {
    document.body.classList.add('hydrated')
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
          <LoadingProvider>
            <ToastProvider>
              <AuthProvider>
                {children}
              </AuthProvider>
            </ToastProvider>
          </LoadingProvider>
        </ThemeProvider>
      </CSRFProvider>
    </SupabaseContext.Provider>
  )
}
