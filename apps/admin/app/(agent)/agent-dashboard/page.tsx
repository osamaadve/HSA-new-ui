/**
 * Agent Dashboard Page (Server Component)
 * 
 * Overview dashboard for support agents showing:
 * - KPI cards (assigned tickets, in progress, resolved today, SLA at risk)
 * - SLA compliance widget
 * - Urgent tickets list
 * - Ticket distribution chart
 */

import { headers } from 'next/headers'
import { AgentDashboardContent } from './agent-dashboard-content'

// Default empty stats for fallback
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

// Server-side data fetching
async function fetchAgentDashboard() {
  try {
    const headersList = await headers()
    const host = headersList.get('host') || 'localhost:3000'
    const protocol = process.env.NODE_ENV === 'development' ? 'http' : 'https'
    
    const response = await fetch(`${protocol}://${host}/api/agent/dashboard`, {
      headers: {
        cookie: headersList.get('cookie') || '',
      },
      cache: 'no-store',
    })
    
    if (!response.ok) {
      console.error('Failed to fetch agent dashboard:', response.status)
      return defaultStats
    }
    
    const result = await response.json()
    return result.data || result || defaultStats
  } catch (error) {
    console.error('Error fetching agent dashboard:', error)
    return defaultStats
  }
}

export default async function AgentDashboardPage() {
  const stats = await fetchAgentDashboard()
  return <AgentDashboardContent initialStats={stats} />
}
