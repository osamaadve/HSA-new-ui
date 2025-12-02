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
        title: "Validation Error",
        description: "Name is required",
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
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to update template",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  if (!template) return null

  return (
    <Modal open={open} onOpenChange={onOpenChange}>
      <ModalContent className="max-w-2xl">
        <ModalHeader>
          <ModalTitle>Edit Template</ModalTitle>
          <ModalDescription>
            Update template settings and metadata. Schema name cannot be changed.
          </ModalDescription>
        </ModalHeader>

        <div className="grid gap-6 md:grid-cols-2">
          {/* Left Column - Form */}
          <div className="space-y-4">
            <Input
              label="Template Name"
              placeholder="Hospital Support"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            />

            <Input
              label="Schema Name"
              value={template.schema_name}
              disabled
              helperText="Cannot be changed after creation"
            />

            <Input
              label="Description"
              placeholder="Comprehensive healthcare support template..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Industry"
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
                label="Icon"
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
                  <p className="text-sm font-medium">Active</p>
                  <p className="text-xs text-muted-foreground">
                    Inactive templates are hidden from tenant creation
                  </p>
                </div>
                <Switch
                  checked={formData.is_active}
                  onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                />
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Default Template</p>
                  <p className="text-xs text-muted-foreground">
                    Used when no template is selected during tenant creation
                  </p>
                </div>
                <Switch
                  checked={formData.is_default}
                  onCheckedChange={(checked) => setFormData({ ...formData, is_default: checked })}
                />
              </div>
            </div>

            <div className="text-xs text-muted-foreground">
              <p><strong>Tenant Count:</strong> {template.tenant_count || 0}</p>
              <p><strong>Created:</strong> {new Date(template.created_at).toLocaleDateString()}</p>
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
              {showPreview ? 'Hide Preview' : 'Show Seed Data Preview'}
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
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={loading}>
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save Changes
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  )
}
