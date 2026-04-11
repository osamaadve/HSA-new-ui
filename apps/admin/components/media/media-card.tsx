"use client"

import NextImage from "next/image"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import {
  Image, Video, FileText, Music, File, ExternalLink,
  MoreHorizontal, Pencil, Trash2, Eye, Check,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { STORAGE_BUCKET } from "@/lib/media/constants"

export interface MediaFileItem {
  id: string
  file_name: string
  original_file_name: string
  file_path: string | null
  file_size: number
  mime_type: string
  file_type: "image" | "video" | "document" | "audio" | "other"
  width: number | null
  height: number | null
  alt_text_ar: string | null
  alt_text_en: string | null
  title_ar: string | null
  title_en: string | null
  source_type: "upload" | "external_url"
  external_url: string | null
  tags: string[]
  is_public: boolean
  is_active: boolean
  created_at: string
  updated_at: string
  deleted_at: string | null
  category_name_en: string | null
  category_name_ar: string | null
  category_slug: string | null
  category_icon: string | null
  folder_name: string | null
}

const FILE_TYPE_ICONS: Record<string, React.ElementType> = {
  image: Image,
  video: Video,
  document: FileText,
  audio: Music,
  other: File,
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B"
  const k = 1024
  const sizes = ["B", "KB", "MB", "GB"]
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
}

function getPublicUrl(filePath: string): string {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
  return `${supabaseUrl}/storage/v1/object/public/${STORAGE_BUCKET}/${filePath}`
}

function getFileTypeColor(type: string): string {
  switch (type) {
    case "image": return "bg-primary/10 text-primary"
    case "video": return "bg-accent/10 text-accent"
    case "document": return "bg-warning/10 text-warning"
    case "audio": return "bg-success/10 text-success"
    default: return "bg-muted text-muted-foreground"
  }
}

interface MediaCardProps {
  file: MediaFileItem
  selected?: boolean
  selectable?: boolean
  onSelect?: (file: MediaFileItem) => void
  onClick?: (file: MediaFileItem) => void
  onEdit?: (file: MediaFileItem) => void
  onDelete?: (file: MediaFileItem) => void
  viewMode?: "grid" | "list"
}

export function MediaCard({
  file,
  selected = false,
  selectable = false,
  onSelect,
  onClick,
  onEdit,
  onDelete,
  viewMode = "grid",
}: MediaCardProps) {
  const Icon = FILE_TYPE_ICONS[file.file_type] || File
  const thumbnailUrl = file.source_type === "external_url"
    ? file.external_url
    : file.file_path
      ? getPublicUrl(file.file_path)
      : null

  const handleClick = () => {
    if (selectable && onSelect) {
      onSelect(file)
    } else if (onClick) {
      onClick(file)
    }
  }

  if (viewMode === "list") {
    return (
      <div
        className={cn(
          "group flex items-center gap-3 rounded-xl bg-card p-3 shadow-sm transition-all hover:shadow-md cursor-pointer animate-slide-up",
          selected && "border-primary bg-primary/5 ring-1 ring-primary/20",
        )}
        onClick={handleClick}
      >
        {selectable && (
          <div className={cn(
            "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors",
            selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/30",
          )}>
            {selected && <Check className="h-3 w-3" />}
          </div>
        )}

        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
          {file.file_type === "image" && thumbnailUrl ? (
            <NextImage src={thumbnailUrl} alt={file.alt_text_en || file.original_file_name} width={40} height={40} className="h-full w-full object-cover" unoptimized />
          ) : (
            <Icon className={cn("h-5 w-5", getFileTypeColor(file.file_type))} />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{file.title_en || file.original_file_name}</p>
          <p className="text-xs text-muted-foreground">
            {formatFileSize(file.file_size)}
            {file.category_name_en && ` · ${file.category_name_en}`}
          </p>
        </div>

        <Badge variant="outline" size="sm" className="shrink-0">
          {file.file_type}
        </Badge>

        {file.source_type === "external_url" && (
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        )}

        {(onEdit || onDelete) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
              <button className="rounded-lg p-1.5 opacity-0 transition-opacity hover:bg-muted group-hover:opacity-100">
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {onClick && (
                <DropdownMenuItem onClick={() => onClick(file)}>
                  <Eye className="me-2 h-4 w-4" /> عرض التفاصيل
                </DropdownMenuItem>
              )}
              {onEdit && (
                <DropdownMenuItem onClick={() => onEdit(file)}>
                  <Pencil className="me-2 h-4 w-4" /> تعديل
                </DropdownMenuItem>
              )}
              {onDelete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive" onClick={() => onDelete(file)}>
                    <Trash2 className="me-2 h-4 w-4" /> حذف
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    )
  }

  return (
    <div
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-2xl bg-card shadow-card-soft transition-all cursor-pointer animate-slide-up",
        selected && "border-primary bg-primary/5 ring-2 ring-primary/20",
      )}
      onClick={handleClick}
    >
      {selectable && (
        <div className={cn(
          "absolute start-3 top-3 z-10 flex h-6 w-6 items-center justify-center rounded-lg border-2 transition-all",
          selected
            ? "border-primary bg-primary text-primary-foreground shadow-sm"
            : "border-white/70 bg-white/50 opacity-0 backdrop-blur-sm group-hover:opacity-100",
        )}>
          {selected && <Check className="h-3.5 w-3.5" />}
        </div>
      )}

      {file.source_type === "external_url" && (
        <div className="absolute end-3 top-3 z-10 rounded-full bg-black/40 p-1 backdrop-blur-sm">
          <ExternalLink className="h-3 w-3 text-white" />
        </div>
      )}

      <div className="relative aspect-square w-full overflow-hidden bg-muted">
        {file.file_type === "image" && thumbnailUrl ? (
          <NextImage
            src={thumbnailUrl}
            alt={file.alt_text_en || file.original_file_name}
            fill
            className="object-cover transition-transform group-hover:scale-105"
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
            unoptimized
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <div className={cn("rounded-2xl p-4", getFileTypeColor(file.file_type))}>
              <Icon className="h-10 w-10" />
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3">
        <p className="truncate text-sm font-medium leading-tight">
          {file.title_en || file.original_file_name}
        </p>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span>{formatFileSize(file.file_size)}</span>
          {file.width && file.height && (
            <>
              <span>·</span>
              <span>{file.width}×{file.height}</span>
            </>
          )}
        </div>
      </div>

      {(onEdit || onDelete) && (
        <div className="absolute bottom-3 end-3 opacity-0 transition-opacity group-hover:opacity-100">
          <DropdownMenu>
            <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
              <button className="rounded-lg bg-card/90 p-1.5 shadow-sm backdrop-blur-sm hover:bg-muted">
                <MoreHorizontal className="h-4 w-4" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {onClick && (
                <DropdownMenuItem onClick={() => onClick(file)}>
                  <Eye className="me-2 h-4 w-4" /> عرض التفاصيل
                </DropdownMenuItem>
              )}
              {onEdit && (
                <DropdownMenuItem onClick={() => onEdit(file)}>
                  <Pencil className="me-2 h-4 w-4" /> تعديل
                </DropdownMenuItem>
              )}
              {onDelete && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem className="text-destructive" onClick={() => onDelete(file)}>
                    <Trash2 className="me-2 h-4 w-4" /> حذف
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  )
}

export { formatFileSize, getPublicUrl }
