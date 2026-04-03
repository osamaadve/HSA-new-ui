"use client"

import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { useToast } from "@/components/ui/use-toast"
import { Loader2, Folder, FolderOpen, ChevronLeft } from "lucide-react"
import { cn } from "@/lib/utils"
import { type MediaFolder } from "./media-folder-tree"

interface MediaMoveDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mediaIds: string[]
  folders: MediaFolder[]
  currentFolderId: string | null
  apiBasePath: string
  onMoveComplete: () => void
}

export function MediaMoveDialog({
  open,
  onOpenChange,
  mediaIds,
  folders,
  currentFolderId,
  apiBasePath,
  onMoveComplete,
}: MediaMoveDialogProps) {
  const { toast } = useToast()
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (open) {
      setSelectedFolderId(null)
    }
  }, [open])

  const handleMove = async () => {
    if (selectedFolderId === currentFolderId) {
      toast({ title: "تنبيه", description: "الملفات موجودة بالفعل في هذا المجلد" })
      return
    }

    setLoading(true)
    try {
      const res = await fetch(`${apiBasePath}/move`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          media_ids: mediaIds,
          target_folder_id: selectedFolderId,
        }),
      })
      const data = await res.json()
      if (res.ok && data.success) {
        toast({
          title: "تم النقل",
          description: `تم نقل ${data.moved_count || mediaIds.length} ملف بنجاح`,
        })
        onMoveComplete()
        onOpenChange(false)
      } else {
        throw new Error(data.error || "فشل في نقل الملفات")
      }
    } catch (err) {
      toast({
        title: "خطأ",
        description: err instanceof Error ? err.message : "فشل في نقل الملفات",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const rootFolders = folders.filter((f) => !f.parent_folder_id)

  const getChildren = (parentId: string) =>
    folders.filter((f) => f.parent_folder_id === parentId)

  const renderFolder = (folder: MediaFolder, depth: number = 0) => {
    const children = getChildren(folder.id)
    const isSelected = selectedFolderId === folder.id
    const isCurrent = currentFolderId === folder.id

    return (
      <div key={folder.id}>
        <button
          type="button"
          onClick={() => setSelectedFolderId(folder.id)}
          className={cn(
            "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
            isSelected
              ? "bg-primary text-primary-foreground"
              : "hover:bg-muted",
            isCurrent && !isSelected && "text-muted-foreground",
          )}
          style={{ paddingInlineStart: `${12 + depth * 16}px` }}
        >
          {isSelected ? (
            <FolderOpen className="h-4 w-4 shrink-0" />
          ) : (
            <Folder className="h-4 w-4 shrink-0" />
          )}
          <span className="truncate">{folder.name}</span>
          {isCurrent && (
            <span className="ms-auto text-xs opacity-60">(الحالي)</span>
          )}
        </button>
        {children.map((child) => renderFolder(child, depth + 1))}
      </div>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>نقل {mediaIds.length} ملف إلى مجلد</DialogTitle>
          <DialogDescription className="sr-only">اختر المجلد الوجهة</DialogDescription>
        </DialogHeader>

        <div className="max-h-64 space-y-0.5 overflow-y-auto rounded-lg border border-border p-2">
          {/* Root / No folder option */}
          <button
            type="button"
            onClick={() => setSelectedFolderId(null)}
            className={cn(
              "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors",
              selectedFolderId === null
                ? "bg-primary text-primary-foreground"
                : "hover:bg-muted",
            )}
          >
            <ChevronLeft className="h-4 w-4 shrink-0" />
            <span>الجذر (بدون مجلد)</span>
          </button>

          {rootFolders.map((folder) => renderFolder(folder))}

          {folders.length === 0 && (
            <p className="py-4 text-center text-sm text-muted-foreground">
              لا توجد مجلدات
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            إلغاء
          </Button>
          <Button onClick={handleMove} disabled={loading}>
            {loading ? (
              <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> جاري النقل...</>
            ) : (
              "نقل"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
