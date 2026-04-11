"use client"

import { useState, useEffect, useCallback } from "react"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/components/ui/use-toast"
import { MediaPickerDialog } from "@/components/media/media-picker-dialog"
import { type MediaFileItem, getPublicUrl } from "@/components/media/media-card"
import {
    ImageIcon,
    Plus,
    Trash2,
    GripVertical,
    Video,
    FileText,
    ArrowUp,
    ArrowDown,
    Loader2,
    Star,
} from "lucide-react"

interface AssignedMedia {
    id: string
    media_file_id: string
    file_path?: string | null
    external_url?: string | null
    source_type: string
    file_name: string
    mime_type: string
    usage_type: string
    display_order: number
    is_primary?: boolean
}

interface PendingMedia {
    media_file: MediaFileItem
    usage_type: string
    display_order: number
}

interface MediaAssignmentPanelProps {
    entityType: "product" | "service"
    entityId?: string | null
    apiBasePath: string
    onPendingChange?: (pending: PendingMedia[]) => void
    usageTypes?: string[]
    defaultUsageType?: string
    maxItems?: number
}

function getMediaThumbUrl(item: { source_type: string; external_url?: string | null; file_path?: string | null }): string {
    if (item.source_type === "external_url") return item.external_url || ""
    if (item.file_path) return getPublicUrl(item.file_path)
    return ""
}

function getUsageLabel(type: string): string {
    const labels: Record<string, string> = {
        thumbnail: "صورة مصغرة",
        gallery: "معرض",
        video: "فيديو",
        document: "مستند",
    }
    return labels[type] || type
}

function getUsageIcon(type: string) {
    switch (type) {
        case "video": return <Video className="h-3 w-3" />
        case "document": return <FileText className="h-3 w-3" />
        default: return <ImageIcon className="h-3 w-3" />
    }
}

export function MediaAssignmentPanel({
    entityType,
    entityId,
    apiBasePath,
    onPendingChange,
    usageTypes = ["thumbnail", "gallery", "video"],
    defaultUsageType = "gallery",
    maxItems = 20,
}: MediaAssignmentPanelProps) {
    const { toast } = useToast()
    const [assignedMedia, setAssignedMedia] = useState<AssignedMedia[]>([])
    const [pendingMedia, setPendingMedia] = useState<PendingMedia[]>([])
    const [pickerOpen, setPickerOpen] = useState(false)
    const [selectedUsageType, setSelectedUsageType] = useState(defaultUsageType)
    const [loading, setLoading] = useState(false)
    const [actionLoading, setActionLoading] = useState<string | null>(null)

    const isEditMode = !!entityId

    const fetchAssignedMedia = useCallback(async () => {
        if (!entityId) return
        setLoading(true)
        try {
            const res = await fetch(`${apiBasePath}/assign/${entityType}?${entityType === "product" ? "product_id" : "service_id"}=${entityId}`)
            if (!res.ok) throw new Error("Failed to fetch media")
            const data = await res.json()
            if (data.success && data.data) {
                setAssignedMedia(Array.isArray(data.data) ? data.data : [])
            }
        } catch {
            // Silently fail on fetch — panel will show empty state
        } finally {
            setLoading(false)
        }
    }, [entityId, apiBasePath, entityType])

    useEffect(() => {
        if (isEditMode) {
            fetchAssignedMedia()
        }
    }, [isEditMode, fetchAssignedMedia])

    useEffect(() => {
        onPendingChange?.(pendingMedia)
    }, [pendingMedia, onPendingChange])

    const handlePickerSelect = async (files: MediaFileItem[]) => {
        if (isEditMode && entityId) {
            // Edit mode: assign immediately via API
            for (const file of files) {
                setActionLoading(file.id)
                try {
                    const res = await fetch(`${apiBasePath}/assign/${entityType}`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            [`${entityType}_id`]: entityId,
                            media_file_id: file.id,
                            usage_type: selectedUsageType,
                            display_order: assignedMedia.length,
                        }),
                    })
                    const data = await res.json()
                    if (!res.ok || !data.success) {
                        toast({ title: "خطأ", description: data.error || "فشل في ربط الملف", variant: "destructive" })
                    }
                } catch {
                    toast({ title: "خطأ", description: "فشل في ربط الملف", variant: "destructive" })
                } finally {
                    setActionLoading(null)
                }
            }
            fetchAssignedMedia()
        } else {
            // Create mode: add to pending list
            const newPending = files.map((file, idx) => ({
                media_file: file,
                usage_type: selectedUsageType,
                display_order: pendingMedia.length + idx,
            }))
            setPendingMedia(prev => [...prev, ...newPending])
        }
    }

    const handleRemoveAssigned = async (mediaFileId: string) => {
        if (!entityId) return
        setActionLoading(mediaFileId)
        try {
            const res = await fetch(`${apiBasePath}/assign/${entityType}`, {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    [`${entityType}_id`]: entityId,
                    media_file_id: mediaFileId,
                }),
            })
            const data = await res.json()
            if (!res.ok || !data.success) {
                toast({ title: "خطأ", description: data.error || "فشل في إزالة الملف", variant: "destructive" })
            } else {
                fetchAssignedMedia()
            }
        } catch {
            toast({ title: "خطأ", description: "فشل في إزالة الملف", variant: "destructive" })
        } finally {
            setActionLoading(null)
        }
    }

    const handleRemovePending = (index: number) => {
        setPendingMedia(prev => prev.filter((_, i) => i !== index))
    }

    const handleTogglePrimary = async (mediaFileId: string, currentPrimary: boolean) => {
        if (!entityId) return
        setActionLoading(mediaFileId)
        try {
            const res = await fetch(`${apiBasePath}/assign/${entityType}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    [`${entityType}_id`]: entityId,
                    media_file_id: mediaFileId,
                    is_primary: !currentPrimary,
                }),
            })
            const data = await res.json()
            if (!res.ok || !data.success) {
                toast({ title: "خطأ", description: data.error || "فشل في تحديث الملف", variant: "destructive" })
            } else {
                fetchAssignedMedia()
            }
        } catch {
            toast({ title: "خطأ", description: "فشل في تحديث الملف", variant: "destructive" })
        } finally {
            setActionLoading(null)
        }
    }

    const handleReorder = async (index: number, direction: "up" | "down") => {
        if (isEditMode) {
            const items = [...assignedMedia]
            const swapIdx = direction === "up" ? index - 1 : index + 1
            if (swapIdx < 0 || swapIdx >= items.length) return

            ;[items[index], items[swapIdx]] = [items[swapIdx], items[index]]
            const reorderPayload = items.map((item, i) => ({
                media_file_id: item.media_file_id,
                display_order: i,
            }))

            setAssignedMedia(items)
            try {
                await fetch(`${apiBasePath}/reorder/${entityType}`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        [`${entityType}_id`]: entityId,
                        order: reorderPayload,
                    }),
                })
            } catch {
                fetchAssignedMedia()
            }
        } else {
            const items = [...pendingMedia]
            const swapIdx = direction === "up" ? index - 1 : index + 1
            if (swapIdx < 0 || swapIdx >= items.length) return
            ;[items[index], items[swapIdx]] = [items[swapIdx], items[index]]
            setPendingMedia(items.map((item, i) => ({ ...item, display_order: i })))
        }
    }

    const totalItems = isEditMode ? assignedMedia.length : pendingMedia.length
    const canAdd = totalItems < maxItems

    return (
        <div className="space-y-4">
            {/* Header with add button */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <ImageIcon className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm font-medium">الوسائط المرتبطة</span>
                    <Badge variant="secondary" className="text-xs">{totalItems}</Badge>
                </div>
                {canAdd && (
                    <div className="flex items-center gap-2">
                        <select
                            className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                            value={selectedUsageType}
                            onChange={(e) => setSelectedUsageType(e.target.value)}
                        >
                            {usageTypes.map(t => (
                                <option key={t} value={t}>{getUsageLabel(t)}</option>
                            ))}
                        </select>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setPickerOpen(true)}
                        >
                            <Plus className="h-4 w-4 ms-1" />
                            إضافة وسائط
                        </Button>
                    </div>
                )}
            </div>

            {/* Loading state */}
            {loading && (
                <div className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
            )}

            {/* Empty state */}
            {!loading && totalItems === 0 && (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-8 text-center">
                    <ImageIcon className="h-8 w-8 text-muted-foreground mb-2" />
                    <p className="text-sm text-muted-foreground">
                        لا توجد وسائط مرتبطة — اضغط &quot;إضافة وسائط&quot; لاختيار من المكتبة أو رفع ملفات جديدة
                    </p>
                </div>
            )}

            {/* Media list */}
            {!loading && totalItems > 0 && (
                <div className="space-y-2">
                    {(isEditMode ? assignedMedia : []).map((item, index) => (
                        <div
                            key={`${item.media_file_id}-${item.usage_type}`}
                            className="flex items-center gap-3 rounded-xl shadow-sm p-2 bg-card"
                        >
                            <GripVertical className="h-4 w-4 text-muted-foreground shrink-0" />
                            <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md border bg-muted">
                                <Image
                                    src={getMediaThumbUrl(item) || "/placeholder.svg"}
                                    alt={item.file_name}
                                    fill
                                    className="object-cover"
                                    sizes="48px"
                                    unoptimized
                                    onError={(e) => { e.currentTarget.style.display = "none" }}
                                />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm truncate">{item.file_name}</p>
                                <div className="flex items-center gap-1 mt-0.5">
                                    <Badge variant="outline" className="text-xs gap-1">
                                        {getUsageIcon(item.usage_type)}
                                        {getUsageLabel(item.usage_type)}
                                    </Badge>
                                </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7"
                                    title={item.is_primary ? "إزالة كرئيسي" : "تعيين كرئيسي"}
                                    onClick={() => handleTogglePrimary(item.media_file_id, !!item.is_primary)}
                                >
                                    <Star className={`h-3 w-3 ${item.is_primary ? "fill-warning text-warning" : "text-muted-foreground"}`} />
                                </Button>
                                <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={index === 0} onClick={() => handleReorder(index, "up")}>
                                    <ArrowUp className="h-3 w-3" />
                                </Button>
                                <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={index === assignedMedia.length - 1} onClick={() => handleReorder(index, "down")}>
                                    <ArrowDown className="h-3 w-3" />
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-destructive hover:text-destructive"
                                    disabled={actionLoading === item.media_file_id}
                                    onClick={() => handleRemoveAssigned(item.media_file_id)}
                                >
                                    {actionLoading === item.media_file_id ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : (
                                        <Trash2 className="h-3 w-3" />
                                    )}
                                </Button>
                            </div>
                        </div>
                    ))}

                    {(!isEditMode ? pendingMedia : []).map((item, index) => (
                        <div
                            key={`pending-${index}`}
                            className="flex items-center gap-3 rounded-xl shadow-sm p-2 bg-card border border-dashed border-border/50"
                        >
                            <GripVertical className="h-4 w-4 text-muted-foreground shrink-0" />
                            <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md border bg-muted">
                                <Image
                                    src={getMediaThumbUrl(item.media_file) || "/placeholder.svg"}
                                    alt={item.media_file.original_file_name}
                                    fill
                                    className="object-cover"
                                    sizes="48px"
                                    unoptimized
                                    onError={(e) => { e.currentTarget.style.display = "none" }}
                                />
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-sm truncate">{item.media_file.original_file_name}</p>
                                <div className="flex items-center gap-1 mt-0.5">
                                    <Badge variant="outline" className="text-xs gap-1">
                                        {getUsageIcon(item.usage_type)}
                                        {getUsageLabel(item.usage_type)}
                                    </Badge>
                                    <Badge variant="secondary" className="text-xs">جديد</Badge>
                                </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                                <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={index === 0} onClick={() => handleReorder(index, "up")}>
                                    <ArrowUp className="h-3 w-3" />
                                </Button>
                                <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={index === pendingMedia.length - 1} onClick={() => handleReorder(index, "down")}>
                                    <ArrowDown className="h-3 w-3" />
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 text-destructive hover:text-destructive"
                                    onClick={() => handleRemovePending(index)}
                                >
                                    <Trash2 className="h-3 w-3" />
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Media Picker Dialog */}
            <MediaPickerDialog
                open={pickerOpen}
                onOpenChange={setPickerOpen}
                apiBasePath={apiBasePath}
                fileTypeFilter={selectedUsageType === "video" ? "video" : selectedUsageType === "document" ? "document" : "image"}
                maxSelect={maxItems - totalItems}
                onSelect={handlePickerSelect}
                title="اختيار وسائط"
            />
        </div>
    )
}

export type { PendingMedia, AssignedMedia }
