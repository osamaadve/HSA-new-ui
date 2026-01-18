/**
 * SWR Provider Component
 * 
 * Wraps the application with SWR configuration for global data fetching and caching.
 */

'use client'

import { ReactNode } from 'react'
import { SWRConfig } from 'swr'
import { globalSWRConfig } from '../swr-config'

interface SWRProviderProps {
  children: ReactNode
}

/**
 * SWR Provider
 * 
 * Provides global SWR configuration to all child components.
 * Should be placed high in the component tree, typically in the root layout.
 */
export function SWRProvider({ children }: SWRProviderProps) {
  return (
    <SWRConfig value={globalSWRConfig}>
      {children}
    </SWRConfig>
  )
}
