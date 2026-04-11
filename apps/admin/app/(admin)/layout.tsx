/**
 * System Admin Layout (Server Component)
 * 
 * PERFORMANCE: Shared layout for all system admin pages.
 * The AdminShell persists across page navigations, preventing
 * full re-renders of sidebar and header on every route change.
 */

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { AdminShell } from './admin-shell'

export default async function AdminLayout({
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
  
  // Only system_admin can access these pages
  if (userRole !== 'system_admin') {
    redirect('/unauthorized')
  }
  
  return (
    <AdminShell userRole={userRole}>
      {children}
    </AdminShell>
  )
}
