"use client"

import * as React from "react"
import { LogOut, User } from "lucide-react"
import { useRouter } from "next/navigation"

import { Breadcrumb, type BreadcrumbItem } from "@/components/layout/breadcrumb"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ThemeToggle } from "@/components/ui/theme-toggle"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useAuth } from "@/app/providers"
import { NotificationBell } from "@/components/realtime/notification-bell"
import { AgentTeamBadge } from "@/components/layout/agent-team-badge"

interface HeaderProps {
  title: string
  description?: string
  breadcrumbs: BreadcrumbItem[]
  onSearch?: (value: string) => void
  actions?: React.ReactNode
}

export const AppHeader = ({
  title,
  description,
  breadcrumbs,
  onSearch,
  actions,
}: HeaderProps) => {
  const [query, setQuery] = React.useState("")
  const { user, signOut, loading } = useAuth()
  const router = useRouter()

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (onSearch) {
      onSearch(query)
    } else {
      console.info("Global search query:", query)
    }
  }

  const handleLogout = async () => {
    try {
      // Call signOut from auth provider
      await signOut()

      // Clear any local storage data
      if (typeof window !== 'undefined') {
        localStorage.removeItem('user')
        localStorage.removeItem('session')
        // Clear any other app-specific storage if needed
      }

      // Force redirect to login page
      router.push('/login')
      router.refresh()
    } catch (error) {
      console.error('Logout error:', error)
      // Force redirect even on error
      router.push('/login')
      router.refresh()
    }
  }

  // Get user initials for fallback
  const getUserInitials = () => {
    if (!user) return "U"
    const name = user.name || user.email
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur-xl">
      <div className="flex flex-col gap-4 px-4 py-3 lg:px-8">
        <div className="flex flex-col gap-2">
          <Breadcrumb items={breadcrumbs} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-foreground">
                {title}
              </h1>
              {description ? (
                <p className="text-sm text-muted-foreground">{description}</p>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              {actions}

              {/* Agent's Team Name Badge */}
              <AgentTeamBadge />

              <ThemeToggle />
              <NotificationBell />

              {/* User Profile Dropdown */}
              {loading ? (
                <Avatar>
                  <AvatarFallback className="animate-pulse bg-muted" />
                </Avatar>
              ) : user ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="relative h-10 w-10 rounded-full p-0">
                      <Avatar>
                        <AvatarImage
                          src={user.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${user.name || user.email}`}
                          alt={user.name || user.email}
                        />
                        <AvatarFallback>{getUserInitials()}</AvatarFallback>
                      </Avatar>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent className="w-56" align="end" forceMount>
                    <DropdownMenuLabel className="font-normal">
                      <div className="flex flex-col space-y-1">
                        <p className="text-sm font-medium leading-none">
                          {user.name || "User"}
                        </p>
                        <p className="text-xs leading-none text-muted-foreground">
                          {user.email}
                        </p>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleLogout} className="cursor-pointer">
                      <LogOut className="mr-2 h-4 w-4" />
                      <span>Log out</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Avatar>
                  <AvatarFallback>
                    <User className="h-4 w-4" />
                  </AvatarFallback>
                </Avatar>
              )}
            </div>
          </div>
        </div>
        {/* Removed search bar - preserved for reuse */}
        {/* <form className="flex flex-col gap-3 lg:flex-row lg:items-center" onSubmit={handleSubmit}>
          <div className="w-full lg:max-w-lg">
            <Input
              label="البحث الفوري"
              placeholder="اكتب سؤالاً للذكاء الاصطناعي أو ابحث عن كيان..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              leftIcon={<span className="text-xs text-muted-foreground">⌘K</span>}
            />
          </div>
          <Button type="submit" className="w-full lg:w-auto">
            ابحث في المساحة
          </Button>
        </form> */}
      </div>
    </header>
  )
}

