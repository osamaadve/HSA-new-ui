"use client"

import { useState } from "react"
import NextImage from "next/image"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Link2, Loader2, CheckCircle2, AlertCircle } from "lucide-react"

interface MediaUrlInputProps {
  categoryId?: string | null
  folderId?: string | null
  onComplete?: () => void
  apiBasePath?: string
}

export function MediaUrlInput({
  categoryId,
  folderId,
  onComplete,
  apiBasePath = "/api/manager/media",
}: MediaUrlInputProps) {
  const [url, setUrl] = useState("")
  const [title, setTitle] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [previewError, setPreviewError] = useState(false)

  const isValidUrl = (value: string) => {
    try {
      new URL(value)
      return true
    } catch {
      return false
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!url.trim() || !isValidUrl(url)) {
      setError("الرجاء إدخال رابط صالح")
      return
    }

    setLoading(true)
    setError(null)
    setSuccess(false)

    try {
      const response = await fetch(apiBasePath, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source_type: "external_url",
          external_url: url.trim(),
          title_en: title.trim() || undefined,
          category_id: categoryId || undefined,
          folder_id: folderId || undefined,
        }),
      })

      const data = await response.json()
      if (!response.ok || data.error) {
        throw new Error(data.error || "فشل في إضافة الرابط")
      }

      setSuccess(true)
      setUrl("")
      setTitle("")
      setPreviewError(false)
      setTimeout(() => setSuccess(false), 3000)
      onComplete?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : "فشل في الإضافة")
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-muted">
          {url && isValidUrl(url) && !previewError ? (
            <NextImage
              src={url}
              alt="preview"
              width={40}
              height={40}
              className="h-full w-full object-cover"
              unoptimized
              onError={() => setPreviewError(true)}
            />
          ) : (
            <Link2 className="h-5 w-5 text-muted-foreground" />
          )}
        </div>

        <div className="flex-1 space-y-2">
          <Input
            placeholder="https://example.com/image.jpg"
            value={url}
            onChange={(e) => { setUrl(e.target.value); setError(null); setPreviewError(false) }}
            dir="ltr"
            className="font-mono text-sm"
          />
          <Input
            placeholder="عنوان (اختياري)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-1.5 text-xs text-destructive">
          <AlertCircle className="h-3.5 w-3.5" />
          {error}
        </div>
      )}

      {success && (
        <div className="flex items-center gap-1.5 text-xs text-success">
          <CheckCircle2 className="h-3.5 w-3.5" />
          تمت إضافة الرابط بنجاح
        </div>
      )}

      <Button
        type="submit"
        size="sm"
        disabled={loading || !url.trim()}
        className="w-full"
      >
        {loading ? (
          <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> جاري الإضافة...</>
        ) : (
          <><Link2 className="me-1.5 h-3.5 w-3.5" /> إضافة رابط خارجي</>
        )}
      </Button>
    </form>
  )
}
