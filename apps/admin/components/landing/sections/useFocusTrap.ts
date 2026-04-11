'use client'

import { useEffect, useRef, useCallback } from 'react'

const FOCUSABLE_SELECTORS = [
    'button:not([disabled])',
    '[href]',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
].join(', ')

interface UseFocusTrapOptions {
    isActive: boolean
    onEscape?: () => void
    restoreFocus?: boolean
}

/**
 * Focus trap hook for modals and dialogs
 * Traps focus within a container when active, restores focus when deactivated
 */
export function useFocusTrap<T extends HTMLElement = HTMLElement>({
    isActive,
    onEscape,
    restoreFocus = true,
}: UseFocusTrapOptions) {
    const containerRef = useRef<T>(null)
    const previousActiveElement = useRef<HTMLElement | null>(null)

    // Get all focusable elements within the container
    const getFocusableElements = useCallback(() => {
        if (!containerRef.current) return []
        return Array.from(
            containerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTORS)
        ).filter(el => el.offsetParent !== null) // Filter out hidden elements
    }, [])

    // Handle tab key navigation
    const handleKeyDown = useCallback(
        (e: KeyboardEvent) => {
            if (!isActive) return

            if (e.key === 'Escape' && onEscape) {
                e.preventDefault()
                onEscape()
                return
            }

            if (e.key !== 'Tab') return

            const focusableElements = getFocusableElements()
            if (focusableElements.length === 0) return

            const firstElement = focusableElements[0]
            const lastElement = focusableElements[focusableElements.length - 1]

            // Shift+Tab from first element -> go to last
            if (e.shiftKey && document.activeElement === firstElement) {
                e.preventDefault()
                lastElement.focus()
                return
            }

            // Tab from last element -> go to first
            if (!e.shiftKey && document.activeElement === lastElement) {
                e.preventDefault()
                firstElement.focus()
                return
            }
        },
        [isActive, onEscape, getFocusableElements]
    )

    // Set up focus trap
    useEffect(() => {
        if (!isActive) return

        // Store current active element for restoration
        previousActiveElement.current = document.activeElement as HTMLElement

        // Focus first focusable element
        const focusableElements = getFocusableElements()
        if (focusableElements.length > 0) {
            // Small delay to ensure DOM is ready
            requestAnimationFrame(() => {
                focusableElements[0].focus()
            })
        }

        // Add event listener
        document.addEventListener('keydown', handleKeyDown)

        return () => {
            document.removeEventListener('keydown', handleKeyDown)

            // Restore focus when trap is deactivated
            if (restoreFocus && previousActiveElement.current) {
                previousActiveElement.current.focus()
            }
        }
    }, [isActive, getFocusableElements, handleKeyDown, restoreFocus])

    return { containerRef }
}

/**
 * Hook to manage focus when navigating between sections
 */
export function useSkipLink() {
    const skipToMain = useCallback(() => {
        const main = document.getElementById('main-content')
        if (main) {
            main.tabIndex = -1
            main.focus()
            main.removeAttribute('tabindex')
        }
    }, [])

    return { skipToMain }
}

/**
 * Hook to announce content changes to screen readers
 */
export function useAnnounce() {
    const announce = useCallback((message: string, priority: 'polite' | 'assertive' = 'polite') => {
        const announcer = document.createElement('div')
        announcer.setAttribute('aria-live', priority)
        announcer.setAttribute('aria-atomic', 'true')
        announcer.setAttribute('class', 'sr-only')
        announcer.style.cssText = 'position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0;'
        
        document.body.appendChild(announcer)
        
        // Delay to ensure the element is in the DOM before announcing
        requestAnimationFrame(() => {
            announcer.textContent = message
        })

        // Remove after announcement
        setTimeout(() => {
            document.body.removeChild(announcer)
        }, 1000)
    }, [])

    return { announce }
}
