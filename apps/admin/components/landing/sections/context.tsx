'use client'

import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import type { LandingPageConfig } from '@/lib/types/landing-page'
import type { LandingTheme } from './types'
import { hexToRgb } from './utils'

/**
 * Landing Page Context
 * Provides theme colors, config, and dark mode state to all section components
 */
interface LandingContextValue {
    config: LandingPageConfig
    theme: LandingTheme
    tenantSlug: string
    isDarkMode: boolean
    toggleDarkMode: () => void
}

const LandingContext = createContext<LandingContextValue | null>(null)

/**
 * Hook to access landing page context
 */
export function useLandingContext(): LandingContextValue {
    const context = useContext(LandingContext)
    if (!context) {
        throw new Error('useLandingContext must be used within LandingProvider')
    }
    return context
}

/**
 * Extract theme colors from landing page config
 */
export function extractTheme(config: LandingPageConfig): LandingTheme {
    const primary = config.color_primary || '#7038BE'
    const secondary = config.color_secondary || '#42C4BE'
    const accent = config.color_accent || '#4F5BD5'
    const background = config.color_background || '#FAFAFA'
    
    return {
        primary,
        secondary,
        accent,
        background,
        primaryRgb: hexToRgb(primary),
        secondaryRgb: hexToRgb(secondary),
    }
}

interface LandingProviderProps {
    config: LandingPageConfig
    tenantSlug: string
    children: ReactNode
}

/**
 * Get initial dark mode preference
 */
function getInitialDarkMode(config: LandingPageConfig, tenantSlug: string): boolean {
    if (typeof window === 'undefined') return false
    
    // Check localStorage first
    const storageKey = `landing_theme_${tenantSlug}`
    const stored = localStorage.getItem(storageKey)
    if (stored) {
        return stored === 'dark'
    }
    
    // Check config setting
    const mode = config.theme_settings?.mode
    if (mode === 'dark') return true
    if (mode === 'light') return false
    
    // Auto mode - check system preference
    if (mode === 'auto') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches
    }
    
    return false
}

/**
 * Provider component for landing page context
 */
export function LandingProvider({ config, tenantSlug, children }: LandingProviderProps) {
    const theme = extractTheme(config)
    const [isDarkMode, setIsDarkMode] = useState(false)
    const [mounted, setMounted] = useState(false)

    // Initialize dark mode on mount (client-side only)
    useEffect(() => {
        setMounted(true)
        setIsDarkMode(getInitialDarkMode(config, tenantSlug))
    }, [config, tenantSlug])

    // Persist dark mode preference
    const toggleDarkMode = () => {
        setIsDarkMode(prev => {
            const newValue = !prev
            localStorage.setItem(`landing_theme_${tenantSlug}`, newValue ? 'dark' : 'light')
            return newValue
        })
    }

    // Listen for system preference changes when in auto mode
    useEffect(() => {
        if (config.theme_settings?.mode !== 'auto') return
        
        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
        const handleChange = (e: MediaQueryListEvent) => {
            // Only update if user hasn't manually set preference
            const stored = localStorage.getItem(`landing_theme_${tenantSlug}`)
            if (!stored) {
                setIsDarkMode(e.matches)
            }
        }
        
        mediaQuery.addEventListener('change', handleChange)
        return () => mediaQuery.removeEventListener('change', handleChange)
    }, [config.theme_settings?.mode, tenantSlug])
    
    return (
        <LandingContext.Provider value={{ config, theme, tenantSlug, isDarkMode: mounted ? isDarkMode : false, toggleDarkMode }}>
            {children}
        </LandingContext.Provider>
    )
}
