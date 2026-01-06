'use client'

import { createContext, useContext, useEffect, useState } from 'react'

interface CSRFContextType {
  token: string | null
  isLoading: boolean
}

const CSRFContext = createContext<CSRFContextType>({
  token: null,
  isLoading: true
})

export function useCSRF() {
  return useContext(CSRFContext)
}

/**
 * CSRF Token Provider
 * Fetches and provides CSRF token to all child components
 */
export function CSRFProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    // Fetch CSRF token on mount
    async function fetchToken() {
      try {
        const response = await fetch('/api/auth/csrf', {
          method: 'GET',
          credentials: 'include'
        })

        if (response.ok) {
          const data = await response.json()
          setToken(data.token)
        }
      } catch (error) {
        console.error('Failed to fetch CSRF token:', error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchToken()
  }, [])

  return (
    <CSRFContext.Provider value={{ token, isLoading }}>
      {children}
    </CSRFContext.Provider>
  )
}

/**
 * Hook to add CSRF token to fetch requests
 */
export function useSecureFetch() {
  const { token } = useCSRF()

  return async (url: string, options: RequestInit = {}) => {
    const headers = new Headers(options.headers)

    // Add CSRF token to state-changing requests
    if (token && ['POST', 'PUT', 'DELETE', 'PATCH'].includes(options.method || 'GET')) {
      headers.set('X-CSRF-Token', token)
    }

    return fetch(url, {
      ...options,
      headers,
      credentials: 'include'
    })
  }
}
