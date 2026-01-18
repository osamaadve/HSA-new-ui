import { NavigationLink } from "@/components/ui/navigation-link"
import { ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"

export interface BreadcrumbItem {
  label: string
  href?: string
}

interface BreadcrumbProps {
  items: BreadcrumbItem[]
  className?: string
}

export const Breadcrumb = ({ items, className }: BreadcrumbProps) => {
  if (!items || items.length === 0) {
    return null
  }

  return (
    <nav aria-label="Breadcrumb" className={cn("flex items-center gap-2 text-sm text-muted-foreground", className)}>
      {items.map((item, index) => {
        const isLast = index === items.length - 1
        const content = item.href && !isLast ? (
          <NavigationLink href={item.href} className="transition hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            {item.label}
          </NavigationLink>
        ) : (
          <span className={cn(isLast ? "text-foreground font-semibold" : "")} aria-current={isLast ? "page" : undefined}>
            {item.label}
          </span>
        )
        return (
          <div key={`${item.label}-${index}`} className="flex items-center gap-2">
            {content}
            {!isLast ? <ChevronRight className="h-4 w-4 text-border" aria-hidden /> : null}
          </div>
        )
      })}
    </nav>
  )
}

