/**
 * Tenants Page (Server Component)
 * 
 * Server-side data fetching for initial tenant list load.
 * All interactivity handled by TenantsContent client component.
 */

import { headers } from 'next/headers'
import { TenantsContent } from './tenants-content'
import { AdminProtectedPage } from '@/components/auth/admin-protected-page'

async function fetchInitialTenants() {
  const headersList = await headers()
  const host = headersList.get('host') || 'localhost:3000'
  // Use HTTP for localhost even in production mode (local testing)
  const isLocalhost = host.includes('localhost') || host.includes('127.0.0.1')
  const protocol = isLocalhost ? 'http' : 'https'
  const baseUrl = `${protocol}://${host}`

  try {
    const response = await fetch(`${baseUrl}/api/admin/tenants`, {
      headers: { cookie: headersList.get('cookie') || '' },
      cache: 'no-store',
    })

    if (response.ok) {
      const data = await response.json()
      return data.tenants || []
    }
  } catch (error) {
    console.error('Error fetching tenants:', error)
  }

  return []
}

// Server Component - data is fetched on the server before rendering
export default async function TenantsPage() {
  const tenants = await fetchInitialTenants()

  return (
    <AdminProtectedPage permission="tenants.view">
      <TenantsContent initialTenants={tenants} />
    </AdminProtectedPage>
  )
}
