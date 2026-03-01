"use client"

import { Switch } from "@/components/ui/switch"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@/components/ui/accordion"
import {
    AdminPermissions,
    AdminLevel,
    PERMISSION_PRESETS,
    PERMISSION_LABELS,
    PERMISSION_CATEGORIES,
} from "@/lib/types/system-admin"
import { Shield, Building2, Users, CreditCard, Settings, FileText, BarChart3, LayoutDashboard, Activity, Globe, Ticket, UsersRound, Brain } from "lucide-react"

interface AdminPermissionsEditorProps {
    permissions: AdminPermissions
    onChange: (permissions: AdminPermissions) => void
    adminLevel?: AdminLevel
    disabled?: boolean
}

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
    tenants: <Building2 className="h-4 w-4" />,
    templates: <FileText className="h-4 w-4" />,
    system_admins: <Shield className="h-4 w-4" />,
    users: <Users className="h-4 w-4" />,
    teams: <UsersRound className="h-4 w-4" />,
    tickets: <Ticket className="h-4 w-4" />,
    analytics: <BarChart3 className="h-4 w-4" />,
    dashboard: <LayoutDashboard className="h-4 w-4" />,
    billing: <CreditCard className="h-4 w-4" />,
    settings: <Settings className="h-4 w-4" />,
    ai_settings: <Brain className="h-4 w-4" />,
    activity_logs: <Activity className="h-4 w-4" />,
    tenant_settings: <Building2 className="h-4 w-4" />,
    global_users: <Globe className="h-4 w-4" />,
}

// Group permissions by category
const PERMISSIONS_BY_CATEGORY: Record<string, (keyof AdminPermissions)[]> = {
    tenants: ['tenants.view', 'tenants.create', 'tenants.edit', 'tenants.delete', 'tenants.manage_settings'],
    templates: ['templates.view', 'templates.create', 'templates.edit', 'templates.delete', 'templates.set_default'],
    system_admins: ['system_admins.view', 'system_admins.create', 'system_admins.edit', 'system_admins.delete', 'system_admins.manage_permissions', 'system_admins.manage_security', 'system_admins.bulk_actions'],
    users: ['users.view', 'users.create', 'users.edit', 'users.delete'],
    teams: ['teams.view', 'teams.create', 'teams.edit', 'teams.delete'],
    tickets: ['tickets.view', 'tickets.manage', 'tickets.assign', 'tickets.delete'],
    analytics: ['analytics.view', 'analytics.export'],
    dashboard: ['dashboard.view'],
    billing: ['billing.view', 'billing.manage'],
    settings: ['settings.view', 'settings.edit'],
    ai_settings: ['ai_settings.view', 'ai_settings.edit_tiers', 'ai_settings.edit_channels', 'ai_settings.edit_providers'],
    activity_logs: ['activity_logs.view', 'activity_logs.export'],
    tenant_settings: [
        'tenant_settings.users', 'tenant_settings.users_delete',
        'tenant_settings.teams', 'tenant_settings.teams_delete',
        'tenant_settings.tickets',
        'tenant_settings.knowledge_base', 'tenant_settings.knowledge_base_delete',
        'tenant_settings.integrations',
        'tenant_settings.notifications',
        'tenant_settings.landing_pages', 'tenant_settings.landing_pages_publish',
        'tenant_settings.products', 'tenant_settings.products_delete',
        'tenant_settings.categories', 'tenant_settings.categories_delete',
        'tenant_settings.districts', 'tenant_settings.districts_delete',
        'tenant_settings.priorities', 'tenant_settings.priorities_delete',
        'tenant_settings.business_settings',
        'tenant_settings.escalations',
        'tenant_settings.ai_limits', 'tenant_settings.ai_limits_edit',
        'tenant_settings.ai_channels', 'tenant_settings.ai_channels_edit',
        'tenant_settings.ai_credentials', 'tenant_settings.ai_credentials_edit',
    ],
    global_users: ['global_users.view', 'global_users.manage'],
}

export function AdminPermissionsEditor({
    permissions,
    onChange,
    adminLevel,
    disabled = false
}: AdminPermissionsEditorProps) {

    const handleToggle = (key: keyof AdminPermissions) => {
        onChange({
            ...permissions,
            [key]: !permissions[key]
        })
    }

    const handlePresetChange = (presetId: string) => {
        const preset = PERMISSION_PRESETS.find(p => p.id === presetId)
        if (preset) {
            onChange(preset.permissions)
        }
    }

    const handleToggleCategory = (category: string, enabled: boolean) => {
        const categoryPermissions = PERMISSIONS_BY_CATEGORY[category]
        if (!categoryPermissions) return
        
        const updates: Partial<AdminPermissions> = {}
        categoryPermissions.forEach(key => {
            updates[key] = enabled
        })
        onChange({ ...permissions, ...updates })
    }

    const getCategoryEnabledCount = (category: string): number => {
        const categoryPermissions = PERMISSIONS_BY_CATEGORY[category]
        if (!categoryPermissions) return 0
        return categoryPermissions.filter(key => permissions[key]).length
    }

    return (
        <Card>
            <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Shield className="h-5 w-5 text-primary" />
                        <CardTitle className="text-lg">الصلاحيات</CardTitle>
                    </div>
                    {adminLevel && (
                        <Badge variant="outline" className="capitalize">
                            {adminLevel.replace('_', ' ')}
                        </Badge>
                    )}
                </div>
                <CardDescription>
                    تحديد صلاحيات المسؤول للوصول والتحكم في النظام
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="space-y-2">
                    <label className="text-sm font-medium">قالب الصلاحيات</label>
                    <Select
                        value={undefined}
                        onValueChange={handlePresetChange}
                        disabled={disabled}
                    >
                        <SelectTrigger>
                            <SelectValue placeholder="اختر قالب صلاحيات" />
                        </SelectTrigger>
                        <SelectContent>
                            {PERMISSION_PRESETS.map((preset) => (
                                <SelectItem key={preset.id} value={preset.id}>
                                    {preset.name_ar}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <p className="text-xs text-muted-foreground">
                        أو قم بتخصيص الصلاحيات يدوياً أدناه
                    </p>
                </div>

                <Accordion type="multiple" className="w-full">
                    {Object.entries(PERMISSIONS_BY_CATEGORY).map(([category, categoryPermissions]) => {
                        const categoryLabel = PERMISSION_CATEGORIES[category]
                        const enabledCount = getCategoryEnabledCount(category)
                        const totalCount = categoryPermissions.length
                        
                        return (
                            <AccordionItem key={category} value={category}>
                                <AccordionTrigger className="hover:no-underline">
                                    <div className="flex items-center justify-between w-full pr-4">
                                        <div className="flex items-center gap-3">
                                            <div className="p-2 rounded-md bg-muted">
                                                {CATEGORY_ICONS[category] || <Shield className="h-4 w-4" />}
                                            </div>
                                            <span className="font-medium">
                                                {categoryLabel?.ar || category}
                                            </span>
                                        </div>
                                        <Badge variant={enabledCount === totalCount ? "default" : enabledCount > 0 ? "secondary" : "outline"}>
                                            {enabledCount}/{totalCount}
                                        </Badge>
                                    </div>
                                </AccordionTrigger>
                                <AccordionContent>
                                    <div className="space-y-2 pt-2">
                                        <div className="flex items-center justify-between px-4 py-2 bg-muted/50 rounded-md">
                                            <span className="text-sm text-muted-foreground">تفعيل/تعطيل الكل</span>
                                            <Switch
                                                checked={enabledCount === totalCount}
                                                onCheckedChange={(checked) => handleToggleCategory(category, checked)}
                                                disabled={disabled}
                                            />
                                        </div>
                                        <div className="border rounded-lg divide-y">
                                            {categoryPermissions.map((key) => {
                                                const label = PERMISSION_LABELS[key]
                                                return (
                                                    <div
                                                        key={key}
                                                        className="flex items-center justify-between p-3 hover:bg-muted/50 transition-colors"
                                                    >
                                                        <div>
                                                            <p className="text-sm font-medium">{label?.ar || key}</p>
                                                            <p className="text-xs text-muted-foreground">
                                                                {label?.description || ''}
                                                            </p>
                                                        </div>
                                                        <Switch
                                                            checked={permissions[key] || false}
                                                            onCheckedChange={() => handleToggle(key)}
                                                            disabled={disabled}
                                                        />
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    </div>
                                </AccordionContent>
                            </AccordionItem>
                        )
                    })}
                </Accordion>

                <div className="flex items-center gap-2 p-3 bg-amber-50 dark:bg-amber-950/20 rounded-lg border border-amber-200 dark:border-amber-800">
                    <Shield className="h-4 w-4 text-amber-600" />
                    <p className="text-xs text-amber-700 dark:text-amber-400">
                        الصلاحيات المحددة تنطبق فقط على هذا المسؤول وقد تكون مقيدة بناءً على مستوى الدور.
                    </p>
                </div>
            </CardContent>
        </Card>
    )
}
