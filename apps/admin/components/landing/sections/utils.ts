/**
 * Landing Page Utility Functions
 */

import { useState, useEffect, useRef } from 'react'

/**
 * Hook: Scroll-triggered reveal animation using IntersectionObserver
 * Returns a ref to attach to the section element and a boolean `isRevealed`
 */
export function useScrollReveal(options?: { threshold?: number; rootMargin?: string; once?: boolean }) {
    const ref = useRef<HTMLElement>(null)
    const isPreview = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('preview') === 'true'
    const [isRevealed, setIsRevealed] = useState(isPreview)
    const { threshold = 0.15, rootMargin = '0px 0px -40px 0px', once = true } = options || {}

    useEffect(() => {
        if (isPreview) return // Already revealed — skip observer in preview mode
        const el = ref.current
        if (!el) return

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setIsRevealed(true)
                    if (once) observer.disconnect()
                } else if (!once) {
                    setIsRevealed(false)
                }
            },
            { threshold, rootMargin }
        )

        observer.observe(el)
        return () => observer.disconnect()
    }, [threshold, rootMargin, once, isPreview])

    return { ref, isRevealed }
}

/**
 * Hook: Track scroll position for header effects
 */
export function useScrollPosition() {
    const [scrollY, setScrollY] = useState(0)

    useEffect(() => {
        let ticking = false
        const handleScroll = () => {
            if (!ticking) {
                requestAnimationFrame(() => {
                    setScrollY(window.scrollY)
                    ticking = false
                })
                ticking = true
            }
        }
        window.addEventListener('scroll', handleScroll, { passive: true })
        return () => window.removeEventListener('scroll', handleScroll)
    }, [])

    return scrollY
}

/**
 * Convert hex color to RGB values string
 * @param hex - Hex color code (e.g., "#3B82F6")
 * @returns RGB values as comma-separated string (e.g., "59, 130, 246")
 */
export function hexToRgb(hex: string): string {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
    return result
        ? `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}`
        : '59, 130, 246'
}

/**
 * Get animation delay class based on index
 * @param index - Item index (0-based)
 * @returns CSS class string for animation delay
 */
export function getAnimationDelay(index: number): string {
    return `lp-animate-delay-${Math.min(index + 1, 5)}`
}

/**
 * System fonts that don't need Google Fonts loading
 */
export const SYSTEM_FONTS = [
    'system-ui',
    'sans-serif',
    'serif',
    'monospace',
    'Arial',
    'Helvetica'
]

/**
 * Check if a font is a system font
 */
export function isSystemFont(fontFamily: string): boolean {
    return SYSTEM_FONTS.some(sf => 
        fontFamily.toLowerCase().includes(sf.toLowerCase())
    )
}

/**
 * Generate Google Fonts URL for a font family
 */
export function getGoogleFontUrl(fontFamily: string): string {
    return `https://fonts.googleapis.com/css2?family=${encodeURIComponent(fontFamily)}:wght@300;400;500;600;700&display=swap`
}
