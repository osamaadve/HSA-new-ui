/**
 * Support Manager Layout (Server Component)
 * 
 * Main layout for support manager pages.
 * - Reads auth/tenant info from middleware headers (no client-side auth checks)
 * - Role access is enforced by middleware
 * - Provides manager-specific navigation via ManagerShell
 */

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { ManagerShell } from './manager-shell'

export default async function ManagerLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const headersList = await headers()
  
  // Read auth info from middleware headers (already validated by middleware)
  const userId = headersList.get('x-user-id')
  const userRole = headersList.get('x-user-role')
  const tenantName = headersList.get('x-tenant-name')
  
  // Middleware already handles auth redirects, but double-check for safety
  if (!userId) {
    redirect('/login')
  }
  
  // Middleware handles role-based routing, but verify for safety
  const allowedRoles = ['support_manager', 'system_admin']
  if (userRole && !allowedRoles.includes(userRole)) {
    redirect('/unauthorized')
  }
  
  // Decode tenant name from header (was URL-encoded in middleware)
  const decodedTenantName = tenantName ? decodeURIComponent(tenantName) : ''
  
  return (
    <ManagerShell 
      tenantName={decodedTenantName} 
      userRole={userRole || 'support_manager'}
    >
      {children}
    </ManagerShell>
  )
}

