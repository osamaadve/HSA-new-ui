import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useFocusTrap, useSkipLink, useAnnounce } from '@/components/landing/sections/useFocusTrap'

describe('useFocusTrap', () => {
    beforeEach(() => {
        document.body.innerHTML = ''
    })

    afterEach(() => {
        vi.clearAllMocks()
    })

    it('returns a containerRef', () => {
        const { result } = renderHook(() =>
            useFocusTrap({
                isActive: false,
                onEscape: vi.fn(),
            })
        )

        expect(result.current.containerRef).toBeDefined()
        expect(result.current.containerRef.current).toBeNull()
    })

    it('does not trap focus when inactive', () => {
        const onEscape = vi.fn()
        
        renderHook(() =>
            useFocusTrap({
                isActive: false,
                onEscape,
            })
        )

        // Simulate escape key
        const event = new KeyboardEvent('keydown', { key: 'Escape' })
        document.dispatchEvent(event)

        expect(onEscape).not.toHaveBeenCalled()
    })

    it('calls onEscape when Escape key is pressed and active', () => {
        const onEscape = vi.fn()
        
        renderHook(() =>
            useFocusTrap({
                isActive: true,
                onEscape,
            })
        )

        // Simulate escape key
        const event = new KeyboardEvent('keydown', { key: 'Escape' })
        document.dispatchEvent(event)

        expect(onEscape).toHaveBeenCalledTimes(1)
    })
})

describe('useSkipLink', () => {
    beforeEach(() => {
        document.body.innerHTML = ''
    })

    it('returns skipToMain function', () => {
        const { result } = renderHook(() => useSkipLink())

        expect(result.current.skipToMain).toBeDefined()
        expect(typeof result.current.skipToMain).toBe('function')
    })

    it('focuses main content element when skipToMain is called', () => {
        // Create main element
        const main = document.createElement('main')
        main.id = 'main-content'
        document.body.appendChild(main)

        const { result } = renderHook(() => useSkipLink())

        act(() => {
            result.current.skipToMain()
        })

        expect(document.activeElement).toBe(main)
    })

    it('handles missing main content gracefully', () => {
        const { result } = renderHook(() => useSkipLink())

        // Should not throw
        expect(() => {
            act(() => {
                result.current.skipToMain()
            })
        }).not.toThrow()
    })
})

describe('useAnnounce', () => {
    beforeEach(() => {
        document.body.innerHTML = ''
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('returns announce function', () => {
        const { result } = renderHook(() => useAnnounce())

        expect(result.current.announce).toBeDefined()
        expect(typeof result.current.announce).toBe('function')
    })

    it('creates live region with polite priority by default', () => {
        const { result } = renderHook(() => useAnnounce())

        act(() => {
            result.current.announce('Test message')
        })

        const liveRegion = document.querySelector('[aria-live="polite"]')
        expect(liveRegion).toBeDefined()
    })

    it('creates live region with assertive priority when specified', () => {
        const { result } = renderHook(() => useAnnounce())

        act(() => {
            result.current.announce('Urgent message', 'assertive')
        })

        const liveRegion = document.querySelector('[aria-live="assertive"]')
        expect(liveRegion).toBeDefined()
    })

    it('removes live region after timeout', () => {
        const { result } = renderHook(() => useAnnounce())

        act(() => {
            result.current.announce('Test message')
        })

        expect(document.querySelector('[aria-live]')).toBeDefined()

        act(() => {
            vi.advanceTimersByTime(1100)
        })

        expect(document.querySelector('[aria-live]')).toBeNull()
    })
})
