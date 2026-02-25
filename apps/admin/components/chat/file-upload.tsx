"use client"

import { useState, useRef } from "react"
import { Paperclip, X, Loader2, Image, FileText } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useToast } from "@/components/ui/use-toast"

interface FileUploadProps {
  sessionId?: string
  onUpload?: (file: UploadedFile) => void
  disabled?: boolean
  className?: string
}

interface UploadedFile {
  url: string
  path: string
  name: string
  type: string
  size: number
}

const MAX_FILE_SIZE = 10 * 1024 * 1024 // 10MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf']

export function FileUpload({ sessionId, onUpload, disabled, className }: FileUploadProps) {
  const [uploading, setUploading] = useState(false)
  const [preview, setPreview] = useState<{ url: string; name: string; type: string } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const { toast } = useToast()

  const handleClick = () => {
    if (!disabled && !uploading) {
      inputRef.current?.click()
    }
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // Reset input
    e.target.value = ''

    // Validate
    if (file.size > MAX_FILE_SIZE) {
      toast({
        title: "الملف كبير جداً",
        description: "الحد الأقصى 10 ميجابايت",
        variant: "destructive",
      })
      return
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      toast({
        title: "نوع ملف غير مدعوم",
        description: "مسموح: صور و PDF فقط",
        variant: "destructive",
      })
      return
    }

    // Show preview for images
    if (file.type.startsWith('image/')) {
      const reader = new FileReader()
      reader.onloadend = () => {
        setPreview({ url: reader.result as string, name: file.name, type: file.type })
      }
      reader.readAsDataURL(file)
    } else {
      setPreview({ url: '', name: file.name, type: file.type })
    }

    // Upload
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      if (sessionId) {
        formData.append('session_id', sessionId)
      }

      const res = await fetch('/api/chat/upload', {
        method: 'POST',
        body: formData,
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || 'فشل رفع الملف')
      }

      onUpload?.(data)
      toast({
        title: "تم الرفع",
        description: "تم رفع الملف بنجاح",
      })
    } catch (error: unknown) {
      toast({
        title: "خطأ",
        description: error instanceof Error ? error.message : "Upload failed",
        variant: "destructive",
      })
      setPreview(null)
    } finally {
      setUploading(false)
    }
  }

  const clearPreview = () => {
    setPreview(null)
  }

  return (
    <div className={cn("relative", className)}>
      <input
        ref={inputRef}
        type="file"
        accept="image/*,.pdf"
        onChange={handleFileChange}
        className="hidden"
        disabled={disabled || uploading}
      />

      {preview ? (
        <div className="flex items-center gap-2 p-2 bg-muted rounded-lg">
          {preview.type.startsWith('image/') ? (
            <img 
              src={preview.url} 
              alt={preview.name}
              className="h-10 w-10 object-cover rounded"
            />
          ) : (
            <FileText className="h-10 w-10 text-muted-foreground" />
          )}
          <span className="text-sm truncate flex-1">{preview.name}</span>
          {uploading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={clearPreview}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      ) : (
        <Button
          variant="ghost"
          size="icon"
          onClick={handleClick}
          disabled={disabled || uploading}
          title="إرفاق ملف"
        >
          {uploading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Paperclip className="h-4 w-4" />
          )}
        </Button>
      )}
    </div>
  )
}
