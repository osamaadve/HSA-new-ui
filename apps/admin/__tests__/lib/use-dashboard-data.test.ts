/**
 * Dashboard Data Hooks Tests
 * 
 * Tests for SWR-based dashboard data hooks with caching
 */

import { renderHook, waitFor } from '@testing-library/react'
import { createElement } from 'react'
import { SWRConfig } from 'swr'
import { useAgentDashboard, useManagerDashboard } from '@/lib/hooks/use-dashboard-data'

// Mock fetch
global.fetch = jest.fn()

const mockFetch = global.fetch as jest.MockedFunction<typeof fetch>

// Wrapper component for SWR
const wrapper = ({ children }: { children: React.ReactNode }) => 
  createElement(SWRConfig, { value: { provider: () => new Map(), dedupingInterval: 0 } }, children)

describe('Dashboard Data Hooks', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('useAgentDashboard', () => {
    it('should fetch and cache agent dashboard data', async () => {
      const mockData = {
        data: {
          assigned_tickets: 5,
          in_progress: 2,
          resolved_today: 3,
          sla_at_risk: 1,
        },
      }

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockData,
      } as Response)

      const { result } = renderHook(() => useAgentDashboard(), { wrapper })

      // Initially loading
      expect(result.current.isLoading).toBe(true)
      expect(result.current.dashboard).toBeUndefined()

      // Wait for data to load
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false)
      })

      // Data should be loaded
      expect(result.current.dashboard).toEqual(mockData.data)
      expect(mockFetch).toHaveBeenCalledTimes(1)
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/agent/dashboard',
        expect.objectContaining({
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        })
      )
    })

    it('should handle fetch errors gracefully', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({ error: 'Server error' }),
      } as Response)

      const { result } = renderHook(() => useAgentDashboard(), { wrapper })

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false)
      })

      expect(result.current.isError).toBeTruthy()
      expect(result.current.dashboard).toBeUndefined()
    })

    it('should support manual revalidation', async () => {
      const mockData1 = {
        data: { assigned_tickets: 5 },
      }
      const mockData2 = {
        data: { assigned_tickets: 7 },
      }

      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockData1,
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockData2,
        } as Response)

      const { result } = renderHook(() => useAgentDashboard(), { wrapper })

      // Wait for initial load
      await waitFor(() => {
        expect(result.current.dashboard).toEqual(mockData1.data)
      })

      // Trigger manual revalidation
      await result.current.mutate()

      // Wait for revalidation
      await waitFor(() => {
        expect(result.current.dashboard).toEqual(mockData2.data)
      })

      expect(mockFetch).toHaveBeenCalledTimes(2)
    })
  })

  describe('useManagerDashboard', () => {
    it('should fetch and cache manager dashboard data', async () => {
      const mockData = {
        data: {
          kpis: {
            total_tickets: 50,
            open_tickets: 10,
            avg_response_time: '2h',
            satisfaction_rate: 95,
          },
        },
      }

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockData,
      } as Response)

      const { result } = renderHook(() => useManagerDashboard(), { wrapper })

      // Initially loading
      expect(result.current.isLoading).toBe(true)

      // Wait for data to load
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false)
      })

      // Data should be loaded
      expect(result.current.dashboard).toEqual(mockData.data)
      expect(mockFetch).toHaveBeenCalledWith(
        '/api/manager/dashboard',
        expect.objectContaining({
          credentials: 'include',
        })
      )
    })
  })

  describe('Cache behavior', () => {
    it('should show stale data while revalidating', async () => {
      const mockData1 = {
        data: { assigned_tickets: 5 },
      }
      const mockData2 = {
        data: { assigned_tickets: 7 },
      }

      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockData1,
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockData2,
        } as Response)

      const { result } = renderHook(() => useAgentDashboard(), {
        wrapper,
      })

      // Wait for initial load
      await waitFor(() => {
        expect(result.current.dashboard).toEqual(mockData1.data)
      })

      // Trigger revalidation
      result.current.mutate()

      // Should still show old data immediately (stale-while-revalidate)
      expect(result.current.dashboard).toEqual(mockData1.data)

      // Wait for revalidation to complete
      await waitFor(() => {
        expect(result.current.dashboard).toEqual(mockData2.data)
      })

      expect(mockFetch).toHaveBeenCalledTimes(2)
    })
  })
})
