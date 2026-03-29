'use client'

import { useState, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Paperclip, Send, Lock, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface MessageInputProps {
  onSubmit: (data: {
    content: string
    is_internal: boolean
    attachments?: File[]
  }) => Promise<void> | void
  placeholder?: string
  showInternalToggle?: boolean
  disabled?: boolean
  className?: string
}

export function MessageInput({
  onSubmit,
  placeholder = 'اكتب ردك هنا...',
  showInternalToggle = false,
  disabled = false,
  className,
}: MessageInputProps) {
  const [content, setContent] = useState('')
  const [isInternal, setIsInternal] = useState(false)
  const [attachments, setAttachments] = useState<File[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleSubmit = async () => {
    if (!content.trim() && attachments.length === 0) return

    setIsSubmitting(true)
    try {
      await onSubmit({
        content: content.trim(),
        is_internal: isInternal,
        attachments: attachments.length > 0 ? attachments : undefined,
      })
      setContent('')
      setAttachments([])
      setIsInternal(false)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    setAttachments(prev => [...prev, ...files])
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index))
  }

  return (
    <div className={cn("space-y-3", className)}>
      {/* Attachments Preview */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {attachments.map((file, index) => (
            <div
              key={index}
              className="flex items-center gap-2 bg-muted px-3 py-1.5 rounded-lg text-sm"
            >
              <Paperclip className="h-3.5 w-3.5" />
              <span className="max-w-[150px] truncate">{file.name}</span>
              <button
                type="button"
                onClick={() => removeAttachment(index)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Input Area */}
      <div className={cn(
        "flex gap-2 items-end border rounded-lg p-2",
        isInternal && "bg-warning/5 border-warning/20"
      )}>
        <Textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled || isSubmitting}
          className={cn(
            "min-h-[80px] max-h-[200px] resize-none border-0 focus-visible:ring-0 p-2",
            isInternal && "bg-transparent"
          )}
        />

        <div className="flex flex-col gap-2">
          {/* Internal Toggle */}
          {showInternalToggle && (
            <Button
              type="button"
              variant={isInternal ? "default" : "ghost"}
              size="sm"
              onClick={() => setIsInternal(!isInternal)}
              className={cn(
                isInternal && "bg-warning/10 text-warning hover:bg-warning/20 dark:text-warning"
              )}
              title="ملاحظة داخلية"
            >
              <Lock className="h-4 w-4" />
            </Button>
          )}

          {/* Attachment Button */}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled || isSubmitting}
          >
            <Paperclip className="h-4 w-4" />
          </Button>

          {/* Submit Button */}
          <Button
            type="button"
            size="sm"
            onClick={handleSubmit}
            disabled={disabled || isSubmitting || (!content.trim() && attachments.length === 0)}
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleFileSelect}
        className="hidden"
      />

      {/* Internal Note Hint */}
      {isInternal && (
        <p className="text-xs text-warning dark:text-warning flex items-center gap-1">
          <Lock className="h-3 w-3" />
          هذه الملاحظة داخلية ولن تظهر للعميل
        </p>
      )}
    </div>
  )
}
