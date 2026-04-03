"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/components/ui/use-toast"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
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
  Settings2, Plus, Pencil, Trash2, Loader2, Lock,
} from "lucide-react"
import { type MediaCategory } from "./media-category-filter"

interface MediaCategoryManagerProps {
  categories: MediaCategory[]
  apiBasePath: string
  onCategoriesChange: () => void
}

interface CategoryFormData {
  name_ar: string
  name_en: string
  description: string
  icon: string
  color: string
  display_order: number
}

const DEFAULT_FORM: CategoryFormData = {
  name_ar: "",
  name_en: "",
  description: "",
  icon: "",
  color: "#3b82f6",
  display_order: 0,
}

const ICON_OPTIONS = [
  { value: "briefcase", label: "حقيبة" },
  { value: "shopping-bag", label: "تسوق" },
  { value: "user", label: "مستخدم" },
  { value: "file-text", label: "مستند" },
  { value: "message-circle", label: "رسالة" },
  { value: "paperclip", label: "مرفق" },
  { value: "palette", label: "تصميم" },
  { value: "video", label: "فيديو" },
  { value: "folder", label: "مجلد" },
]

export function MediaCategoryManager({
  categories,
  apiBasePath,
  onCategoriesChange,
}: MediaCategoryManagerProps) {
  const { toast } = useToast()
  const [listOpen, setListOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editingCategory, setEditingCategory] = useState<MediaCategory | null>(null)
  const [deletingCategory, setDeletingCategory] = useState<MediaCategory | null>(null)
  const [form, setForm] = useState<CategoryFormData>(DEFAULT_FORM)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const openCreate = () => {
    setEditingCategory(null)
    setForm({
      ...DEFAULT_FORM,
      display_order: categories.length,
    })
    setFormOpen(true)
  }

  const openEdit = (cat: MediaCategory) => {
    setEditingCategory(cat)
    setForm({
      name_ar: cat.name_ar,
      name_en: cat.name_en,
      description: "",
      icon: cat.icon || "",
      color: cat.color || "#3b82f6",
      display_order: 0,
    })
    setFormOpen(true)
  }

  const handleSave = async () => {
    if (!form.name_ar && !form.name_en) {
      toast({ title: "خطأ", description: "يجب إدخال اسم واحد على الأقل", variant: "destructive" })
      return
    }

    setSaving(true)
    try {
      if (editingCategory) {
        const res = await fetch(`${apiBasePath}/categories/${editingCategory.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name_ar: form.name_ar || undefined,
            name_en: form.name_en || undefined,
            description: form.description || undefined,
            icon: form.icon || undefined,
            color: form.color || undefined,
          }),
        })
        const data = await res.json()
        if (!res.ok || !data.success) {
          throw new Error(data.error || "فشل في تحديث التصنيف")
        }
        toast({ title: "تم التحديث", description: "تم تحديث التصنيف بنجاح" })
      } else {
        const res = await fetch(`${apiBasePath}/categories`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name_ar: form.name_ar,
            name_en: form.name_en,
            description: form.description || undefined,
            icon: form.icon || undefined,
            color: form.color || undefined,
            display_order: form.display_order,
          }),
        })
        const data = await res.json()
        if (!res.ok || !data.success) {
          throw new Error(data.error || "فشل في إنشاء التصنيف")
        }
        toast({ title: "تم الإنشاء", description: "تم إنشاء التصنيف بنجاح" })
      }
      setFormOpen(false)
      onCategoriesChange()
    } catch (err) {
      toast({
        title: "خطأ",
        description: err instanceof Error ? err.message : "فشل في حفظ التصنيف",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deletingCategory) return
    setDeleting(true)
    try {
      const res = await fetch(`${apiBasePath}/categories/${deletingCategory.id}`, {
        method: "DELETE",
      })
      const data = await res.json()
      if (res.ok && data.success) {
        toast({ title: "تم الحذف", description: "تم حذف التصنيف" })
        onCategoriesChange()
      } else {
        throw new Error(data.error || "فشل في حذف التصنيف")
      }
    } catch (err) {
      toast({
        title: "خطأ",
        description: err instanceof Error ? err.message : "فشل في حذف التصنيف",
        variant: "destructive",
      })
    } finally {
      setDeleting(false)
      setDeletingCategory(null)
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="h-9 w-9 shrink-0 p-0"
        onClick={() => setListOpen(true)}
        title="إدارة التصنيفات"
      >
        <Settings2 className="h-3.5 w-3.5" />
      </Button>

      {/* Category list dialog */}
      <Dialog open={listOpen} onOpenChange={setListOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>إدارة تصنيفات الوسائط</DialogTitle>
            <DialogDescription className="sr-only">عرض وإدارة تصنيفات الوسائط</DialogDescription>
          </DialogHeader>

          <div className="max-h-72 space-y-1.5 overflow-y-auto">
            {categories.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">لا توجد تصنيفات</p>
            ) : (
              categories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center gap-3 rounded-lg border border-border p-2.5"
                >
                  {cat.color && (
                    <div
                      className="h-3 w-3 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{cat.name_ar}</p>
                    <p className="truncate text-xs text-muted-foreground">{cat.name_en}</p>
                  </div>
                  <Badge variant="secondary" className="text-xs shrink-0">
                    {cat.file_count}
                  </Badge>
                  {cat.is_system ? (
                    <span title="تصنيف نظام"><Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /></span>
                  ) : (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0"
                        onClick={() => openEdit(cat)}
                      >
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                        onClick={() => setDeletingCategory(cat)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setListOpen(false)}>
              إغلاق
            </Button>
            <Button onClick={openCreate}>
              <Plus className="me-1.5 h-3.5 w-3.5" />
              تصنيف جديد
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create/Edit form dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {editingCategory ? "تعديل التصنيف" : "تصنيف جديد"}
            </DialogTitle>
            <DialogDescription className="sr-only">{editingCategory ? "تعديل بيانات التصنيف" : "إنشاء تصنيف جديد"}</DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium">الاسم (عربي)</label>
              <Input
                value={form.name_ar}
                onChange={(e) => setForm((p) => ({ ...p, name_ar: e.target.value }))}
                placeholder="مثال: صور المنتجات"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium">Name (English)</label>
              <Input
                value={form.name_en}
                onChange={(e) => setForm((p) => ({ ...p, name_en: e.target.value }))}
                placeholder="e.g. Product Photos"
                dir="ltr"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium">الوصف</label>
              <Input
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="وصف اختياري"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium">الأيقونة</label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  value={form.icon}
                  onChange={(e) => setForm((p) => ({ ...p, icon: e.target.value }))}
                >
                  <option value="">بدون</option>
                  {ICON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium">اللون</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.color}
                    onChange={(e) => setForm((p) => ({ ...p, color: e.target.value }))}
                    className="h-9 w-9 cursor-pointer rounded border border-input"
                  />
                  <Input
                    value={form.color}
                    onChange={(e) => setForm((p) => ({ ...p, color: e.target.value }))}
                    dir="ltr"
                    className="flex-1"
                  />
                </div>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              إلغاء
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? (
                <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> جاري الحفظ...</>
              ) : editingCategory ? (
                "تحديث"
              ) : (
                "إنشاء"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <AlertDialog open={!!deletingCategory} onOpenChange={() => setDeletingCategory(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>حذف التصنيف</AlertDialogTitle>
            <AlertDialogDescription>
              هل أنت متأكد من حذف التصنيف &quot;{deletingCategory?.name_ar}&quot;؟
              {deletingCategory && deletingCategory.file_count > 0 && (
                <span className="mt-1 block text-warning">
                  يحتوي على {deletingCategory.file_count} ملف — سيتم إزالة التصنيف من الملفات.
                </span>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? (
                <><Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" /> جاري الحذف...</>
              ) : (
                "حذف"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
