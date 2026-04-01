"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { useToast } from "@/components/ui/use-toast"
import {
  X, Save, Trash2, ExternalLink, Copy, CheckCircle2,
  Image, Video, FileText, Music, File, Calendar,
  Tag, FolderOpen,
} from "lucide-react"
import { type MediaFileItem, formatFileSize, getPublicUrl } from "./media-card"

const FILE_TYPE_ICONS: Record<string, React.ElementType> = {
  image: Image,
  video: Video,
  document: FileText,
  audio: Music,
  other: File,
}

interface MediaUsage {
  services: Array<{ service_id: string; usage_type: string; service_name: string }>
  products: Array<{ product_id: string; usage_type: string; product_name: string }>
  knowledge: Array<{ article_id: string; usage_type: string; article_title: string }>
}

interface MediaFileDetail extends MediaFileItem {
  usage?: MediaUsage
}

interface MediaDetailPanelProps {
  fileId: string | null
  onClose: () => void
  onDelete?: (file: MediaFileItem) => void
  onUpdate?: () => void
  apiBasePath?: string
}

export function MediaDetailPanel({
  fileId,
  onClose,
  onDelete,
  onUpdate,
  apiBasePath = "/api/manager/media",
}: MediaDetailPanelProps) {
  const { toast } = useToast()
  const [file, setFile] = useState<MediaFileDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [editForm, setEditForm] = useState({
    title_ar: "",
    title_en: "",
    alt_text_ar: "",
    alt_text_en: "",
    tags: "",
  })

  useEffect(() => {
    if (!fileId) {
      setFile(null)
      return
    }
    fetchFile(fileId)
  }, [fileId])

  const fetchFile = async (id: string) => {
    setLoading(true)
    try {
      const res = await fetch(`${apiBasePath}/${id}`)
      const data = await res.json()
      if (data.success) {
        setFile(data.data)
        setEditForm({
          title_ar: data.data.title_ar || "",
          title_en: data.data.title_en || "",
          alt_text_ar: data.data.alt_text_ar || "",
          alt_text_en: data.data.alt_text_en || "",
          tags: (data.data.tags || []).join(", "),
        })
      }
    } catch {
      toast({ title: "خطأ", description: "فشل في تحميل تفاصيل الملف", variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async () => {
    if (!file) return
    setSaving(true)
    try {
      const tags = editForm.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)

      const res = await fetch(`${apiBasePath}/${file.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title_ar: editForm.title_ar || null,
          title_en: editForm.title_en || null,
          alt_text_ar: editForm.alt_text_ar || null,
          alt_text_en: editForm.alt_text_en || null,
          tags,
        }),
      })
      const data = await res.json()
      if (data.success) {
        toast({ title: "تم الحفظ", description: "تم تحديث بيانات الملف" })
        onUpdate?.()
        fetchFile(file.id)
      } else {
        throw new Error(data.error)
      }
    } catch (err) {
      toast({
        title: "خطأ",
        description: err instanceof Error ? err.message : "فشل في الحفظ",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  const copyUrl = () => {
    if (!file) return
    const url = file.source_type === "external_url"
      ? file.external_url || ""
      : file.file_path
        ? getPublicUrl(file.file_path)
        : ""
    navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (!fileId) return null

  const Icon = file ? (FILE_TYPE_ICONS[file.file_type] || File) : File
  const fileUrl = file
    ? file.source_type === "external_url"
      ? file.external_url
      : file.file_path
        ? getPublicUrl(file.file_path)
        : null
    : null

  return (
    <div className="flex h-full w-80 flex-col border-e border-border bg-card lg:w-96">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h3 className="text-sm font-semibold">تفاصيل الملف</h3>
        <button onClick={onClose} className="rounded-full p-1.5 hover:bg-muted">
          <X className="h-4 w-4" />
        </button>
      </div>

      {loading ? (
        <div className="space-y-4 p-4">
          <Skeleton className="aspect-video w-full rounded-xl" />
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
          <div className="space-y-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        </div>
      ) : file ? (
        <div className="flex-1 overflow-y-auto">
          <div className="relative w-full overflow-hidden bg-muted">
            {file.file_type === "image" && fileUrl ? (
              <img
                src={fileUrl}
                alt={file.alt_text_en || file.original_file_name}
                className="w-full object-contain"
                style={{ maxHeight: "240px" }}
              />
            ) : (
              <div className="flex items-center justify-center py-12">
                <Icon className="h-16 w-16 text-muted-foreground/50" />
              </div>
            )}
          </div>

          <div className="space-y-4 p-4">
            <div>
              <p className="text-sm font-semibold">{file.original_file_name}</p>
              <p className="text-xs text-muted-foreground">{file.mime_type}</p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <Badge variant="outline" size="sm">
                <Icon className="me-1 h-3 w-3" /> {file.file_type}
              </Badge>
              <Badge variant="outline" size="sm">
                {formatFileSize(file.file_size)}
              </Badge>
              {file.width && file.height && (
                <Badge variant="outline" size="sm">
                  {file.width}×{file.height}
                </Badge>
              )}
              {file.source_type === "external_url" && (
                <Badge variant="secondary" size="sm">
                  <ExternalLink className="me-1 h-3 w-3" /> رابط خارجي
                </Badge>
              )}
            </div>

            {fileUrl && (
              <Button
                variant="outline"
                size="sm"
                className="w-full text-xs"
                onClick={copyUrl}
              >
                {copied ? (
                  <><CheckCircle2 className="me-1.5 h-3.5 w-3.5 text-success" /> تم النسخ!</>
                ) : (
                  <><Copy className="me-1.5 h-3.5 w-3.5" /> نسخ الرابط</>
                )}
              </Button>
            )}

            <div className="space-y-3 border-t border-border pt-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">العنوان (عربي)</label>
                <Input
                  value={editForm.title_ar}
                  onChange={(e) => setEditForm((p) => ({ ...p, title_ar: e.target.value }))}
                  placeholder="أدخل العنوان"
                  className="h-8 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Title (English)</label>
                <Input
                  value={editForm.title_en}
                  onChange={(e) => setEditForm((p) => ({ ...p, title_en: e.target.value }))}
                  placeholder="Enter title"
                  dir="ltr"
                  className="h-8 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">النص البديل (عربي)</label>
                <Input
                  value={editForm.alt_text_ar}
                  onChange={(e) => setEditForm((p) => ({ ...p, alt_text_ar: e.target.value }))}
                  placeholder="نص بديل للصورة"
                  className="h-8 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Alt Text (English)</label>
                <Input
                  value={editForm.alt_text_en}
                  onChange={(e) => setEditForm((p) => ({ ...p, alt_text_en: e.target.value }))}
                  placeholder="Alt text for image"
                  dir="ltr"
                  className="h-8 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">الوسوم</label>
                <Input
                  value={editForm.tags}
                  onChange={(e) => setEditForm((p) => ({ ...p, tags: e.target.value }))}
                  placeholder="وسم 1, وسم 2, ..."
                  className="h-8 text-sm"
                />
              </div>

              <Button
                size="sm"
                className="w-full"
                onClick={handleSave}
                disabled={saving}
              >
                <Save className="me-1.5 h-3.5 w-3.5" />
                {saving ? "جاري الحفظ..." : "حفظ التعديلات"}
              </Button>
            </div>

            <div className="space-y-2 border-t border-border pt-4">
              <p className="text-xs font-medium text-muted-foreground">معلومات إضافية</p>
              <div className="space-y-1.5 text-xs">
                {file.category_name_ar && (
                  <div className="flex items-center gap-2">
                    <Tag className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{file.category_name_ar}</span>
                  </div>
                )}
                {file.folder_name && (
                  <div className="flex items-center gap-2">
                    <FolderOpen className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{file.folder_name}</span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>{new Date(file.created_at).toLocaleDateString("ar-SA")}</span>
                </div>
              </div>
            </div>

            {file.usage && (
              <div className="space-y-2 border-t border-border pt-4">
                <p className="text-xs font-medium text-muted-foreground">الاستخدام</p>
                {file.usage.services.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium">الخدمات</p>
                    {file.usage.services.map((s, i) => (
                      <Badge key={i} variant="outline" size="sm">
                        {s.service_name} ({s.usage_type})
                      </Badge>
                    ))}
                  </div>
                )}
                {file.usage.products.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium">المنتجات</p>
                    {file.usage.products.map((p, i) => (
                      <Badge key={i} variant="outline" size="sm">
                        {p.product_name} ({p.usage_type})
                      </Badge>
                    ))}
                  </div>
                )}
                {file.usage.knowledge.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium">قاعدة المعرفة</p>
                    {file.usage.knowledge.map((k, i) => (
                      <Badge key={i} variant="outline" size="sm">
                        {k.article_title}
                      </Badge>
                    ))}
                  </div>
                )}
                {file.usage.services.length === 0 &&
                  file.usage.products.length === 0 &&
                  file.usage.knowledge.length === 0 && (
                  <p className="text-xs text-muted-foreground">لا يُستخدم حالياً</p>
                )}
              </div>
            )}

            {onDelete && (
              <div className="border-t border-border pt-4">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => onDelete(file)}
                >
                  <Trash2 className="me-1.5 h-3.5 w-3.5" /> حذف الملف
                </Button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center p-4">
          <p className="text-sm text-muted-foreground">لم يتم العثور على الملف</p>
        </div>
      )}
    </div>
  )
}
