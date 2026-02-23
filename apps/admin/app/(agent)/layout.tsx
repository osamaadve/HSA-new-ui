/**
 * Support Agent Layout (Server Component)
 * 
 * Main layout for support agent pages.
 * - Reads auth info from middleware headers (no client-side auth checks)
 * - Role access is enforced by middleware
 * - Provides agent-specific navigation via AgentShell
 * - Knowledge Base search widget included in shell
 */

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { AgentShell } from './agent-shell'

export default async function AgentLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const headersList = await headers()
  
  // Read auth info from middleware headers (already validated by middleware)
  const userId = headersList.get('x-user-id')
  const userRole = headersList.get('x-user-role')
  
  // Middleware already handles auth redirects, but double-check for safety
  if (!userId) {
    redirect('/login')
  }
  
  // Middleware handles role-based routing, but verify for safety
  const allowedRoles = ['support_agent', 'support_manager', 'system_admin']
  if (userRole && !allowedRoles.includes(userRole)) {
    redirect('/unauthorized')
  }
  
  return (
    <AgentShell userRole={userRole || 'support_agent'}>
      {children}
    </AgentShell>
  )
}
