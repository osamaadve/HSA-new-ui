"use client"

import { useState } from "react"
import { Shield, Plus, Pencil, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
    Modal,
    ModalContent,
    ModalDescription,
    ModalFooter,
    ModalHeader,
    ModalTitle,
} from "@/components/ui/modal"
import { useToast } from "@/components/ui/use-toast"
import {
    AdminPermissions,
    PermissionPreset,
    PERMISSION_PRESETS,
    PERMISSION_LABELS,
} from "@/lib/types/system-admin"

interface PermissionPresetsManagerProps {
    onApplyPreset?: (permissions: AdminPermissions) => void
}

const PERMISSION_KEYS: (keyof AdminPermissions)[] = [
    'tenants.view',
    'tenants.create',
    'tenants.edit',
    'tenants.delete',
    'templates.view',
    'templates.create',
    'system_admins.view',
    'system_admins.create',
    'users.view',
    'users.create',
    'teams.view',
    'tickets.view',
    'analytics.view',
    'dashboard.view',
    'billing.view',
    'settings.view',
    'ai_settings.view',
    'ai_settings.edit_tiers',
    'ai_settings.edit_channels',
    'ai_settings.edit_providers',
    'tenant_settings.ai_limits',
    'tenant_settings.ai_limits_edit',
    'tenant_settings.ai_channels',
    'tenant_settings.ai_channels_edit',
    'tenant_settings.ai_credentials',
    'tenant_settings.ai_credentials_edit',
]

export function PermissionPresetsManager({ onApplyPreset }: PermissionPresetsManagerProps) {
    const { toast } = useToast()
    const [presets, setPresets] = useState<PermissionPreset[]>(PERMISSION_PRESETS)
    const [editingPreset, setEditingPreset] = useState<PermissionPreset | null>(null)
    const [showCreateModal, setShowCreateModal] = useState(false)
    const [newPreset, setNewPreset] = useState<Partial<PermissionPreset>>({
        name: '',
        name_ar: '',
        permissions: {
            'tenants.view': false,
            'tenants.create': false,
            'tenants.edit': false,
            'tenants.delete': false,
            'tenants.manage_settings': false,
            'templates.view': false,
            'templates.create': false,
            'templates.edit': false,
            'templates.delete': false,
            'templates.set_default': false,
            'system_admins.view': false,
            'system_admins.create': false,
            'system_admins.edit': false,
            'system_admins.delete': false,
            'system_admins.manage_permissions': false,
            'system_admins.manage_security': false,
            'system_admins.bulk_actions': false,
            'system_admins.manage_tenant_assignments': false,
            'users.view': false,
            'users.create': false,
            'users.edit': false,
            'users.delete': false,
            'teams.view': false,
            'teams.create': false,
            'teams.edit': false,
            'teams.delete': false,
            'tickets.view': false,
            'tickets.manage': false,
            'tickets.assign': false,
            'tickets.delete': false,
            'analytics.view': false,
            'analytics.export': false,
            'dashboard.view': false,
            'billing.view': false,
            'billing.manage': false,
            'settings.view': false,
            'settings.edit': false,
            'activity_logs.view': false,
            'activity_logs.export': false,
            'tenant_settings.users': false,
            'tenant_settings.users_delete': false,
            'tenant_settings.teams': false,
            'tenant_settings.teams_delete': false,
            'tenant_settings.tickets': false,
            'tenant_settings.knowledge_base': false,
            'tenant_settings.knowledge_base_delete': false,
            'tenant_settings.integrations': false,
            'tenant_settings.notifications': false,
            'tenant_settings.landing_pages': false,
            'tenant_settings.landing_pages_publish': false,
            'tenant_settings.products': false,
            'tenant_settings.products_delete': false,
            'tenant_settings.categories': false,
            'tenant_settings.categories_delete': false,
            'tenant_settings.districts': false,
            'tenant_settings.districts_delete': false,
            'tenant_settings.priorities': false,
            'tenant_settings.priorities_delete': false,
            'tenant_settings.business_settings': false,
            'tenant_settings.media': false,
            'tenant_settings.media_delete': false,
            'tenant_settings.escalations': false,
            'tenant_settings.ai_limits': false,
            'tenant_settings.ai_limits_edit': false,
            'tenant_settings.ai_channels': false,
            'tenant_settings.ai_channels_edit': false,
            'tenant_settings.ai_credentials': false,
            'tenant_settings.ai_credentials_edit': false,
            'ai_settings.view': false,
            'ai_settings.edit_tiers': false,
            'ai_settings.edit_channels': false,
            'ai_settings.edit_providers': false,
            'global_users.view': false,
            'global_users.manage': false,
        }
    })

    const handleCreatePreset = () => {
        if (!newPreset.name || !newPreset.name_ar) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "يرجى إدخال اسم القالب بالإنجليزية والعربية",
            })
            return
        }

        const preset: PermissionPreset = {
            id: `custom_${Date.now()}`,
            name: newPreset.name,
            name_ar: newPreset.name_ar,
            permissions: newPreset.permissions as AdminPermissions,
        }

        setPresets([...presets, preset])
        setShowCreateModal(false)
        setNewPreset({
            name: '',
            name_ar: '',
            permissions: {
                'tenants.view': false,
                'tenants.create': false,
                'tenants.edit': false,
                'tenants.delete': false,
                'tenants.manage_settings': false,
                'templates.view': false,
                'templates.create': false,
                'templates.edit': false,
                'templates.delete': false,
                'templates.set_default': false,
                'system_admins.view': false,
                'system_admins.create': false,
                'system_admins.edit': false,
                'system_admins.delete': false,
                'system_admins.manage_permissions': false,
                'system_admins.manage_security': false,
                'system_admins.bulk_actions': false,
                'system_admins.manage_tenant_assignments': false,
                'users.view': false,
                'users.create': false,
                'users.edit': false,
                'users.delete': false,
                'teams.view': false,
                'teams.create': false,
                'teams.edit': false,
                'teams.delete': false,
                'tickets.view': false,
                'tickets.manage': false,
                'tickets.assign': false,
                'tickets.delete': false,
                'analytics.view': false,
                'analytics.export': false,
                'dashboard.view': false,
                'billing.view': false,
                'billing.manage': false,
                'settings.view': false,
                'settings.edit': false,
                'activity_logs.view': false,
                'activity_logs.export': false,
                'tenant_settings.users': false,
                'tenant_settings.users_delete': false,
                'tenant_settings.teams': false,
                'tenant_settings.teams_delete': false,
                'tenant_settings.tickets': false,
                'tenant_settings.knowledge_base': false,
                'tenant_settings.knowledge_base_delete': false,
                'tenant_settings.integrations': false,
                'tenant_settings.notifications': false,
                'tenant_settings.landing_pages': false,
                'tenant_settings.landing_pages_publish': false,
                'tenant_settings.products': false,
                'tenant_settings.products_delete': false,
                'tenant_settings.categories': false,
                'tenant_settings.categories_delete': false,
                'tenant_settings.districts': false,
                'tenant_settings.districts_delete': false,
                'tenant_settings.priorities': false,
                'tenant_settings.priorities_delete': false,
                'tenant_settings.business_settings': false,
                'tenant_settings.media': false,
                'tenant_settings.media_delete': false,
                'tenant_settings.escalations': false,
                'tenant_settings.ai_limits': false,
                'tenant_settings.ai_limits_edit': false,
                'tenant_settings.ai_channels': false,
                'tenant_settings.ai_channels_edit': false,
                'tenant_settings.ai_credentials': false,
                'tenant_settings.ai_credentials_edit': false,
                'ai_settings.view': false,
                'ai_settings.edit_tiers': false,
                'ai_settings.edit_channels': false,
                'ai_settings.edit_providers': false,
                'global_users.view': false,
                'global_users.manage': false,
            }
        })

        toast({
            title: "تم بنجاح",
            description: "تم إنشاء قالب الصلاحيات بنجاح",
        })
    }

    const handleUpdatePreset = () => {
        if (!editingPreset) return

        setPresets(presets.map(p => 
            p.id === editingPreset.id ? editingPreset : p
        ))
        setEditingPreset(null)

        toast({
            title: "تم بنجاح",
            description: "تم تحديث قالب الصلاحيات بنجاح",
        })
    }

    const handleDeletePreset = (presetId: string) => {
        // Don't allow deleting system presets
        if (['full_access', 'standard', 'limited'].includes(presetId)) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "لا يمكن حذف القوالب الافتراضية",
            })
            return
        }

        setPresets(presets.filter(p => p.id !== presetId))
        toast({
            title: "تم بنجاح",
            description: "تم حذف قالب الصلاحيات",
        })
    }

    const countPermissions = (permissions: AdminPermissions) => {
        return PERMISSION_KEYS.filter(key => permissions[key]).length
    }

    return (
        <Card>
            <CardHeader>
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Shield className="h-5 w-5 text-primary" />
                        <CardTitle className="text-lg">قوالب الصلاحيات</CardTitle>
                    </div>
                    <Button size="sm" onClick={() => setShowCreateModal(true)}>
                        <Plus className="ms-2 h-4 w-4" />
                        قالب جديد
                    </Button>
                </div>
                <CardDescription>
                    إدارة قوالب الصلاحيات المحددة مسبقاً لتسهيل التعيين
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
                {presets.map((preset) => (
                    <div
                        key={preset.id}
                        className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                    >
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-md bg-primary/10">
                                <Shield className="h-4 w-4 text-primary" />
                            </div>
                            <div>
                                <p className="font-medium">{preset.name_ar}</p>
                                <p className="text-xs text-muted-foreground">
                                    {preset.name} • {countPermissions(preset.permissions)} صلاحيات
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            {onApplyPreset && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => onApplyPreset(preset.permissions)}
                                >
                                    تطبيق
                                </Button>
                            )}
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setEditingPreset(preset)}
                            >
                                <Pencil className="h-4 w-4" />
                            </Button>
                            {!['full_access', 'standard', 'limited'].includes(preset.id) && (
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleDeletePreset(preset.id)}
                                    className="text-destructive hover:text-destructive"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            )}
                        </div>
                    </div>
                ))}
            </CardContent>

            {/* Create Preset Modal */}
            <Modal open={showCreateModal} onOpenChange={setShowCreateModal}>
                <ModalContent className="sm:max-w-lg">
                    <ModalHeader>
                        <ModalTitle>إنشاء قالب صلاحيات جديد</ModalTitle>
                        <ModalDescription>
                            حدد اسم القالب والصلاحيات المضمنة
                        </ModalDescription>
                    </ModalHeader>
                    <div className="space-y-4 py-4">
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium">الاسم (إنجليزي)</label>
                                <Input
                                    placeholder="e.g., Read Only"
                                    value={newPreset.name || ''}
                                    onChange={(e) => setNewPreset({ ...newPreset, name: e.target.value })}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium">الاسم (عربي)</label>
                                <Input
                                    placeholder="مثال: قراءة فقط"
                                    value={newPreset.name_ar || ''}
                                    onChange={(e) => setNewPreset({ ...newPreset, name_ar: e.target.value })}
                                />
                            </div>
                        </div>
                        <div className="border rounded-lg divide-y">
                            {PERMISSION_KEYS.map((key) => {
                                const label = PERMISSION_LABELS[key]
                                return (
                                    <div
                                        key={key}
                                        className="flex items-center justify-between p-3"
                                    >
                                        <span className="text-sm">{label?.ar || key}</span>
                                        <Switch
                                            checked={newPreset.permissions?.[key] || false}
                                            onCheckedChange={(checked) => setNewPreset({
                                                ...newPreset,
                                                permissions: {
                                                    ...newPreset.permissions as AdminPermissions,
                                                    [key]: checked
                                                }
                                            })}
                                        />
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                    <ModalFooter>
                        <Button variant="outline" onClick={() => setShowCreateModal(false)}>
                            إلغاء
                        </Button>
                        <Button onClick={handleCreatePreset}>
                            إنشاء القالب
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>

            {/* Edit Preset Modal */}
            <Modal open={!!editingPreset} onOpenChange={(open) => !open && setEditingPreset(null)}>
                <ModalContent className="sm:max-w-lg">
                    <ModalHeader>
                        <ModalTitle>تعديل قالب الصلاحيات</ModalTitle>
                        <ModalDescription>
                            تعديل {editingPreset?.name_ar}
                        </ModalDescription>
                    </ModalHeader>
                    {editingPreset && (
                        <div className="space-y-4 py-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">الاسم (إنجليزي)</label>
                                    <Input
                                        value={editingPreset.name}
                                        onChange={(e) => setEditingPreset({
                                            ...editingPreset,
                                            name: e.target.value
                                        })}
                                        disabled={['full_access', 'standard', 'limited'].includes(editingPreset.id)}
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-sm font-medium">الاسم (عربي)</label>
                                    <Input
                                        value={editingPreset.name_ar}
                                        onChange={(e) => setEditingPreset({
                                            ...editingPreset,
                                            name_ar: e.target.value
                                        })}
                                        disabled={['full_access', 'standard', 'limited'].includes(editingPreset.id)}
                                    />
                                </div>
                            </div>
                            <div className="border rounded-lg divide-y">
                                {PERMISSION_KEYS.map((key) => {
                                    const label = PERMISSION_LABELS[key]
                                    return (
                                        <div
                                            key={key}
                                            className="flex items-center justify-between p-3"
                                        >
                                            <span className="text-sm">{label?.ar || key}</span>
                                            <Switch
                                                checked={editingPreset.permissions[key] || false}
                                                onCheckedChange={(checked) => setEditingPreset({
                                                    ...editingPreset,
                                                    permissions: {
                                                        ...editingPreset.permissions,
                                                        [key]: checked
                                                    }
                                                })}
                                            />
                                        </div>
                                    )
                                })}
                            </div>
                        </div>
                    )}
                    <ModalFooter>
                        <Button variant="outline" onClick={() => setEditingPreset(null)}>
                            إلغاء
                        </Button>
                        <Button onClick={handleUpdatePreset}>
                            حفظ التغييرات
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </Card>
    )
}
