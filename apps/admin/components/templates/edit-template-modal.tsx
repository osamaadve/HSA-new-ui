"use client"

import { useState, useEffect } from "react"
import { Save, X, Loader2, Eye } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SelectField, SelectItem } from "@/components/ui/select"
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from "@/components/ui/modal"
import { toast } from "@/components/ui/use-toast"
import { Template, TEMPLATE_INDUSTRIES, TEMPLATE_ICONS } from "@/lib/types/template"
import { TemplatePreview } from "./template-preview"
import { Switch } from "@/components/ui/switch"

interface EditTemplateModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  template: Template | null
}

export function EditTemplateModal({
  open,
  onOpenChange,
  onSuccess,
  template
}: EditTemplateModalProps) {
  const [loading, setLoading] = useState(false)
  const [showPreview, setShowPreview] = useState(false)
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    industry: "general",
    icon: "building-2",
    is_active: true,
    is_default: false,
  })

  // Update form when template changes
  useEffect(() => {
    if (template) {
      setFormData({
        name: template.name,
        description: template.description || "",
        industry: template.industry,
        icon: template.icon,
        is_active: template.is_active,
        is_default: template.is_default,
      })
    }
  }, [template])

  const handleSubmit = async () => {
    if (!template) return

    if (!formData.name) {
      toast({
        title: "خطأ في التحقق",
        description: "الاسم مطلوب",
        variant: "destructive",
      })
      return
    }

    try {
      setLoading(true)
      const response = await fetch(`/api/admin/templates/${template.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          description: formData.description || null,
          industry: formData.industry,
          icon: formData.icon,
          is_active: formData.is_active,
          is_default: formData.is_default,
        }),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to update template')
      }

      toast({
        title: "Success",
        description: "Template updated successfully",
        variant: "success",
      })

      onOpenChange(false)
      onSuccess()
    } catch (error: unknown) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update template",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  if (!template) return null

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="sm:max-w-4xl max-h-[90vh] overflow-y-auto">
        <ModalHeader>
          <ModalTitle>تعديل القالب</ModalTitle>
          <ModalDescription>
            تحديث إعدادات القالب والبيانات الوصفية. لا يمكن تغيير اسم المخطط.
          </ModalDescription>
        </ModalHeader>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Left Column - Form */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="اسم القالب"
                placeholder="دعم المستشفى"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                containerClassName="col-span-1"
              />

              <Input
                label="اسم المخطط"
                value={template.schema_name}
                disabled
                helperText="لا يمكن تغييره بعد الإنشاء"
                containerClassName="col-span-1"
              />

              <Input
                label="الوصف"
                placeholder="قالب دعم صحي شامل..."
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                containerClassName="col-span-1 md:col-span-2"
              />

              <SelectField
                label="الصناعة"
                value={formData.industry}
                onValueChange={(value) => setFormData({ ...formData, industry: value })}
              >
                {TEMPLATE_INDUSTRIES.map((industry) => (
                  <SelectItem key={industry.value} value={industry.value}>
                    {industry.label}
                  </SelectItem>
                ))}
              </SelectField>

              <SelectField
                label="الأيقونة"
                value={formData.icon}
                onValueChange={(value) => setFormData({ ...formData, icon: value })}
              >
                {TEMPLATE_ICONS.map((icon) => (
                  <SelectItem key={icon} value={icon}>
                    {icon.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                  </SelectItem>
                ))}
              </SelectField>
            </div>


            <div className="space-y-3 rounded-lg border p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">نشط</p>
                  <p className="text-xs text-muted-foreground">
                    القوالب غير النشطة مخفية من إنشاء المستأجر
                  </p>
                </div>
                <Switch
                  checked={formData.is_active}
                  onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">قالب افتراضي</p>
                  <p className="text-xs text-muted-foreground">
                    يُستخدم عند عدم اختيار قالب أثناء إنشاء المستأجر
                  </p>
                </div>
                <Switch
                  checked={formData.is_default}
                  onCheckedChange={(checked) => setFormData({ ...formData, is_default: checked })}
                />
              </div>
            </div>

            <div className="text-xs text-muted-foreground">
              <p><strong>عدد المستأجرين:</strong> {template.tenant_count || 0}</p>
              <p><strong>تاريخ الإنشاء:</strong> {new Date(template.created_at).toLocaleDateString('ar')}</p>
            </div>
          </div>

          {/* Right Column - Preview */}
          <div className="space-y-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowPreview(!showPreview)}
              className="w-full"
            >
              <Eye className="h-4 w-4" />
              {showPreview ? 'إخفاء المعاينة' : 'إظهار معاينة البيانات الأولية'}
            </Button>

            {showPreview && (
              <div className="rounded-lg border p-4">
                <TemplatePreview templateId={template.id} />
              </div>
            )}
          </div>
        </div>

        <ModalFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            <X className="h-4 w-4" />
            إلغاء
          </Button>
          <Button onClick={handleSubmit} disabled={loading}>
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            حفظ التغييرات
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
