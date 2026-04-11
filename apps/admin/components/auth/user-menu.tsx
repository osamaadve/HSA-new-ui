'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { Button } from '@/components/ui/button'
import { Badge, RoleBadge } from '@/components/ui/badge'
import { useAuth } from '@/app/providers'
import { useTenant, useTenantBranding } from '@/lib/tenant-context'
import { useBranding } from '@/lib/branding/branding-context'
import { useTenantSlug, tenantHref } from '@/lib/hooks/use-tenant-slug'
import { 
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function UserMenu() {
  const { user, signOut } = useAuth()
  const { tenant } = useTenant()
  const { primaryColor } = useTenantBranding()
  const { branding } = useBranding()
  const { tenantSlug } = useTenantSlug()
  const router = useRouter()
  const [isLoading, setIsLoading] = useState(false)

  if (!user) return null

  const handleSignOut = async () => {
    setIsLoading(true)
    try {
      await signOut()
      // Redirect to tenant landing page if tenant-scoped, otherwise root
      window.location.href = tenantSlug ? `/${tenantSlug}` : '/'
    } catch (error) {
      console.error('Sign out error:', error)
      setIsLoading(false)
    }
  }

  const handleProfileClick = () => {
    router.push(tenantHref('/profile', tenantSlug))
  }

  const handleSettingsClick = () => {
    router.push(tenantHref('/settings', tenantSlug))
  }

  const getInitials = (name?: string, email?: string) => {
    if (name) {
      return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    }
    return email?.charAt(0).toUpperCase() || 'U'
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button 
          variant="ghost" 
          className="relative h-10 w-10 rounded-full"
          style={{ 
            backgroundColor: user.avatar_url ? 'transparent' : primaryColor,
            color: user.avatar_url ? 'inherit' : 'white'
          }}
        >
          {user.avatar_url ? (
            <Image
              src={user.avatar_url}
              alt={user.name || 'User'}
              width={40}
              height={40}
              className="h-10 w-10 rounded-full object-cover"
            />
          ) : (
            <span className="text-sm font-medium">
              {getInitials(user.name, user.email)}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      
      <DropdownMenuContent className="w-80 p-0" align="end">
        {/* User Info Header */}
        <div className="p-4 bg-background ">
          <div className="flex items-center space-x-3">
            <div 
              className="h-12 w-12 rounded-full flex items-center justify-center text-primary-foreground font-medium"
              style={{ backgroundColor: primaryColor }}
            >
              {user.avatar_url ? (
                <Image
                  src={user.avatar_url}
                  alt={user.name || 'User'}
                  width={48}
                  height={48}
                  className="h-12 w-12 rounded-full object-cover"
                />
              ) : (
                <span>{getInitials(user.name, user.email)}</span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground dark:text-primary-foreground truncate">
                {user.name || 'User'}
              </p>
              <p className="text-xs text-muted-foreground dark:text-muted-foreground truncate">
                {user.email}
              </p>
              <div className="mt-1">
                <RoleBadge role={user.role as 'system_admin' | 'support_manager' | 'support_agent' | 'customer'} size="sm" />
              </div>
            </div>
          </div>
        </div>

        <DropdownMenuSeparator />

        {/* Tenant Info */}
        {tenant && (
          <>
            <div className="p-3 border-b border-border dark:border-foreground/70">
              <DropdownMenuLabel className="text-xs font-medium text-muted-foreground dark:text-muted-foreground uppercase tracking-wider">
                Current Tenant
              </DropdownMenuLabel>
              <div className="mt-1 flex items-center justify-between">
                <span className="text-sm font-medium text-foreground dark:text-primary-foreground">
                  {tenant.name}
                </span>
                <Badge variant="outline" size="sm">
                  {tenant.mode === 'multi' ? 'Multi-location' : 'Single-location'}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground dark:text-muted-foreground mt-1">
                {tenant.subscription_tier.charAt(0).toUpperCase() + tenant.subscription_tier.slice(1)} Plan
              </p>
            </div>
            <DropdownMenuSeparator />
          </>
        )}

        {/* Menu Items */}
        <div className="p-1">
          <DropdownMenuItem 
            className="flex items-center px-3 py-2 text-sm cursor-pointer hover:bg-muted dark:hover:bg-foreground/80 rounded-md"
            onClick={handleProfileClick}
          >
            <svg className="me-3 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            Profile Settings
          </DropdownMenuItem>

          {(user.role === 'system_admin' || user.role === 'support_manager') && (
            <DropdownMenuItem 
              className="flex items-center px-3 py-2 text-sm cursor-pointer hover:bg-muted dark:hover:bg-foreground/80 rounded-md"
              onClick={handleSettingsClick}
            >
              <svg className="me-3 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              Tenant Settings
            </DropdownMenuItem>
          )}

          <DropdownMenuItem 
            className="flex items-center px-3 py-2 text-sm cursor-pointer hover:bg-muted dark:hover:bg-foreground/80 rounded-md"
            onClick={() => router.push(tenantHref('/help', tenantSlug))}
          >
            <svg className="me-3 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            Help & Support
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem 
            className="flex items-center px-3 py-2 text-sm cursor-pointer hover:bg-destructive/10 dark:hover:bg-destructive/30 text-destructive dark:text-destructive rounded-md"
            onClick={handleSignOut}
            disabled={isLoading}
          >
            {isLoading ? (
              <div className="me-3 h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <svg className="me-3 h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
              </svg>
            )}
            {isLoading ? 'Signing out...' : 'Sign Out'}
          </DropdownMenuItem>
        </div>

        {/* Footer */}
        <div className="p-3 bg-background  text-center">
          <p className="text-xs text-muted-foreground dark:text-muted-foreground">
            {branding.platform_name_en} v{process.env.NEXT_PUBLIC_APP_VERSION || '1.0.0'}
          </p>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
