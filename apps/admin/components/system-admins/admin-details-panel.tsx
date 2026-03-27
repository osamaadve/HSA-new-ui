"use client"

import { useState, useEffect } from "react"
import Image from "next/image"
import { format } from "date-fns"
import { ar } from "date-fns/locale"
import {
    Loader2,
    User,
    Shield,
    Key,
    History,
    Mail,
    Phone,
    Clock,
    Calendar,
    Globe,
    CheckCircle,
    XCircle,
    AlertTriangle,
    Lock,
    Save,
    Building2,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { useToast } from "@/components/ui/use-toast"
import {
    Modal,
    ModalContent,
    ModalDescription,
    ModalFooter,
    ModalHeader,
    ModalTitle,
} from "@/components/ui/modal"
import { SystemAdmin } from "@/lib/types/system-admin"
import { AdminPermissionsEditor } from "./admin-permissions-editor"
import { AdminActivityLog } from "./admin-activity-log"
import { AdminTenantAssignments } from "./admin-tenant-assignments"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"

interface AdminDetailsPanelProps {
    admin: SystemAdmin
    onRefresh: () => void
}

export function AdminDetailsPanel({ admin, onRefresh }: AdminDetailsPanelProps) {
    const { toast } = useToast()
    const { currentAdmin, hasPermission, isLoading: permissionsLoading } = useAdminPermissions()
    const [loading, setLoading] = useState(false)
    const [activeTab, setActiveTab] = useState("overview")
    
    // Password reset state
    const [showPasswordModal, setShowPasswordModal] = useState(false)
    const [newPassword, setNewPassword] = useState("")
    const [passwordLoading, setPasswordLoading] = useState(false)
    
    // MFA state
    const [mfaLoading, setMfaLoading] = useState(false)
    
    // Local permissions state (for editing without immediate save)
    const [localPermissions, setLocalPermissions] = useState(admin.permissions)
    const [permissionsModified, setPermissionsModified] = useState(false)
    
    // Reset local permissions when admin changes
    useEffect(() => {
        setLocalPermissions(admin.permissions)
        setPermissionsModified(false)
    }, [admin.permissions])
    
    // Handle local permission changes
    const handleLocalPermissionChange = (newPermissions: typeof admin.permissions) => {
        setLocalPermissions(newPermissions)
        setPermissionsModified(true)
    }

    // Check if current admin is editing their own permissions
    const isSelfEdit = currentAdmin?.id === admin.id
    const canManagePermissions = hasPermission('system_admins.manage_permissions')
    const canManageSecurity = hasPermission('system_admins.manage_security')

    const handleSendResetEmail = async () => {
        try {
            setPasswordLoading(true)
            const response = await fetch(`/api/admin/system-admins/${admin.id}/reset-password`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ send_reset_email: true }),
            })

            const data = await response.json()
            if (!response.ok) throw new Error(data.error)

            toast({
                title: "تم بنجاح",
                description: "تم إرسال رابط إعادة تعيين كلمة المرور",
            })
        } catch (error) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: error instanceof Error ? error.message : "حدث خطأ ما",
            })
        } finally {
            setPasswordLoading(false)
        }
    }

    const handleResetPassword = async () => {
        if (!newPassword || newPassword.length < 8) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: "يجب أن تكون كلمة المرور 8 أحرف على الأقل",
            })
            return
        }

        try {
            setPasswordLoading(true)
            const response = await fetch(`/api/admin/system-admins/${admin.id}/reset-password`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ new_password: newPassword }),
            })

            const data = await response.json()
            if (!response.ok) throw new Error(data.error)

            toast({
                title: "تم بنجاح",
                description: "تم تحديث كلمة المرور بنجاح",
            })
            setShowPasswordModal(false)
            setNewPassword("")
        } catch (error) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: error instanceof Error ? error.message : "حدث خطأ ما",
            })
        } finally {
            setPasswordLoading(false)
        }
    }

    const handleMfaAction = async (action: 'enable' | 'disable' | 'reset') => {
        try {
            setMfaLoading(true)
            const response = await fetch(`/api/admin/system-admins/${admin.id}/mfa`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action }),
            })

            const data = await response.json()
            if (!response.ok) throw new Error(data.error)

            toast({
                title: "تم بنجاح",
                description: data.message,
            })
            onRefresh()
        } catch (error) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: error instanceof Error ? error.message : "حدث خطأ ما",
            })
        } finally {
            setMfaLoading(false)
        }
    }

    const handlePermissionsUpdate = async (permissions: typeof admin.permissions) => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/system-admins/${admin.id}/permissions`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ permissions }),
            })

            const data = await response.json()
            if (!response.ok) throw new Error(data.error)

            toast({
                title: "تم بنجاح",
                description: "تم تحديث الصلاحيات بنجاح",
            })
            onRefresh()
        } catch (error) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: error instanceof Error ? error.message : "حدث خطأ ما",
            })
        } finally {
            setLoading(false)
        }
    }

    const getStatusBadge = () => {
        const statusConfig = {
            active: { variant: "default" as const, label: "نشط", icon: CheckCircle },
            suspended: { variant: "destructive" as const, label: "معلق", icon: XCircle },
            inactive: { variant: "secondary" as const, label: "غير نشط", icon: XCircle },
            pending: { variant: "outline" as const, label: "قيد الانتظار", icon: AlertTriangle },
        }
        const config = statusConfig[admin.status] || statusConfig.pending
        const Icon = config.icon
        return (
            <Badge variant={config.variant} className="gap-1">
                <Icon className="h-3 w-3" />
                {config.label}
            </Badge>
        )
    }

    const getRoleBadge = () => {
        const roleLabels = {
            super_admin: "مسؤول أعلى",
            admin: "مسؤول",
            support: "دعم",
        }
        return (
            <Badge variant="outline" className="capitalize">
                {roleLabels[admin.admin_level] || admin.admin_level}
            </Badge>
        )
    }

    return (
        <div className="space-y-6">
            {/* Header Card */}
            <Card>
                <CardContent className="pt-6">
                    <div className="flex items-start gap-4">
                        <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
                            {admin.avatar_url ? (
                                <Image
                                    src={admin.avatar_url}
                                    alt={admin.full_name}
                                    width={64}
                                    height={64}
                                    className="h-16 w-16 rounded-full object-cover"
                                />
                            ) : (
                                <User className="h-8 w-8 text-primary" />
                            )}
                        </div>
                        <div className="flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h2 className="text-xl font-semibold">{admin.full_name}</h2>
                                {getStatusBadge()}
                                {getRoleBadge()}
                            </div>
                            <div className="flex items-center gap-4 mt-2 text-sm text-muted-foreground">
                                <span className="flex items-center gap-1">
                                    <Mail className="h-4 w-4" />
                                    {admin.email}
                                </span>
                                {admin.phone && (
                                    <span className="flex items-center gap-1">
                                        <Phone className="h-4 w-4" />
                                        {admin.phone}
                                    </span>
                                )}
                            </div>
                            <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                                <span className="flex items-center gap-1">
                                    <Clock className="h-3 w-3" />
                                    آخر دخول: {admin.last_login 
                                        ? format(new Date(admin.last_login), "PP p", { locale: ar })
                                        : "لم يسجل دخول"}
                                </span>
                                <span className="flex items-center gap-1">
                                    <Calendar className="h-3 w-3" />
                                    تاريخ الإنشاء: {format(new Date(admin.created_at), "PP", { locale: ar })}
                                </span>
                                <span className="flex items-center gap-1">
                                    <Globe className="h-3 w-3" />
                                    {admin.timezone}
                                </span>
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="grid w-full grid-cols-5">
                    <TabsTrigger value="overview" className="gap-2">
                        <User className="h-4 w-4" />
                        نظرة عامة
                    </TabsTrigger>
                    <TabsTrigger value="permissions" className="gap-2">
                        <Shield className="h-4 w-4" />
                        الصلاحيات
                    </TabsTrigger>
                    <TabsTrigger value="security" className="gap-2">
                        <Key className="h-4 w-4" />
                        الأمان
                    </TabsTrigger>
                    <TabsTrigger value="tenants" className="gap-2">
                        <Building2 className="h-4 w-4" />
                        المستأجرين
                    </TabsTrigger>
                    <TabsTrigger value="activity" className="gap-2">
                        <History className="h-4 w-4" />
                        النشاط
                    </TabsTrigger>
                </TabsList>

                {/* Overview Tab */}
                <TabsContent value="overview" className="mt-4 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm font-medium">معلومات الحساب</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">عدد مرات الدخول</span>
                                    <span className="font-medium">{admin.login_count}</span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">آخر نشاط</span>
                                    <span className="font-medium">
                                        {admin.last_active 
                                            ? format(new Date(admin.last_active), "PP p", { locale: ar })
                                            : "-"}
                                    </span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">المنطقة الزمنية</span>
                                    <span className="font-medium">{admin.timezone}</span>
                                </div>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm font-medium">التفضيلات</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">السمة</span>
                                    <Badge variant="outline">{admin.preferences?.theme || 'system'}</Badge>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">اللغة</span>
                                    <span className="font-medium">{admin.preferences?.language || 'ar'}</span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">تخطيط لوحة التحكم</span>
                                    <span className="font-medium">{admin.preferences?.dashboard_layout || 'default'}</span>
                                </div>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm font-medium">الإشعارات</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">البريد الإلكتروني</span>
                                    <Badge variant={admin.notification_settings?.email_notifications ? "default" : "secondary"}>
                                        {admin.notification_settings?.email_notifications ? "مفعل" : "معطل"}
                                    </Badge>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">تنبيهات النظام</span>
                                    <Badge variant={admin.notification_settings?.system_alerts ? "default" : "secondary"}>
                                        {admin.notification_settings?.system_alerts ? "مفعل" : "معطل"}
                                    </Badge>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">نشاط المستأجرين</span>
                                    <Badge variant={admin.notification_settings?.tenant_activity ? "default" : "secondary"}>
                                        {admin.notification_settings?.tenant_activity ? "مفعل" : "معطل"}
                                    </Badge>
                                </div>
                            </CardContent>
                        </Card>

                        {admin.notes && (
                            <Card>
                                <CardHeader className="pb-2">
                                    <CardTitle className="text-sm font-medium">ملاحظات</CardTitle>
                                </CardHeader>
                                <CardContent>
                                    <p className="text-sm text-muted-foreground">{admin.notes}</p>
                                </CardContent>
                            </Card>
                        )}
                    </div>
                </TabsContent>

                {/* Permissions Tab */}
                <TabsContent value="permissions" className="mt-4">
                    {permissionsLoading ? (
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-lg flex items-center gap-2">
                                    <Loader2 className="h-5 w-5 animate-spin" />
                                    الصلاحيات
                                </CardTitle>
                                <CardDescription>
                                    جاري التحقق من الصلاحيات...
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="animate-pulse space-y-4">
                                    <div className="h-8 bg-muted rounded" />
                                    <div className="h-8 bg-muted rounded" />
                                    <div className="h-8 bg-muted rounded" />
                                </div>
                            </CardContent>
                        </Card>
                    ) : isSelfEdit ? (
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-lg flex items-center gap-2">
                                    <Shield className="h-5 w-5 text-amber-600" />
                                    الصلاحيات
                                </CardTitle>
                                <CardDescription>
                                    لا يمكنك تعديل صلاحياتك الخاصة
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center gap-3 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                                    <Lock className="h-5 w-5 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                                    <div>
                                        <p className="text-sm font-medium text-amber-900 dark:text-amber-100">
                                            تعديل الصلاحيات الخاصة غير مسموح
                                        </p>
                                        <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                                            لأسباب أمنية، لا يمكنك تعديل صلاحياتك الخاصة. يرجى التواصل مع مسؤول نظام آخر لتعديل صلاحياتك.
                                        </p>
                                    </div>
                                </div>
                                <div className="mt-4 opacity-50 pointer-events-none">
                                    <AdminPermissionsEditor
                                        permissions={admin.permissions}
                                        onChange={() => {}}
                                        adminLevel={admin.admin_level}
                                        disabled={true}
                                    />
                                </div>
                            </CardContent>
                        </Card>
                    ) : !canManagePermissions ? (
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-lg flex items-center gap-2">
                                    <Shield className="h-5 w-5 text-muted-foreground" />
                                    الصلاحيات
                                </CardTitle>
                                <CardDescription>
                                    لا تملك صلاحية إدارة الصلاحيات
                                </CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center gap-3 p-4 bg-muted/50 border rounded-lg">
                                    <Lock className="h-5 w-5 text-muted-foreground flex-shrink-0" />
                                    <p className="text-sm text-muted-foreground">
                                        لا تملك صلاحية إدارة صلاحيات المسؤولين. يرجى التواصل مع مسؤول النظام.
                                    </p>
                                </div>
                                <div className="mt-4 opacity-50 pointer-events-none">
                                    <AdminPermissionsEditor
                                        permissions={admin.permissions}
                                        onChange={() => {}}
                                        adminLevel={admin.admin_level}
                                        disabled={true}
                                    />
                                </div>
                            </CardContent>
                        </Card>
                    ) : (
                        <div className="space-y-4">
                            <AdminPermissionsEditor
                                permissions={localPermissions}
                                onChange={handleLocalPermissionChange}
                                adminLevel={admin.admin_level}
                                disabled={loading}
                            />
                            <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg border">
                                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                    {permissionsModified ? (
                                        <>
                                            <AlertTriangle className="h-4 w-4 text-amber-500" />
                                            <span>لديك تغييرات غير محفوظة</span>
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle className="h-4 w-4 text-green-500" />
                                            <span>جميع التغييرات محفوظة</span>
                                        </>
                                    )}
                                </div>
                                <Button
                                    onClick={() => handlePermissionsUpdate(localPermissions)}
                                    disabled={loading || !permissionsModified}
                                >
                                    {loading ? (
                                        <Loader2 className="ml-2 h-4 w-4 animate-spin" />
                                    ) : (
                                        <Save className="ml-2 h-4 w-4" />
                                    )}
                                    حفظ الصلاحيات
                                </Button>
                            </div>
                        </div>
                    )}
                </TabsContent>

                {/* Security Tab */}
                <TabsContent value="security" className="mt-4 space-y-4">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg">كلمة المرور</CardTitle>
                            <CardDescription>إدارة كلمة مرور المسؤول</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex items-center justify-between p-4 border rounded-lg">
                                <div>
                                    <p className="font-medium">إعادة تعيين كلمة المرور</p>
                                    <p className="text-sm text-muted-foreground">
                                        إرسال رابط إعادة تعيين كلمة المرور عبر البريد الإلكتروني
                                    </p>
                                </div>
                                <Button
                                    variant="outline"
                                    onClick={handleSendResetEmail}
                                    disabled={passwordLoading || !canManageSecurity}
                                >
                                    {passwordLoading && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                                    إرسال رابط
                                </Button>
                            </div>
                            <div className="flex items-center justify-between p-4 border rounded-lg">
                                <div>
                                    <p className="font-medium">تعيين كلمة مرور جديدة</p>
                                    <p className="text-sm text-muted-foreground">
                                        تعيين كلمة مرور جديدة مباشرة للمسؤول
                                    </p>
                                </div>
                                <Button onClick={() => setShowPasswordModal(true)} disabled={!canManageSecurity}>
                                    تعيين كلمة المرور
                                </Button>
                            </div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg">المصادقة الثنائية (MFA)</CardTitle>
                            <CardDescription>إدارة إعدادات المصادقة الثنائية</CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex items-center justify-between p-4 border rounded-lg">
                                <div className="flex items-center gap-3">
                                    <div className={`p-2 rounded-full ${admin.mfa_enabled ? 'bg-green-100 dark:bg-green-900' : 'bg-gray-100 dark:bg-gray-800'}`}>
                                        <Shield className={`h-5 w-5 ${admin.mfa_enabled ? 'text-green-600' : 'text-gray-500'}`} />
                                    </div>
                                    <div>
                                        <p className="font-medium">حالة المصادقة الثنائية</p>
                                        <p className="text-sm text-muted-foreground">
                                            {admin.mfa_enabled ? `مفعلة (${admin.mfa_method || 'TOTP'})` : 'غير مفعلة'}
                                        </p>
                                    </div>
                                </div>
                                <Switch
                                    checked={admin.mfa_enabled}
                                    onCheckedChange={(checked) => handleMfaAction(checked ? 'enable' : 'disable')}
                                    disabled={mfaLoading || !canManageSecurity}
                                />
                            </div>
                            {admin.mfa_enabled && (
                                <div className="flex items-center justify-between p-4 border rounded-lg border-amber-200 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-800">
                                    <div>
                                        <p className="font-medium text-amber-800 dark:text-amber-200">إعادة تعيين MFA</p>
                                        <p className="text-sm text-amber-700 dark:text-amber-300">
                                            سيحتاج المستخدم لإعداد MFA مرة أخرى
                                        </p>
                                    </div>
                                    <Button
                                        variant="outline"
                                        onClick={() => handleMfaAction('reset')}
                                        disabled={mfaLoading || !canManageSecurity}
                                    >
                                        {mfaLoading && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                                        إعادة تعيين
                                    </Button>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="text-lg">سجل الأمان</CardTitle>
                            <CardDescription>معلومات أمان الحساب</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-3">
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">آخر تسجيل دخول</span>
                                    <span className="font-medium">
                                        {admin.last_login 
                                            ? format(new Date(admin.last_login), "PP p", { locale: ar })
                                            : "لم يسجل دخول بعد"}
                                    </span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">آخر نشاط</span>
                                    <span className="font-medium">
                                        {admin.last_active 
                                            ? format(new Date(admin.last_active), "PP p", { locale: ar })
                                            : "لا يوجد"}
                                    </span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-muted-foreground">عدد مرات تسجيل الدخول</span>
                                    <span className="font-medium">{admin.login_count || 0}</span>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Tenant Assignments Tab */}
                <TabsContent value="tenants" className="mt-4">
                    <AdminTenantAssignments
                        adminId={admin.id}
                        adminLevel={admin.admin_level}
                        onRefresh={onRefresh}
                    />
                </TabsContent>

                {/* Activity Tab */}
                <TabsContent value="activity" className="mt-4">
                    <AdminActivityLog
                        adminId={admin.id}
                        showFilters={true}
                        limit={15}
                        title="سجل نشاط المسؤول"
                        description="عرض جميع الأنشطة والإجراءات"
                    />
                </TabsContent>
            </Tabs>

            {/* Password Reset Modal */}
            <Modal open={showPasswordModal} onOpenChange={setShowPasswordModal}>
                <ModalContent>
                    <ModalHeader>
                        <ModalTitle>تعيين كلمة مرور جديدة</ModalTitle>
                        <ModalDescription>
                            أدخل كلمة مرور جديدة للمسؤول {admin.full_name}
                        </ModalDescription>
                    </ModalHeader>
                    <div className="py-4">
                        <Input
                            type="password"
                            placeholder="كلمة المرور الجديدة (8 أحرف على الأقل)"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                        />
                    </div>
                    <ModalFooter>
                        <Button variant="outline" onClick={() => setShowPasswordModal(false)}>
                            إلغاء
                        </Button>
                        <Button onClick={handleResetPassword} disabled={passwordLoading}>
                            {passwordLoading && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                            حفظ
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </div>
    )
}
