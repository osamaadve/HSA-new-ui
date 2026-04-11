"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { useToast } from "@/components/ui/use-toast"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Trash2, RotateCcw, AlertTriangle, Loader2,
  CheckSquare, ChevronRight,
} from "lucide-react"
import { MediaCard, type MediaFileItem } from "./media-card"

interface MediaTrashPanelProps {
  apiBasePath: string
  onBack: () => void
  onRefreshLibrary: () => void
}

export function MediaTrashPanel({
  apiBasePath,
  onBack,
  onRefreshLibrary,
}: MediaTrashPanelProps) {
  const { toast } = useToast()
  const [files, setFiles] = useState<MediaFileItem[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalFiles, setTotalFiles] = useState(0)
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const [restoring, setRestoring] = useState(false)
  const [purging, setPurging] = useState(false)
  const [confirmPurgeAll, setConfirmPurgeAll] = useState(false)
  const [confirmPurgeSelected, setConfirmPurgeSelected] = useState(false)

  const fetchTrash = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set("page", page.toString())
      params.set("limit", "40")

      const res = await fetch(`${apiBasePath}/trash?${params}`)
      if (!res.ok) throw new Error("Failed to fetch")
      const data = await res.json()
      setFiles(data.data || [])
      setTotalPages(data.meta?.total_pages || 1)
      setTotalFiles(data.meta?.total || 0)
    } catch {
      toast({ title: "خطأ", description: "فشل في تحميل سلة المحذوفات", variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }, [page, apiBasePath, toast])

  useEffect(() => {
    fetchTrash()
  }, [fetchTrash])

  const handleRestore = async (ids: string[]) => {
    if (ids.length === 0) return
    setRestoring(true)
    try {
      const res = await fetch(`${apiBasePath}/trash`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore", media_ids: ids }),
      })
      const data = await res.json()
      if (res.ok && data.success) {
        toast({
          title: "تمت الاستعادة",
          description: `تم استعادة ${data.restored || ids.length} ملف`,
        })
        setSelectedIds([])
        fetchTrash()
        onRefreshLibrary()
      } else {
        throw new Error(data.error || "فشل في الاستعادة")
      }
    } catch (err) {
      toast({
        title: "خطأ",
        description: err instanceof Error ? err.message : "فشل في الاستعادة",
        variant: "destructive",
      })
    } finally {
      setRestoring(false)
    }
  }

  const handlePurgeSelected = async () => {
    if (selectedIds.length === 0) return
    setPurging(true)
    try {
      const res = await fetch(`${apiBasePath}/trash`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ media_ids: selectedIds }),
      })
      const data = await res.json()
      if (res.ok && data.success) {
        toast({
          title: "تم الحذف نهائياً",
          description: `تم حذف ${data.deleted || selectedIds.length} ملف نهائياً`,
        })
        setSelectedIds([])
        fetchTrash()
      } else {
        throw new Error(data.error || "فشل في الحذف")
      }
    } catch (err) {
      toast({
        title: "خطأ",
        description: err instanceof Error ? err.message : "فشل في الحذف",
        variant: "destructive",
      })
    } finally {
      setPurging(false)
      setConfirmPurgeSelected(false)
    }
  }

  const handlePurgeAll = async () => {
    setPurging(true)
    try {
      const res = await fetch(`${apiBasePath}/trash?purge_all=true`, {
        method: "DELETE",
      })
      const data = await res.json()
      if (res.ok && data.success) {
        toast({
          title: "تم إفراغ السلة",
          description: `تم حذف ${data.purged || "جميع"} الملفات نهائياً`,
        })
        setSelectedIds([])
        fetchTrash()
      } else {
        throw new Error(data.error || "فشل في إفراغ السلة")
      }
    } catch (err) {
      toast({
        title: "خطأ",
        description: err instanceof Error ? err.message : "فشل في إفراغ السلة",
        variant: "destructive",
      })
    } finally {
      setPurging(false)
      setConfirmPurgeAll(false)
    }
  }

  const handleSelectAll = () => {
    if (selectedIds.length === files.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(files.map((f) => f.id))
    }
  }

  const handleSelect = (file: MediaFileItem) => {
    const isSelected = selectedIds.includes(file.id)
    if (isSelected) {
      setSelectedIds((prev) => prev.filter((id) => id !== file.id))
    } else {
      setSelectedIds((prev) => [...prev, file.id])
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <Button variant="ghost" size="sm" className="h-8 gap-1.5" onClick={onBack}>
          <ChevronRight className="h-4 w-4" />
          العودة
        </Button>

        <div className="flex items-center gap-2">
          <Trash2 className="h-4 w-4 text-destructive" />
          <span className="text-sm font-semibold">سلة المحذوفات</span>
          {totalFiles > 0 && (
            <Badge variant="secondary" className="text-xs">{totalFiles}</Badge>
          )}
        </div>

        <div className="ms-auto flex items-center gap-1.5">
          {totalFiles > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs text-destructive hover:text-destructive"
              onClick={() => setConfirmPurgeAll(true)}
            >
              <AlertTriangle className="me-1 h-3.5 w-3.5" />
              إفراغ السلة
            </Button>
          )}
        </div>
      </div>

      {/* Action bar */}
      {selectedIds.length > 0 && (
        <div className="flex items-center gap-2 border-b border-border bg-muted/40 px-4 py-2">
          <span className="text-xs text-muted-foreground">{selectedIds.length} محدد</span>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs"
            disabled={restoring}
            onClick={() => handleRestore(selectedIds)}
          >
            {restoring ? (
              <Loader2 className="me-1 h-3 w-3 animate-spin" />
            ) : (
              <RotateCcw className="me-1 h-3 w-3" />
            )}
            استعادة المحدد
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs text-destructive hover:text-destructive"
            disabled={purging}
            onClick={() => setConfirmPurgeSelected(true)}
          >
            <Trash2 className="me-1 h-3 w-3" />
            حذف نهائي
          </Button>
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="aspect-square rounded-2xl" />
            ))}
          </div>
        ) : files.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border py-16 text-center">
            <div className="rounded-full bg-muted p-4">
              <Trash2 className="h-8 w-8 text-muted-foreground" />
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              سلة المحذوفات فارغة
            </p>
          </div>
        ) : (
          <>
            <div className="mb-4 flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={handleSelectAll} className="text-xs">
                <CheckSquare className="me-1.5 h-3.5 w-3.5" />
                {selectedIds.length === files.length ? "إلغاء التحديد" : "تحديد الكل"}
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 stagger-children">
              {files.map((file) => (
                <div key={file.id} className="relative">
                  <div className="opacity-70">
                    <MediaCard
                      file={file}
                      viewMode="grid"
                      selected={selectedIds.includes(file.id)}
                      selectable
                      onSelect={handleSelect}
                      onClick={handleSelect}
                    />
                  </div>
                  <div className="absolute bottom-2 start-2 end-2 flex gap-1">
                    <Button
                      variant="secondary"
                      size="sm"
                      className="h-6 flex-1 text-xs"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleRestore([file.id])
                      }}
                    >
                      <RotateCcw className="me-1 h-3 w-3" />
                      استعادة
                    </Button>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="mt-4 flex items-center justify-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  السابق
                </Button>
                <span className="text-sm text-muted-foreground">
                  صفحة {page} من {totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  التالي
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Purge all confirm */}
      <AlertDialog open={confirmPurgeAll} onOpenChange={setConfirmPurgeAll}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>إفراغ سلة المحذوفات</AlertDialogTitle>
            <AlertDialogDescription>
              سيتم حذف جميع الملفات نهائياً من السلة وإزالتها من التخزين.
              <span className="mt-1 block font-medium text-destructive">
                هذا الإجراء لا يمكن التراجع عنه.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={handlePurgeAll}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {purging ? (
                <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> جاري الحذف...</>
              ) : (
                "حذف الكل نهائياً"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Purge selected confirm */}
      <AlertDialog open={confirmPurgeSelected} onOpenChange={setConfirmPurgeSelected}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف نهائي</AlertDialogTitle>
            <AlertDialogDescription>
              سيتم حذف {selectedIds.length} ملف نهائياً من التخزين.
              <span className="mt-1 block font-medium text-destructive">
                هذا الإجراء لا يمكن التراجع عنه.
              </span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={handlePurgeSelected}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              حذف نهائي
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
