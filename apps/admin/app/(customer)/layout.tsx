/**
 * Customer Portal Layout (Server Component)
 * 
 * Main layout for customer-scoped pages.
 * - Reads auth info from middleware headers (no client-side auth checks)
 * - Role access is enforced by middleware
 * - Provides customer-specific navigation via CustomerShell
 * - Includes ChatWidget for customer support
 */

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { CustomerShell } from './customer-shell'

export default async function CustomerLayout({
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
  
  // Customer layout is only for customers
  // Middleware handles role-based routing, but verify for safety
  if (userRole && userRole !== 'customer') {
    redirect('/unauthorized')
  }
  
  return (
    <CustomerShell userRole={userRole || 'customer'}>
      {children}
    </CustomerShell>
  )
}
