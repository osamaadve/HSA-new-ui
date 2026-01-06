'use client'

import { ProtectedRoute } from '@/components/auth/protected-route'

interface DashboardLayoutProps {
  children: React.ReactNode
}

export default function DashboardLayout({ children }: DashboardLayoutProps) {
  return (
    <ProtectedRoute>
      <div className="flex min-h-screen bg-background">
        {/* Main content - simplified for now */}
        <div className="flex flex-1 flex-col">
          {/* Page content */}
          <main className="flex-1 p-6">
            {children}
          </main>
        </div>
      </div>
    </ProtectedRoute>
  )
}
