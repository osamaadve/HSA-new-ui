'use client'

import { useEffect, useState } from 'react'

/**
 * Hook to ensure component only renders on client-side
 * Prevents hydration mismatches
 */
export function useClientOnly() {
  const [isClient, setIsClient] = useState(false)

  useEffect(() => {
    setIsClient(true)
  }, [])

  return isClient
}

/**
 * Wrapper component for client-only rendering
 * Use for components that have SSR hydration issues
 */
export function ClientOnly({ children }: { children: React.ReactNode }) {
  const isClient = useClientOnly()

  if (!isClient) {
    return null
  }

  return <>{children}</>
}
