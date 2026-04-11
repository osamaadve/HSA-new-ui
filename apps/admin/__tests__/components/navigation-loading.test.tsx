/**
 * Navigation Loading Indicators Tests
 * 
 * Tests for navigation loading indicators and state management.
 */

import { render, screen, waitFor } from '@testing-library/react'
import { NavigationProgress } from '@/components/ui/navigation-progress'
import { useNavigationState } from '@/lib/hooks/use-navigation-state'
import { renderHook, act } from '@testing-library/react'

// Mock Next.js navigation hooks
jest.mock('next/navigation', () => ({
  usePathname: jest.fn(() => '/dashboard'),
  useSearchParams: jest.fn(() => new URLSearchParams()),
}))

describe('NavigationProgress', () => {
  it('should not render when not navigating', () => {
    const { container } = render(<NavigationProgress isNavigating={false} />)
    expect(container.firstChild).toBeNull()
  })

  it('should render when navigating', () => {
    render(<NavigationProgress isNavigating={true} />)
    const progressBar = screen.getByRole('progressbar')
    expect(progressBar).toBeInTheDocument()
  })

  it('should have correct ARIA attributes', () => {
    render(<NavigationProgress isNavigating={true} />)
    const progressBar = screen.getByRole('progressbar')
    expect(progressBar).toHaveAttribute('aria-label', 'Navigation progress')
    expect(progressBar).toHaveAttribute('aria-valuemin', '0')
    expect(progressBar).toHaveAttribute('aria-valuemax', '100')
  })

  it('should show progress within 100ms of navigation start', async () => {
    const startTime = Date.now()
    const { rerender } = render(<NavigationProgress isNavigating={false} />)
    
    rerender(<NavigationProgress isNavigating={true} />)
    
    await waitFor(() => {
      const progressBar = screen.queryByRole('progressbar')
      expect(progressBar).toBeInTheDocument()
    })
    
    const elapsedTime = Date.now() - startTime
    expect(elapsedTime).toBeLessThan(100)
  })

  it('should hide after navigation completes', async () => {
    const { rerender } = render(<NavigationProgress isNavigating={true} />)
    
    // Complete navigation
    rerender(<NavigationProgress isNavigating={false} />)
    
    // Should hide after animation
    await waitFor(() => {
      const progressBar = screen.queryByRole('progressbar')
      expect(progressBar).not.toBeInTheDocument()
    }, { timeout: 500 })
  })
})

describe('useNavigationState', () => {
  beforeEach(() => {
    // Reset global state between tests
    jest.clearAllMocks()
    // Reset the module to clear global state
    jest.resetModules()
  })

  it('should initialize with not navigating state', () => {
    const { result } = renderHook(() => useNavigationState())
    expect(result.current.isNavigating).toBe(false)
  })

  it('should start navigation', () => {
    const { result } = renderHook(() => useNavigationState())
    
    let navigationStarted: boolean = false
    act(() => {
      navigationStarted = result.current.startNavigation('/tickets')
    })
    
    expect(navigationStarted).toBe(true)
    expect(result.current.isNavigating).toBe(true)
    expect(result.current.to).toBe('/tickets')
  })

  it('should prevent duplicate navigation to same route', () => {
    const { result } = renderHook(() => useNavigationState())
    
    let firstResult: boolean = false
    act(() => {
      // Try to navigate to the same route we're already on
      firstResult = result.current.startNavigation('/dashboard')
    })
    
    // Should be prevented because we're already on /dashboard (mocked pathname)
    expect(firstResult).toBe(false)
  })

  it('should prevent multiple simultaneous navigations', () => {
    const { result } = renderHook(() => useNavigationState())
    
    act(() => {
      result.current.startNavigation('/tickets')
    })
    
    let secondResult: boolean = false
    act(() => {
      secondResult = result.current.startNavigation('/users')
    })
    
    expect(secondResult).toBe(false) // Already navigating
    expect(result.current.to).toBe('/tickets') // Still navigating to first target
  })

  it('should end navigation manually', () => {
    const { result } = renderHook(() => useNavigationState())
    
    act(() => {
      result.current.startNavigation('/tickets')
    })
    
    expect(result.current.isNavigating).toBe(true)
    
    act(() => {
      result.current.endNavigation()
    })
    
    expect(result.current.isNavigating).toBe(false)
  })

  it('should track navigation duration', async () => {
    const { result } = renderHook(() => useNavigationState())
    
    act(() => {
      result.current.startNavigation('/tickets')
    })
    
    // Wait a bit for time to pass
    await new Promise(resolve => setTimeout(resolve, 10))
    
    const duration = result.current.getNavigationDuration()
    expect(duration).toBeGreaterThanOrEqual(0)
  })
})
