"use client"

import { useState, useEffect } from "react"
import { Save, X, Loader2 } from "lucide-react"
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

interface CreateTemplateModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  templates: Template[]
}

export function CreateTemplateModal({
  open,
  onOpenChange,
  onSuccess,
  templates
}: CreateTemplateModalProps) {
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    name: "",
    slug: "",
    description: "",
    industry: "general",
    icon: "building-2",
    base_template_id: "",
  })

  // Auto-generate slug from name
  useEffect(() => {
    const slug = formData.name
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .slice(0, 50)
    setFormData(prev => ({ ...prev, slug }))
  }, [formData.name])

  const handleSubmit = async () => {
    if (!formData.name || !formData.slug) {
      toast({
        title: "خطأ في التحقق",
        description: "الاسم والمعرف مطلوبان",
        variant: "destructive",
      })
      return
    }

    try {
      setLoading(true)
      const response = await fetch('/api/admin/templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name,
          slug: formData.slug,
          description: formData.description || undefined,
          industry: formData.industry,
          icon: formData.icon,
          base_template_id: formData.base_template_id || undefined,
        }),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to create template')
      }

      toast({
        title: "تم بنجاح",
        description: "تم إنشاء القالب بنجاح",
        variant: "success",
      })

      onOpenChange(false)
      resetForm()
      onSuccess()
    } catch (error: unknown) {
      toast({
        title: "خطأ",
        description: error instanceof Error ? error.message : "فشل في إنشاء القالب",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const resetForm = () => {
    setFormData({
      name: "",
      slug: "",
      description: "",
      industry: "general",
      icon: "building-2",
      base_template_id: "",
    })
  }

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="sm:max-w-2xl">
        <ModalHeader>
          <ModalTitle>إنشاء قالب جديد</ModalTitle>
          <ModalDescription>
            إنشاء قالب جديد خاص بالصناعة لتوفير المستأجرين.
          </ModalDescription>
        </ModalHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="اسم القالب"
            placeholder="دعم المستشفى"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            containerClassName="col-span-1"
          />

          <Input
            label="المعرف"
            placeholder="hospital-support"
            value={formData.slug}
            onChange={(e) => setFormData({
              ...formData,
              slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')
            })}
            helperText="معرف آمن لعنوان URL. يتم إنشاؤه تلقائياً من الاسم."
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

          <div className="col-span-1 md:col-span-2">
            <SelectField
              label="القالب الأساسي (استنساخ من)"
              value={formData.base_template_id}
              onValueChange={(value) => setFormData({ ...formData, base_template_id: value })}
            >
              <SelectItem value="">القالب الافتراضي</SelectItem>
              {templates.filter(t => t.is_active).map((template) => (
                <SelectItem key={template.id} value={template.id}>
                  {template.name}
                </SelectItem>
              ))}
            </SelectField>
          </div>
        </div>

        <ModalFooter>
          <Button
            variant="outline"
            onClick={() => {
              onOpenChange(false)
              resetForm()
            }}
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
            إنشاء القالب
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
