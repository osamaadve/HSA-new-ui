"use client"

import { useState } from "react"
import NextImage from "next/image"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Image, X, Plus,
} from "lucide-react"
import { MediaPickerDialog } from "./media-picker-dialog"
import { type MediaFileItem, formatFileSize, getPublicUrl } from "./media-card"

interface MediaPickerInlineProps {
  value?: MediaFileItem | null
  onChange: (file: MediaFileItem | null) => void
  fileTypeFilter?: string
  label?: string
  placeholder?: string
  className?: string
  apiBasePath?: string
}

export function MediaPickerInline({
  value,
  onChange,
  fileTypeFilter,
  label,
  placeholder = "اختر ملف وسائط",
  className,
  apiBasePath,
}: MediaPickerInlineProps) {
  const [pickerOpen, setPickerOpen] = useState(false)

  const thumbnailUrl = value
    ? value.source_type === "external_url"
      ? value.external_url
      : value.file_path
        ? getPublicUrl(value.file_path)
        : null
    : null

  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <label className="text-sm font-medium">{label}</label>
      )}

      {value ? (
        <div className="group relative flex items-center gap-3 rounded-xl bg-card shadow-sm p-2.5 transition-all hover:shadow-md">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted">
            {value.file_type === "image" && thumbnailUrl ? (
              <NextImage
                src={thumbnailUrl}
                alt={value.alt_text_en || value.original_file_name}
                width={48}
                height={48}
                className="h-full w-full object-cover"
                unoptimized
              />
            ) : (
              /* eslint-disable-next-line jsx-a11y/alt-text */
              <Image className="h-5 w-5 text-muted-foreground" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">
              {value.title_en || value.original_file_name}
            </p>
            <p className="text-xs text-muted-foreground">
              {formatFileSize(value.file_size)}
              {value.source_type === "external_url" && " · رابط خارجي"}
            </p>
          </div>

          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={() => setPickerOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
              onClick={() => onChange(null)}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setPickerOpen(true)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border py-6 text-sm text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
        >
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image className="h-5 w-5" />
          <span>{placeholder}</span>
        </button>
      )}

      <MediaPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        onSelect={(files) => {
          if (files.length > 0) onChange(files[0])
        }}
        maxSelect={1}
        fileTypeFilter={fileTypeFilter}
        apiBasePath={apiBasePath}
      />
    </div>
  )
}
