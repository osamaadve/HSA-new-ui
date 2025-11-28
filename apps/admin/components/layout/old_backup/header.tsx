'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { SearchInput } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { UserMenu } from '@/components/auth/user-menu'
import { useTenant, useTenantBranding } from '@/lib/tenant-context'
import { useAuth } from '@/app/providers'

interface HeaderProps {
  title?: string
  subtitle?: string
  actions?: React.ReactNode
}

export function Header({ title, subtitle, actions }: HeaderProps) {
  const { user } = useAuth()
  const { tenant } = useTenant()
  const { primaryColor } = useTenantBranding()
  const [searchQuery, setSearchQuery] = useState('')

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (searchQuery.trim()) {
      // Implement search functionality
      console.log('Searching for:', searchQuery)
    }
  }

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-16 items-center justify-between px-4">
        {/* Left side - Title and breadcrumbs */}
        <div className="flex items-center space-x-4">
          {title && (
            <div>
              <h1 className="text-xl font-semibold text-foreground">{title}</h1>
              {subtitle && (
                <p className="text-sm text-muted-foreground">{subtitle}</p>
              )}
            </div>
          )}
        </div>

        {/* Center - Search */}
        <div className="flex-1 max-w-md mx-8">
          <form onSubmit={handleSearch}>
            <SearchInput
              placeholder="Search tickets, users, or teams..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full"
            />
          </form>
        </div>

        {/* Right side - Actions and user menu */}
        <div className="flex items-center space-x-4">
          {/* Notifications */}
          <Button variant="ghost" size="icon" className="relative">
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 17h5l-5 5v-5zM10.07 2.82l3.936 3.936c.374.375.586.884.586 1.414V19a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h3.93c.53 0 1.039.211 1.414.586l.726.726z"
              />
            </svg>
            {/* Notification badge */}
            <span className="absolute -top-1 -right-1 h-4 w-4 rounded-full bg-red-500 text-[10px] font-medium text-white flex items-center justify-center">
              3
            </span>
          </Button>

          {/* Quick actions */}
          <Button variant="ghost" size="icon">
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 6v6m0 0v6m0-6h6m-6 0H6"
              />
            </svg>
          </Button>

          {/* Theme toggle */}
          <Button variant="ghost" size="icon">
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z"
              />
            </svg>
          </Button>

          {/* Custom actions */}
          {actions}

          {/* Tenant info badge */}
          {tenant && (
            <Badge variant="outline" className="hidden md:flex">
              {tenant.name}
            </Badge>
          )}

          {/* User menu */}
          <UserMenu />
        </div>
      </div>

      {/* Tenant status bar (if needed) */}
      {tenant?.mode === 'multi' && (
        <div className="border-t bg-muted/50 px-4 py-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              Multi-location mode • {tenant.subscription_tier} plan
            </span>
            <div className="flex items-center space-x-2">
              <span className="text-muted-foreground">Status:</span>
              <Badge variant="success" size="sm">Active</Badge>
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
