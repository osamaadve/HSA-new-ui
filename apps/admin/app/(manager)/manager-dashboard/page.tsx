/**
 * Enhanced Manager Dashboard Page (Server Component)
 * 
 * Premium overview for support managers:
 * - Server-side data fetching for fast initial load
 * - Animated KPI cards with sparklines and trend indicators
 * - Interactive ticket trends chart
 * - Team performance with workload visualization
 * - Real-time updates via client component
 */

import { headers } from 'next/headers'
import { ManagerDashboardContent } from './manager-dashboard-content'

// Server-side data fetching
async function fetchManagerDashboard() {
  const headersList = await headers()
  const host = headersList.get('host') || 'localhost:3000'
  const isLocalhost = host.includes('localhost') || host.includes('127.0.0.1')
  const protocol = isLocalhost ? 'http' : 'https'
  const baseUrl = `${protocol}://${host}`

  // Default empty data structure
  const defaultData = {
    kpis: {
      total_tickets: 0,
      total_tickets_trend: 0,
      open_tickets: 0,
      open_tickets_trend: 0,
      avg_response_time: '-',
      response_time_trend: 0,
      satisfaction_rate: 0,
      satisfaction_trend: 0,
    },
    ticket_trends: [],
    team_performance: [],
    alerts: {
      sla_breaches: 0,
      escalations: 0,
      overloaded_agents: 0,
    },
    sla_stats: undefined,
    tickets_by_district: [],
    tickets_by_section: [],
  }

  try {
    const response = await fetch(`${baseUrl}/api/manager/dashboard`, {
      headers: { cookie: headersList.get('cookie') || '' },
      cache: 'no-store',
    })

    if (response.ok) {
      const result = await response.json()
      return result.data || result || defaultData
    }
  } catch (error) {
    console.error('Error fetching manager dashboard:', error)
  }

  return defaultData
}

// Server Component - data is fetched on the server before rendering
export default async function ManagerDashboardPage() {
  const data = await fetchManagerDashboard()

  return <ManagerDashboardContent initialData={data} />
}
