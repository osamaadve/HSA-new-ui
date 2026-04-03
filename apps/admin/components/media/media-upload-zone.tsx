"use client"

import { useCallback, useRef, useState } from "react"
import { cn } from "@/lib/utils"
import { Upload, X, Loader2, CheckCircle2, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import {
  ALL_ALLOWED_MIME_TYPES,
  getMaxFileSize,
  MEDIA_SIZE_LIMITS,
} from "@/lib/media/constants"
import { formatFileSize } from "./media-card"

interface UploadingFile {
  id: string
  file: File
  progress: number
  status: "pending" | "uploading" | "done" | "error"
  error?: string
}

interface MediaUploadZoneProps {
  categorySlug?: string | null
  categoryId?: string | null
  folderId?: string | null
  onUploadComplete?: () => void
  multiple?: boolean
  accept?: string
  compact?: boolean
  apiBasePath?: string
}

export function MediaUploadZone({
  categorySlug,
  categoryId,
  folderId,
  onUploadComplete,
  multiple = true,
  accept,
  compact = false,
  apiBasePath = "/api/manager/media",
}: MediaUploadZoneProps) {
  const [isDragging, setIsDragging] = useState(false)
  const [uploads, setUploads] = useState<UploadingFile[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  const validateFile = (file: File): string | null => {
    if (!ALL_ALLOWED_MIME_TYPES.includes(file.type as typeof ALL_ALLOWED_MIME_TYPES[number])) {
      return `نوع الملف ${file.type} غير مسموح`
    }
    const maxSize = getMaxFileSize(file.type)
    if (file.size > maxSize) {
      return `حجم الملف ${formatFileSize(file.size)} يتجاوز الحد ${formatFileSize(maxSize)}`
    }
    return null
  }

  const uploadFile = useCallback(async (uploadItem: UploadingFile) => {
    setUploads((prev) =>
      prev.map((u) => u.id === uploadItem.id ? { ...u, status: "uploading", progress: 10 } : u)
    )

    try {
      const formData = new FormData()
      formData.append("file", uploadItem.file)
      if (categorySlug) formData.append("category_slug", categorySlug)
      if (categoryId) formData.append("category_id", categoryId)
      if (folderId) formData.append("folder_id", folderId)

      setUploads((prev) =>
        prev.map((u) => u.id === uploadItem.id ? { ...u, progress: 40 } : u)
      )

      const response = await fetch(apiBasePath, {
        method: "POST",
        body: formData,
      })

      setUploads((prev) =>
        prev.map((u) => u.id === uploadItem.id ? { ...u, progress: 80 } : u)
      )

      const data = await response.json()

      if (!response.ok || data.error) {
        throw new Error(data.error || "فشل في رفع الملف")
      }

      setUploads((prev) =>
        prev.map((u) => u.id === uploadItem.id ? { ...u, status: "done", progress: 100 } : u)
      )
    } catch (error) {
      setUploads((prev) =>
        prev.map((u) =>
          u.id === uploadItem.id
            ? { ...u, status: "error", error: error instanceof Error ? error.message : "فشل في الرفع" }
            : u
        )
      )
    }
  }, [apiBasePath, categorySlug, categoryId, folderId])

  const bulkUpload = useCallback(async (items: UploadingFile[]) => {
    // Mark all as uploading
    const ids = items.map((u) => u.id)
    setUploads((prev) =>
      prev.map((u) => ids.includes(u.id) ? { ...u, status: "uploading", progress: 30 } : u)
    )

    try {
      const formData = new FormData()
      for (const item of items) {
        formData.append("files", item.file)
      }
      if (categorySlug) formData.append("category_slug", categorySlug)
      if (categoryId) formData.append("category_id", categoryId)
      if (folderId) formData.append("folder_id", folderId)

      setUploads((prev) =>
        prev.map((u) => ids.includes(u.id) ? { ...u, progress: 60 } : u)
      )

      const response = await fetch(`${apiBasePath}/bulk`, {
        method: "POST",
        body: formData,
      })
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || "فشل في الرفع الجماعي")
      }

      // Match results back to items by index
      const failedNames = new Set((data.errors || []).map((e: { file: string }) => e.file))

      setUploads((prev) =>
        prev.map((u) => {
          if (!ids.includes(u.id)) return u
          if (failedNames.has(u.file.name)) {
            const err = (data.errors || []).find((e: { file: string }) => e.file === u.file.name)
            return { ...u, status: "error", error: err?.error || "فشل في الرفع" }
          }
          return { ...u, status: "done", progress: 100 }
        })
      )
    } catch (error) {
      setUploads((prev) =>
        prev.map((u) =>
          ids.includes(u.id)
            ? { ...u, status: "error", error: error instanceof Error ? error.message : "فشل في الرفع" }
            : u
        )
      )
    }
  }, [apiBasePath, categorySlug, categoryId, folderId])

  const handleFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList)
    const newUploads: UploadingFile[] = []

    for (const file of files) {
      const validationError = validateFile(file)
      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`

      if (validationError) {
        newUploads.push({ id, file, progress: 0, status: "error", error: validationError })
      } else {
        newUploads.push({ id, file, progress: 0, status: "pending" })
      }
    }

    setUploads((prev) => [...prev, ...newUploads])

    const toUpload = newUploads.filter((u) => u.status === "pending")

    if (toUpload.length > 1) {
      // Use bulk endpoint for multiple files
      await bulkUpload(toUpload)
    } else {
      // Single file — use individual upload
      for (const item of toUpload) {
        await uploadFile(item)
      }
    }

    onUploadComplete?.()
  }, [onUploadComplete, bulkUpload, uploadFile])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files)
    }
  }, [handleFiles])

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFiles(e.target.files)
      e.target.value = ""
    }
  }

  const removeUpload = (id: string) => {
    setUploads((prev) => prev.filter((u) => u.id !== id))
  }

  const clearCompleted = () => {
    setUploads((prev) => prev.filter((u) => u.status !== "done"))
  }

  const activeUploads = uploads.filter((u) => u.status === "uploading" || u.status === "pending")
  const hasCompleted = uploads.some((u) => u.status === "done")

  return (
    <div className="space-y-3">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed transition-all",
          compact ? "gap-2 p-4" : "gap-3 p-8",
          isDragging
            ? "border-primary bg-primary/5"
            : "border-border hover:border-primary/40 hover:bg-muted/50",
        )}
      >
        <div className={cn(
          "rounded-full bg-muted",
          compact ? "p-2" : "p-3",
        )}>
          <Upload className={cn("text-muted-foreground", compact ? "h-5 w-5" : "h-6 w-6")} />
        </div>
        <div className="text-center">
          <p className={cn("font-medium", compact ? "text-sm" : "text-base")}>
            {isDragging ? "أفلت الملفات هنا" : "اسحب الملفات هنا أو انقر للتحميل"}
          </p>
          {!compact && (
            <p className="mt-1 text-xs text-muted-foreground">
              صور حتى {formatFileSize(MEDIA_SIZE_LIMITS.image)} · فيديو حتى {formatFileSize(MEDIA_SIZE_LIMITS.video)} · مستندات حتى {formatFileSize(MEDIA_SIZE_LIMITS.document)}
            </p>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          multiple={multiple}
          accept={accept || ALL_ALLOWED_MIME_TYPES.join(",")}
          onChange={handleInputChange}
          className="hidden"
        />
      </div>

      {uploads.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">
              {activeUploads.length > 0
                ? `جاري الرفع ${activeUploads.length} ملف...`
                : `${uploads.length} ملف`
              }
            </span>
            {hasCompleted && (
              <Button variant="ghost" size="sm" className="h-6 text-xs" onClick={clearCompleted}>
                مسح المكتملة
              </Button>
            )}
          </div>

          <div className="max-h-48 space-y-1.5 overflow-y-auto">
            {uploads.map((u) => (
              <div
                key={u.id}
                className="flex items-center gap-2 rounded-xl bg-muted/50 px-3 py-2"
              >
                {u.status === "uploading" && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />}
                {u.status === "done" && <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />}
                {u.status === "error" && <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />}
                {u.status === "pending" && <div className="h-4 w-4 shrink-0 rounded-full border-2 border-muted-foreground/30" />}

                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium">{u.file.name}</p>
                  {u.status === "uploading" && (
                    <Progress value={u.progress} className="mt-1 h-1" />
                  )}
                  {u.status === "error" && (
                    <p className="text-xs text-destructive">{u.error}</p>
                  )}
                </div>

                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatFileSize(u.file.size)}
                </span>

                {(u.status === "done" || u.status === "error") && (
                  <button onClick={() => removeUpload(u.id)} className="shrink-0 rounded p-0.5 hover:bg-muted">
                    <X className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
