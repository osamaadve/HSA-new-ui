"use client"

import { useState, useEffect, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Search, Upload, Link2, RefreshCw, ChevronRight, ChevronLeft, Trash2, SlidersHorizontal,
} from "lucide-react"
import { MediaGrid } from "./media-grid"
import { MediaCategoryFilter, type MediaCategory } from "./media-category-filter"
import { MediaFolderTree, type MediaFolder } from "./media-folder-tree"
import { MediaUploadZone } from "./media-upload-zone"
import { MediaUrlInput } from "./media-url-input"
import { MediaDetailPanel } from "./media-detail-panel"
import { MediaStorageBar, type StorageUsageData } from "./media-storage-bar"
import { MediaMoveDialog } from "./media-move-dialog"
import { MediaTrashPanel } from "./media-trash-panel"
import { MediaCategoryManager } from "./media-category-manager"
import { type MediaFileItem } from "./media-card"

interface MediaLibraryProps {
  mode?: "library" | "picker"
  fileTypeFilter?: string
  onSelect?: (files: MediaFileItem[]) => void
  maxSelect?: number
  apiBasePath?: string
  canDelete?: boolean
}

export function MediaLibrary({
  mode = "library",
  fileTypeFilter,
  onSelect,
  maxSelect,
  apiBasePath = "/api/manager/media",
  canDelete = true,
}: MediaLibraryProps) {
  const { toast } = useToast()

  // Data state
  const [files, setFiles] = useState<MediaFileItem[]>([])
  const [categories, setCategories] = useState<MediaCategory[]>([])
  const [folders, setFolders] = useState<MediaFolder[]>([])
  const [storageUsage, setStorageUsage] = useState<StorageUsageData | null>(null)
  const [totalPages, setTotalPages] = useState(1)
  const [totalFiles, setTotalFiles] = useState(0)

  // Loading state
  const [loadingFiles, setLoadingFiles] = useState(true)
  const [loadingCategories, setLoadingCategories] = useState(true)
  const [loadingFolders, setLoadingFolders] = useState(true)
  const [loadingUsage, setLoadingUsage] = useState(true)

  // Filter state
  const [search, setSearch] = useState("")
  const [activeCategory, setActiveCategory] = useState<string | null>(null)
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid")
  const [page, setPage] = useState(1)
  const [sortBy, setSortBy] = useState("created_at")
  const [sortOrder, setSortOrder] = useState("desc")
  const [sourceTypeFilter, setSourceTypeFilter] = useState<string | null>(null)
  const [fileTypeFilterLocal, setFileTypeFilterLocal] = useState<string | null>(null)
  const [showFilters, setShowFilters] = useState(false)

  // Selection state
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [detailFileId, setDetailFileId] = useState<string | null>(null)

  // UI state
  const [showUpload, setShowUpload] = useState(false)
  const [showUrlInput, setShowUrlInput] = useState(false)
  const [showSidebar, setShowSidebar] = useState(true)
  const [showDetailPanel, setShowDetailPanel] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<MediaFileItem | null>(null)
  const [bulkDeleteIds, setBulkDeleteIds] = useState<string[] | null>(null)

  // Folder create/edit dialog state
  const [folderDialogOpen, setFolderDialogOpen] = useState(false)
  const [editingFolder, setEditingFolder] = useState<MediaFolder | null>(null)
  const [folderName, setFolderName] = useState("")
  const [folderSaving, setFolderSaving] = useState(false)
  const [deletingFolder, setDeletingFolder] = useState<MediaFolder | null>(null)
  const [moveTargetIds, setMoveTargetIds] = useState<string[] | null>(null)
  const [showTrash, setShowTrash] = useState(false)

  // Fetch files
  const fetchFiles = useCallback(async () => {
    setLoadingFiles(true)
    try {
      const params = new URLSearchParams()
      if (search) params.set("search", search)
      if (activeCategory) params.set("category_slug", activeCategory)
      if (activeFolderId) params.set("folder_id", activeFolderId)
      if (fileTypeFilter) params.set("file_type", fileTypeFilter)
      else if (fileTypeFilterLocal) params.set("file_type", fileTypeFilterLocal)
      if (sourceTypeFilter) params.set("source_type", sourceTypeFilter)
      params.set("page", page.toString())
      params.set("limit", "40")
      params.set("sort_by", sortBy)
      params.set("sort_order", sortOrder)

      const res = await fetch(`${apiBasePath}?${params}`)
      if (!res.ok) throw new Error('Failed to fetch')
      const data = await res.json()
      setFiles(data.data || [])
      setTotalPages(data.meta?.total_pages || 1)
      setTotalFiles(data.meta?.total || 0)
    } catch {
      toast({ title: "خطأ", description: "فشل في تحميل الملفات", variant: "destructive" })
    } finally {
      setLoadingFiles(false)
    }
  }, [search, activeCategory, activeFolderId, fileTypeFilter, fileTypeFilterLocal, sourceTypeFilter, page, sortBy, sortOrder, apiBasePath, toast])

  // Fetch categories
  const fetchCategories = useCallback(async () => {
    setLoadingCategories(true)
    try {
      const res = await fetch(`${apiBasePath}/categories`)
      if (!res.ok) throw new Error('Failed to fetch')
      const data = await res.json()
      setCategories(data.data || [])
    } catch { /* silent */ } finally {
      setLoadingCategories(false)
    }
  }, [apiBasePath])

  // Fetch folders
  const fetchFolders = useCallback(async () => {
    setLoadingFolders(true)
    try {
      const res = await fetch(`${apiBasePath}/folders`)
      if (!res.ok) throw new Error('Failed to fetch')
      const data = await res.json()
      setFolders(data.data || [])
    } catch { /* silent */ } finally {
      setLoadingFolders(false)
    }
  }, [apiBasePath])

  // Fetch storage usage
  const fetchUsage = useCallback(async () => {
    setLoadingUsage(true)
    try {
      const res = await fetch(`${apiBasePath}/usage`)
      if (!res.ok) throw new Error('Failed to fetch')
      const data = await res.json()
      setStorageUsage(data.data)
    } catch { /* silent */ } finally {
      setLoadingUsage(false)
    }
  }, [apiBasePath])

  // Initial fetch
  useEffect(() => {
    fetchCategories()
    fetchFolders()
    fetchUsage()
  }, [fetchCategories, fetchFolders, fetchUsage])

  // Fetch files on filter change
  useEffect(() => {
    const timer = setTimeout(() => fetchFiles(), search ? 300 : 0)
    return () => clearTimeout(timer)
  }, [fetchFiles, search])

  // Reset page when filters change
  useEffect(() => {
    setPage(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategory, activeFolderId])

  const refreshAll = () => {
    fetchFiles()
    fetchCategories()
    fetchFolders()
    fetchUsage()
  }

  // Delete single file
  const handleDeleteFile = async () => {
    if (!deleteTarget) return
    try {
      const res = await fetch(`${apiBasePath}/${deleteTarget.id}`, { method: "DELETE" })
      const data = await res.json()
      if (res.ok && data.success) {
        toast({ title: "تم الحذف", description: "تم حذف الملف بنجاح" })
        refreshAll()
        if (detailFileId === deleteTarget.id) {
          setDetailFileId(null)
          setShowDetailPanel(false)
        }
      } else {
        throw new Error(data.error)
      }
    } catch (err) {
      toast({
        title: "خطأ",
        description: err instanceof Error ? err.message : "فشل في حذف الملف",
        variant: "destructive",
      })
    } finally {
      setDeleteTarget(null)
    }
  }

  // Bulk delete
  const handleBulkDelete = async () => {
    if (!bulkDeleteIds || bulkDeleteIds.length === 0) return
    try {
      const res = await fetch(`${apiBasePath}/bulk`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ media_ids: bulkDeleteIds }),
      })
      const data = await res.json()
      if (res.ok) {
        toast({
          title: "تم الحذف",
          description: `تم حذف ${data.deleted || bulkDeleteIds.length} ملف`,
        })
        setSelectedIds([])
        refreshAll()
      } else {
        throw new Error(data.error)
      }
    } catch (err) {
      toast({
        title: "خطأ",
        description: err instanceof Error ? err.message : "فشل في الحذف",
        variant: "destructive",
      })
    } finally {
      setBulkDeleteIds(null)
    }
  }

  // Create/Edit folder
  const handleSaveFolder = async () => {
    if (!folderName.trim()) return
    setFolderSaving(true)
    try {
      if (editingFolder) {
        const res = await fetch(`${apiBasePath}/folders/${editingFolder.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: folderName.trim() }),
        })
        const data = await res.json()
        if (!data.success) throw new Error(data.error)
        toast({ title: "تم التحديث", description: "تم تحديث المجلد" })
      } else {
        const res = await fetch(`${apiBasePath}/folders`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: folderName.trim(),
            parent_folder_id: activeFolderId || null,
          }),
        })
        const data = await res.json()
        if (!data.success) throw new Error(data.error)
        toast({ title: "تم الإنشاء", description: "تم إنشاء المجلد" })
      }
      fetchFolders()
      setFolderDialogOpen(false)
      setFolderName("")
      setEditingFolder(null)
    } catch (err) {
      toast({
        title: "خطأ",
        description: err instanceof Error ? err.message : "فشل في حفظ المجلد",
        variant: "destructive",
      })
    } finally {
      setFolderSaving(false)
    }
  }

  // Delete folder
  const handleDeleteFolder = async () => {
    if (!deletingFolder) return
    try {
      const res = await fetch(`${apiBasePath}/folders/${deletingFolder.id}?confirm=true`, {
        method: "DELETE",
      })
      const data = await res.json()
      if (data.success) {
        toast({ title: "تم الحذف", description: "تم حذف المجلد" })
        if (activeFolderId === deletingFolder.id) setActiveFolderId(null)
        fetchFolders()
        fetchFiles()
      } else {
        throw new Error(data.error)
      }
    } catch (err) {
      toast({
        title: "خطأ",
        description: err instanceof Error ? err.message : "فشل في حذف المجلد",
        variant: "destructive",
      })
    } finally {
      setDeletingFolder(null)
    }
  }

  // Picker select handler
  const handlePickerSelect = (file: MediaFileItem) => {
    if (mode !== "picker" || !onSelect) return
    if (maxSelect === 1) {
      onSelect([file])
      return
    }
    const isSelected = selectedIds.includes(file.id)
    if (isSelected) {
      setSelectedIds((prev) => prev.filter((id) => id !== file.id))
    } else {
      if (maxSelect && selectedIds.length >= maxSelect) return
      setSelectedIds((prev) => [...prev, file.id])
    }
  }

  const handlePickerConfirm = () => {
    if (mode !== "picker" || !onSelect) return
    const selectedFiles = files.filter((f) => selectedIds.includes(f.id))
    onSelect(selectedFiles)
  }

  const isPicker = mode === "picker"

  return (
    <div className="flex h-full flex-col">
      {/* Top bar */}
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        {!isPicker && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0 lg:hidden"
            onClick={() => setShowSidebar(!showSidebar)}
          >
            {showSidebar ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </Button>
        )}

        <div className="relative flex-1">
          <Search className="absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="بحث في الملفات..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 pe-9 text-sm"
          />
        </div>

        <div className="flex items-center gap-1.5">
          <Button size="sm" className="h-9" onClick={() => setShowUpload(true)}>
            <Upload className="me-1.5 h-3.5 w-3.5" /> رفع
          </Button>
          <Button variant="outline" size="sm" className="h-9" onClick={() => setShowUrlInput(true)}>
            <Link2 className="me-1.5 h-3.5 w-3.5" /> رابط
          </Button>
          {!isPicker && canDelete && (
            <Button
              variant={showTrash ? "default" : "ghost"}
              size="sm"
              className="h-9 w-9 p-0"
              onClick={() => setShowTrash(!showTrash)}
              title="سلة المحذوفات"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            variant={showFilters ? "default" : "ghost"}
            size="sm"
            className="h-9 w-9 p-0"
            onClick={() => setShowFilters(!showFilters)}
            title="فلاتر متقدمة"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
          </Button>
          <Button variant="ghost" size="sm" className="h-9 w-9 p-0" onClick={refreshAll}>
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Advanced filters */}
      {showFilters && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-muted/40 px-4 py-2">
          {!fileTypeFilter && (
            <select
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
              value={fileTypeFilterLocal || ""}
              onChange={(e) => { setFileTypeFilterLocal(e.target.value || null); setPage(1) }}
            >
              <option value="">كل الأنواع</option>
              <option value="image">صور</option>
              <option value="video">فيديو</option>
              <option value="document">مستندات</option>
              <option value="audio">صوتيات</option>
            </select>
          )}
          <select
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
            value={sourceTypeFilter || ""}
            onChange={(e) => { setSourceTypeFilter(e.target.value || null); setPage(1) }}
          >
            <option value="">كل المصادر</option>
            <option value="upload">مرفوع</option>
            <option value="external_url">رابط خارجي</option>
          </select>
          <select
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
            value={sortBy}
            onChange={(e) => { setSortBy(e.target.value); setPage(1) }}
          >
            <option value="created_at">تاريخ الإنشاء</option>
            <option value="file_size">الحجم</option>
            <option value="original_file_name">الاسم</option>
          </select>
          <select
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs"
            value={sortOrder}
            onChange={(e) => { setSortOrder(e.target.value); setPage(1) }}
          >
            <option value="desc">تنازلي</option>
            <option value="asc">تصاعدي</option>
          </select>
          {(sourceTypeFilter || fileTypeFilterLocal || sortBy !== "created_at" || sortOrder !== "desc") && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 text-xs"
              onClick={() => {
                setSourceTypeFilter(null)
                setFileTypeFilterLocal(null)
                setSortBy("created_at")
                setSortOrder("desc")
                setPage(1)
              }}
            >
              مسح الفلاتر
            </Button>
          )}
        </div>
      )}

      {/* Trash view — replaces normal content */}
      {showTrash && !isPicker ? (
        <MediaTrashPanel
          apiBasePath={apiBasePath}
          onBack={() => setShowTrash(false)}
          onRefreshLibrary={refreshAll}
        />
      ) : (
      <>
      {/* Category filter */}
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        <div className="flex-1 overflow-hidden">
          <MediaCategoryFilter
            categories={categories}
            loading={loadingCategories}
            activeSlug={activeCategory}
            onChange={(slug) => setActiveCategory(slug)}
          />
        </div>
        {!isPicker && (
          <MediaCategoryManager
            categories={categories}
            apiBasePath={apiBasePath}
            onCategoriesChange={fetchCategories}
          />
        )}
      </div>

      {/* Main body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar: folders + storage */}
        {showSidebar && !isPicker && (
          <div className="flex w-56 shrink-0 flex-col border-s border-border lg:w-64">
            <div className="flex-1 overflow-y-auto p-3">
              <MediaFolderTree
                folders={folders}
                loading={loadingFolders}
                activeFolderId={activeFolderId}
                onFolderSelect={setActiveFolderId}
                onCreateFolder={() => {
                  setEditingFolder(null)
                  setFolderName("")
                  setFolderDialogOpen(true)
                }}
                onEditFolder={(f) => {
                  setEditingFolder(f)
                  setFolderName(f.name)
                  setFolderDialogOpen(true)
                }}
                onDeleteFolder={setDeletingFolder}
              />
            </div>
            <div className="border-t border-border p-3">
              <MediaStorageBar usage={storageUsage} loading={loadingUsage} compact />
            </div>
          </div>
        )}

        {/* File grid */}
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-4">
            <MediaGrid
              files={files}
              loading={loadingFiles}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              selectable={isPicker || true}
              selectedIds={selectedIds}
              onSelectionChange={setSelectedIds}
              onFileClick={(file) => {
                if (isPicker) {
                  handlePickerSelect(file)
                } else {
                  setDetailFileId(file.id)
                  setShowDetailPanel(true)
                }
              }}
              onFileEdit={(file) => {
                setDetailFileId(file.id)
                setShowDetailPanel(true)
              }}
              onFileDelete={canDelete ? setDeleteTarget : undefined}
              onBulkDelete={canDelete ? setBulkDeleteIds : undefined}
              onBulkMove={(ids) => setMoveTargetIds(ids)}
              emptyMessage={
                search
                  ? "لا توجد نتائج للبحث"
                  : activeFolderId
                    ? "لا توجد ملفات في هذا المجلد"
                    : "لا توجد ملفات بعد. ابدأ بالرفع!"
              }
            />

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
                  صفحة {page} من {totalPages} ({totalFiles} ملف)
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
          </div>

          {/* Picker footer */}
          {isPicker && selectedIds.length > 0 && (
            <div className="flex items-center justify-between border-t border-border bg-muted/40 px-4 py-3">
              <span className="text-sm text-muted-foreground">
                {selectedIds.length} ملف محدد
                {maxSelect && ` (الحد الأقصى ${maxSelect})`}
              </span>
              <Button size="sm" onClick={handlePickerConfirm}>
                تأكيد الاختيار
              </Button>
            </div>
          )}
        </div>

        {/* Detail panel */}
        {showDetailPanel && !isPicker && (
          <MediaDetailPanel
            fileId={detailFileId}
            apiBasePath={apiBasePath}
            onClose={() => {
              setShowDetailPanel(false)
              setDetailFileId(null)
            }}
            onDelete={canDelete ? setDeleteTarget : undefined}
            onUpdate={fetchFiles}
          />
        )}
      </div>
      </>
      )}

      {/* Upload dialog */}
      <Dialog open={showUpload} onOpenChange={setShowUpload}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>رفع ملفات</DialogTitle>
            <DialogDescription className="sr-only">رفع ملفات وسائط جديدة</DialogDescription>
          </DialogHeader>
          <MediaUploadZone
            categorySlug={activeCategory}
            folderId={activeFolderId}
            apiBasePath={apiBasePath}
            onUploadComplete={() => {
              refreshAll()
            }}
          />
        </DialogContent>
      </Dialog>

      {/* URL input dialog */}
      <Dialog open={showUrlInput} onOpenChange={setShowUrlInput}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>إضافة رابط خارجي</DialogTitle>
            <DialogDescription className="sr-only">إضافة ملف وسائط من رابط خارجي</DialogDescription>
          </DialogHeader>
          <MediaUrlInput
            folderId={activeFolderId}
            apiBasePath={apiBasePath}
            onComplete={() => {
              refreshAll()
            }}
          />
        </DialogContent>
      </Dialog>

      {/* Folder create/edit dialog */}
      <Dialog open={folderDialogOpen} onOpenChange={setFolderDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{editingFolder ? "تعديل المجلد" : "مجلد جديد"}</DialogTitle>
            <DialogDescription className="sr-only">{editingFolder ? "تعديل اسم المجلد" : "إنشاء مجلد جديد"}</DialogDescription>
          </DialogHeader>
          <Input
            placeholder="اسم المجلد"
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSaveFolder()}
            autoFocus
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setFolderDialogOpen(false)}>
              إلغاء
            </Button>
            <Button onClick={handleSaveFolder} disabled={folderSaving || !folderName.trim()}>
              {folderSaving ? "جاري الحفظ..." : editingFolder ? "تحديث" : "إنشاء"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Single delete confirm */}
      <AlertDialog open={!!deleteTarget} onOpenChange={() => setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف الملف</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من حذف &quot;{deleteTarget?.original_file_name}&quot;؟
              سيتم نقل الملف إلى السلة.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteFile} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              حذف
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Bulk delete confirm */}
      <AlertDialog open={!!bulkDeleteIds} onOpenChange={() => setBulkDeleteIds(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف {bulkDeleteIds?.length} ملف</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من حذف الملفات المحددة؟ سيتم نقلها إلى السلة.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={handleBulkDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              حذف الكل
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Move to folder dialog */}
      <MediaMoveDialog
        open={!!moveTargetIds}
        onOpenChange={(open) => { if (!open) setMoveTargetIds(null) }}
        mediaIds={moveTargetIds || []}
        folders={folders}
        currentFolderId={activeFolderId}
        apiBasePath={apiBasePath}
        onMoveComplete={() => {
          setSelectedIds([])
          setMoveTargetIds(null)
          refreshAll()
        }}
      />

      {/* Folder delete confirm */}
      <AlertDialog open={!!deletingFolder} onOpenChange={() => setDeletingFolder(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف المجلد</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من حذف المجلد &quot;{deletingFolder?.name}&quot;؟
              {deletingFolder && (deletingFolder.file_count > 0 || deletingFolder.subfolder_count > 0) && (
                <span className="mt-1 block text-warning">
                  سيتم نقل {deletingFolder.file_count} ملف و{deletingFolder.subfolder_count} مجلد فرعي إلى المجلد الأصلي.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteFolder} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              حذف المجلد
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
