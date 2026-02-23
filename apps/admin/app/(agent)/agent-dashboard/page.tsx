/**
 * Agent Dashboard Page (Server Component)
 * 
 * Overview dashboard for support agents showing:
 * - Server-side data fetching for fast initial load
 * - KPI cards (assigned tickets, in progress, resolved today, SLA at risk)
 * - SLA compliance widget
 * - Urgent tickets list
 * - Ticket distribution chart
 */

import { headers } from 'next/headers'
import { AgentDashboardContent } from './agent-dashboard-content'

const defaultStats = {
  assigned_tickets: 0,
  in_progress: 0,
  resolved_today: 0,
  sla_at_risk: 0,
  urgent_tickets: [],
  distribution: { open: 0, in_progress: 0, pending: 0, resolved: 0 },
  agent_name: '',
  team_name: null,
  team_id: null,
  sla_stats: undefined,
  district_id: null,
  district_name: null
}

async function fetchAgentDashboard() {
  const headersList = await headers()
  const host = headersList.get('host') || 'localhost:3000'
  const isLocalhost = host.includes('localhost') || host.includes('127.0.0.1')
  const protocol = isLocalhost ? 'http' : 'https'
  const baseUrl = `${protocol}://${host}`

  try {
    const response = await fetch(`${baseUrl}/api/agent/dashboard`, {
      headers: { cookie: headersList.get('cookie') || '' },
      cache: 'no-store',
    })

    if (response.ok) {
      const result = await response.json()
      return { ...defaultStats, ...(result.data || result) }
    }
  } catch (error) {
    console.error('Error fetching agent dashboard:', error)
  }

  return defaultStats
}

// Server Component - data is fetched on the server before rendering
export default async function AgentDashboardPage() {
  const stats = await fetchAgentDashboard()

  return <AgentDashboardContent initialStats={stats} />
}
