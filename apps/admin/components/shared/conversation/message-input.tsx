"use client"

import { useState, useRef, useCallback, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
    Paperclip,
    Send,
    Lock,
    X,
    Smile,
    MessageSquare,
    ImagePlus,
    Loader2
} from "lucide-react"
import { cn } from "@/lib/utils"

interface MessageInputProps {
    onSubmit: (data: {
        content: string
        is_internal: boolean
        attachments?: File[]
    }) => Promise<void> | void
    placeholder?: string
    showInternalToggle?: boolean
    showCannedResponses?: boolean
    cannedResponses?: Array<{ id: string; title: string; content: string }>
    disabled?: boolean
    className?: string
}

// Popular emoji list for quick access
const QUICK_EMOJIS = [
    "👍", "❤️", "😊", "🙏", "👋",
    "✅", "🎉", "💯", "🔥", "⭐",
    "😂", "🤔", "👏", "💪", "🙌"
]

export function MessageInput({
    onSubmit,
    placeholder = "اكتب رسالتك هنا...",
    showInternalToggle = false,
    showCannedResponses = false,
    cannedResponses = [],
    disabled = false,
    className,
}: MessageInputProps) {
    const [content, setContent] = useState("")
    const [isInternal, setIsInternal] = useState(false)
    const [attachments, setAttachments] = useState<File[]>([])
    const [previewUrls, setPreviewUrls] = useState<string[]>([])
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [isDragging, setIsDragging] = useState(false)
    const [showEmoji, setShowEmoji] = useState(false)
    const [showCanned, setShowCanned] = useState(false)

    const fileInputRef = useRef<HTMLInputElement>(null)
    const textareaRef = useRef<HTMLTextAreaElement>(null)
    const emojiRef = useRef<HTMLDivElement>(null)
    const cannedRef = useRef<HTMLDivElement>(null)

    // Close dropdowns when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (emojiRef.current && !emojiRef.current.contains(event.target as Node)) {
                setShowEmoji(false)
            }
            if (cannedRef.current && !cannedRef.current.contains(event.target as Node)) {
                setShowCanned(false)
            }
        }
        document.addEventListener("mousedown", handleClickOutside)
        return () => document.removeEventListener("mousedown", handleClickOutside)
    }, [])

    const handleSubmit = async () => {
        if ((!content.trim() && attachments.length === 0) || isSubmitting) return

        setIsSubmitting(true)
        try {
            await onSubmit({
                content: content.trim(),
                is_internal: isInternal,
                attachments: attachments.length > 0 ? attachments : undefined,
            })
            setContent("")
            setAttachments([])
            setPreviewUrls([])
            setIsInternal(false)
        } finally {
            setIsSubmitting(false)
        }
    }

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault()
            handleSubmit()
        }
    }

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || [])
        addFiles(files)
        if (fileInputRef.current) {
            fileInputRef.current.value = ""
        }
    }

    const addFiles = (files: File[]) => {
        const newUrls = files.map(file => {
            if (file.type.startsWith("image/")) {
                return URL.createObjectURL(file)
            }
            return ""
        })
        setAttachments(prev => [...prev, ...files])
        setPreviewUrls(prev => [...prev, ...newUrls])
    }

    const removeAttachment = (index: number) => {
        if (previewUrls[index]) {
            URL.revokeObjectURL(previewUrls[index])
        }
        setAttachments(prev => prev.filter((_, i) => i !== index))
        setPreviewUrls(prev => prev.filter((_, i) => i !== index))
    }

    const insertEmoji = (emoji: string) => {
        setContent(prev => prev + emoji)
        setShowEmoji(false)
        textareaRef.current?.focus()
    }

    const insertCannedResponse = (responseContent: string) => {
        setContent(responseContent)
        setShowCanned(false)
        textareaRef.current?.focus()
    }

    // Drag and drop handlers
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
        const files = Array.from(e.dataTransfer.files)
        if (files.length > 0) {
            addFiles(files)
        }
    }, [])

    const isImageFile = (file: File) => file.type.startsWith("image/")

    return (
        <div className={cn("space-y-2", className)}>
            {/* Attachments Preview */}
            {attachments.length > 0 && (
                <div className="flex flex-wrap gap-2 p-2 bg-muted/30 rounded-lg">
                    {attachments.map((file, index) => (
                        <div
                            key={index}
                            className={cn(
                                "relative group",
                                isImageFile(file) ? "w-20 h-20" : ""
                            )}
                        >
                            {isImageFile(file) && previewUrls[index] ? (
                                <img
                                    src={previewUrls[index]}
                                    alt={file.name}
                                    className="w-20 h-20 object-cover rounded-lg border"
                                />
                            ) : (
                                <div className="flex items-center gap-2 bg-background px-3 py-2 rounded-lg border">
                                    <Paperclip className="h-4 w-4 shrink-0" />
                                    <span className="text-sm max-w-[120px] truncate">
                                        {file.name}
                                    </span>
                                </div>
                            )}
                            <button
                                type="button"
                                onClick={() => removeAttachment(index)}
                                className="absolute -top-1.5 -right-1.5 bg-destructive text-destructive-foreground rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                                <X className="h-3 w-3" />
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {/* Main Input Area */}
            <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={cn(
                    "relative flex flex-col border rounded-xl transition-all",
                    isDragging && "border-primary border-dashed bg-primary/5",
                    isInternal && "bg-warning/10 border-warning/30 dark:bg-warning/30 dark:border-warning"
                )}
            >
                {/* Drag overlay */}
                {isDragging && (
                    <div className="absolute inset-0 flex items-center justify-center bg-primary/5 rounded-xl z-10">
                        <div className="flex items-center gap-2 text-primary">
                            <ImagePlus className="h-5 w-5" />
                            <span className="font-medium">أفلت الملفات هنا</span>
                        </div>
                    </div>
                )}

                {/* Internal Note Indicator */}
                {isInternal && (
                    <div className="flex items-center gap-1.5 px-3 pt-2 text-xs text-warning dark:text-warning">
                        <Lock className="h-3 w-3" />
                        <span>ملاحظة داخلية - لن تظهر للعميل</span>
                    </div>
                )}

                {/* Textarea */}
                <Textarea
                    ref={textareaRef}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={placeholder}
                    disabled={disabled || isSubmitting}
                    className={cn(
                        "min-h-[60px] max-h-[150px] resize-none border-0 focus-visible:ring-0 bg-transparent px-3 py-2",
                        isInternal && "placeholder:text-warning/60"
                    )}
                />

                {/* Action Bar */}
                <div className="flex items-center justify-between px-2 py-1.5 border-t border-border/50">
                    <div className="flex items-center gap-0.5">
                        {/* Emoji Picker */}
                        <div className="relative" ref={emojiRef}>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0"
                                disabled={disabled}
                                onClick={() => setShowEmoji(!showEmoji)}
                            >
                                <Smile className="h-4 w-4" />
                            </Button>
                            {showEmoji && (
                                <div className="absolute bottom-full left-0 mb-2 p-2 bg-background border rounded-lg shadow-card-soft z-50">
                                    <div className="grid grid-cols-5 gap-1">
                                        {QUICK_EMOJIS.map((emoji) => (
                                            <button
                                                key={emoji}
                                                onClick={() => insertEmoji(emoji)}
                                                className="text-xl p-1.5 hover:bg-muted rounded transition-colors"
                                            >
                                                {emoji}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Attachment Button */}
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={disabled || isSubmitting}
                        >
                            <Paperclip className="h-4 w-4" />
                        </Button>

                        {/* Canned Responses */}
                        {showCannedResponses && cannedResponses.length > 0 && (
                            <div className="relative" ref={cannedRef}>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="h-8 w-8 p-0"
                                    disabled={disabled}
                                    onClick={() => setShowCanned(!showCanned)}
                                >
                                    <MessageSquare className="h-4 w-4" />
                                </Button>
                                {showCanned && (
                                    <div className="absolute bottom-full left-0 mb-2 w-64 p-1 bg-background border rounded-lg shadow-card-soft z-50">
                                        <div className="space-y-0.5 max-h-48 overflow-y-auto">
                                            {cannedResponses.map((response) => (
                                                <button
                                                    key={response.id}
                                                    onClick={() => insertCannedResponse(response.content)}
                                                    className="w-full text-right px-3 py-2 text-sm hover:bg-muted rounded-md transition-colors"
                                                >
                                                    <div className="font-medium">{response.title}</div>
                                                    <div className="text-xs text-muted-foreground line-clamp-1">
                                                        {response.content}
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Internal Toggle */}
                        {showInternalToggle && (
                            <Button
                                type="button"
                                variant={isInternal ? "default" : "ghost"}
                                size="sm"
                                className={cn(
                                    "h-8 px-2 gap-1",
                                    isInternal && "bg-warning hover:bg-warning text-primary-foreground"
                                )}
                                onClick={() => setIsInternal(!isInternal)}
                            >
                                <Lock className="h-3.5 w-3.5" />
                                <span className="text-xs">داخلي</span>
                            </Button>
                        )}
                    </div>

                    {/* Submit Button */}
                    <Button
                        type="button"
                        size="sm"
                        onClick={handleSubmit}
                        disabled={disabled || isSubmitting || (!content.trim() && attachments.length === 0)}
                        className="h-8 px-3"
                    >
                        {isSubmitting ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <>
                                <span className="ml-1.5">إرسال</span>
                                <Send className="h-4 w-4" />
                            </>
                        )}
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
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
            />

            {/* Keyboard Hint */}
            <p className="text-[10px] text-muted-foreground text-center">
                اضغط Enter للإرسال • Shift + Enter لسطر جديد
            </p>
        </div>
    )
}
