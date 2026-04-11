"use client"

import { cn } from "@/lib/utils"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Briefcase, ShoppingBag, User, FileText, MessageCircle,
  Paperclip, Palette, Video, Folder, LayoutGrid,
} from "lucide-react"

export interface MediaCategory {
  id: string
  name_ar: string
  name_en: string
  slug: string
  icon: string | null
  color: string | null
  is_system: boolean
  file_count: number
}

const ICON_MAP: Record<string, React.ElementType> = {
  briefcase: Briefcase,
  "shopping-bag": ShoppingBag,
  user: User,
  "file-text": FileText,
  "message-circle": MessageCircle,
  paperclip: Paperclip,
  palette: Palette,
  video: Video,
  folder: Folder,
}

interface MediaCategoryFilterProps {
  categories: MediaCategory[]
  loading?: boolean
  activeSlug: string | null
  onChange: (slug: string | null) => void
}

export function MediaCategoryFilter({
  categories,
  loading = false,
  activeSlug,
  onChange,
}: MediaCategoryFilterProps) {
  if (loading) {
    return (
      <div className="flex gap-2 overflow-x-auto pb-1">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-28 shrink-0 rounded-full" />
        ))}
      </div>
    )
  }

  const totalCount = categories.reduce((sum, c) => sum + (c.file_count || 0), 0)

  return (
    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
      <button
        onClick={() => onChange(null)}
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-all",
          activeSlug === null
            ? "bg-primary text-primary-foreground shadow-sm"
            : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground",
        )}
      >
        <LayoutGrid className="h-3.5 w-3.5" />
        <span>الكل</span>
        <span className="ms-0.5 rounded-full bg-background/20 px-1.5 text-xs">
          {totalCount}
        </span>
      </button>

      {categories.map((cat) => {
        const IconComponent = ICON_MAP[cat.icon || ""] || Folder
        const isActive = activeSlug === cat.slug

        return (
          <button
            key={cat.id}
            onClick={() => onChange(cat.slug)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium transition-all",
              isActive
                ? "bg-primary text-primary-foreground shadow-sm"
                : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground",
            )}
          >
            <IconComponent className="h-3.5 w-3.5" />
            <span>{cat.name_ar}</span>
            {cat.file_count > 0 && (
              <span className={cn(
                "rounded-full px-1.5 text-xs",
                isActive ? "bg-background/20" : "bg-background/50",
              )}>
                {cat.file_count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
