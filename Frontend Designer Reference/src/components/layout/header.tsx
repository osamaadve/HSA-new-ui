"use client"

import * as React from "react"
import { Bell } from "lucide-react"

import { Breadcrumb, type BreadcrumbItem } from "@/components/layout/breadcrumb"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ThemeToggle } from "@/components/ui/theme-toggle"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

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

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (onSearch) {
      onSearch(query)
    } else {
      console.info("Global search query:", query)
    }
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
              <ThemeToggle />
              <Button variant="ghost" size="icon" aria-label="Notifications">
                <Bell className="h-5 w-5" />
              </Button>
              <Avatar label="Profile menu">
                <AvatarImage src="https://i.pravatar.cc/80" alt="User avatar" />
                <AvatarFallback name="Admin User" />
              </Avatar>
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

