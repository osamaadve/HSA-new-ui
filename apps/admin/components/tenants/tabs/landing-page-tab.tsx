'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { landingPageConfigSchema } from '@/lib/validations/landing-page'
import type { LandingPageData, LandingPageConfig } from '@/lib/types/landing-page'
import { useAdminPermissions } from '@/lib/hooks/use-admin-permissions'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/use-toast'
import { Loader2, Save, Eye, EyeOff, RotateCcw, Rocket, PanelRightClose, PanelRight } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Form } from '@/components/ui/form'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { BrandingSection } from './landing-page/branding-section'
import { SectionBuilder } from './landing-page/section-builder'
import { CtaConfiguration } from './landing-page/cta-configuration'
import { SeoSettings } from './landing-page/seo-settings'
import { PreviewPanel, type PreviewPanelHandle } from './landing-page/preview-panel'
import { ThemeSettingsSection } from './landing-page/theme-settings'
import { HeaderSettingsSection } from './landing-page/header-settings'
import { FooterSettingsSection } from './landing-page/footer-settings'
import { BannerSettingsEditor } from './landing-page/banner-settings'
import { AuthSettingsEditor } from './landing-page/auth-settings'
import { WebChatSettingsEditor } from './landing-page/web-chat-settings'
import { VersionHistory } from './landing-page/version-history'
import { ExportImport } from './landing-page/export-import'
import { CustomDomainSettings } from './landing-page/custom-domain-settings'
import type { BannerSettings, AuthSettings, WebChatSettings } from '@/lib/types/landing-page'

interface Props {
    tenant: {
        id: string
        name: string
        subdomain?: string
    }
}

export function LandingPageTab({ tenant }: Props) {
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const canEdit = hasPermission('tenant_settings.landing_pages')
    const canPublish = hasPermission('tenant_settings.landing_pages_publish')
    const [isLoading, setIsLoading] = useState(false)
    const [isSaving, setIsSaving] = useState(false)
    const [data, setData] = useState<LandingPageData | null>(null)
    const [hasChanges, setHasChanges] = useState(false)
    const [showPreview, setShowPreview] = useState(true)
    const [previewKey, setPreviewKey] = useState(0)
    const [livePreviewVersion, setLivePreviewVersion] = useState(0)
    const previewRef = useRef<PreviewPanelHandle>(null)
    const [activeTab, setActiveTab] = useState('branding')
    const [sectionsDirty, setSectionsDirty] = useState(false)
    const [pendingTab, setPendingTab] = useState<string | null>(null)
    const [showRefreshDialog, setShowRefreshDialog] = useState(false)

    const handleTabChange = useCallback((newTab: string) => {
        if (activeTab === 'sections' && sectionsDirty) {
            setPendingTab(newTab)
            return
        }
        setActiveTab(newTab)
    }, [activeTab, sectionsDirty])

    const form = useForm<Partial<LandingPageConfig>>({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        resolver: zodResolver(landingPageConfigSchema) as any
    })

    // Warn before leaving with unsaved changes (§7.1)
    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (hasChanges || sectionsDirty) {
                e.preventDefault()
                e.returnValue = ''
            }
        }
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!(hasChanges || sectionsDirty)) return
            const isRefresh = e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key === 'r')
            if (isRefresh) {
                e.preventDefault()
                setShowRefreshDialog(true)
            }
        }
        window.addEventListener('beforeunload', handleBeforeUnload)
        window.addEventListener('keydown', handleKeyDown)
        return () => {
            window.removeEventListener('beforeunload', handleBeforeUnload)
            window.removeEventListener('keydown', handleKeyDown)
        }
    }, [hasChanges, sectionsDirty])

    // Fetch landing page config
    useEffect(() => {
        fetchLandingPage()
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tenant.id])

    // Refresh only sections data (preserves unsaved form config)
    const fetchSectionsOnly = async () => {
        try {
            const res = await fetch(`/api/admin/tenants/${tenant.id}/landing-page`)
            if (!res.ok) return
            const landingPageData = await res.json()
            if (landingPageData.config && landingPageData.sections) {
                setData(prev => prev ? { ...prev, sections: landingPageData.sections } : landingPageData)
            }
        } catch {
            // Silent fail — sections refresh is non-critical
        }
    }

    const fetchLandingPage = async () => {
        setIsLoading(true)
        try {
            const res = await fetch(`/api/admin/tenants/${tenant.id}/landing-page`)

            if (!res.ok) throw new Error('Failed to fetch')

            const landingPageData = await res.json()

            // Initialize if no config exists (RPC returns {config: null, sections: []})
            if (landingPageData.config === null) {
                await initializeLandingPage()
                return
            }

            setData(landingPageData)
            form.reset(landingPageData.config)
        } catch (error) {
            console.error('Error fetching landing page:', error)
            toast({
                title: "خطأ",
                description: "فشل في تحميل إعدادات الموقع الإلكتروني",
                variant: "destructive"
            })
        } finally {
            setIsLoading(false)
        }
    }

    const initializeLandingPage = async () => {
        try {
            const res = await fetch(`/api/admin/tenants/${tenant.id}/landing-page`, {
                method: 'POST'
            })

            if (!res.ok) throw new Error('Failed to initialize')

            toast({
                title: "نجاح",
                description: "تم إنشاء الموقع الإلكتروني بنجاح"
            })
            await fetchLandingPage()
        } catch (error) {
            console.error('Error initializing landing page:', error)
            toast({
                title: "خطأ",
                description: "فشل في إنشاء الموقع الإلكتروني",
                variant: "destructive"
            })
        }
    }

    const handleSave = async (values: Partial<LandingPageConfig>) => {
        setIsSaving(true)
        try {
            const res = await fetch(`/api/admin/tenants/${tenant.id}/landing-page`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(values)
            })

            if (!res.ok) throw new Error('Failed to save')

            toast({
                title: "نجاح",
                description: "تم حفظ التغييرات بنجاح"
            })
            setHasChanges(false)
            await fetchLandingPage()
        } catch (error) {
            console.error('Error saving:', error)
            toast({
                title: "خطأ",
                description: "فشل في حفظ التغييرات",
                variant: "destructive"
            })
        } finally {
            setIsSaving(false)
        }
    }

    const handlePublish = async () => {
        setIsLoading(true)
        try {
            const res = await fetch(`/api/admin/tenants/${tenant.id}/landing-page/publish`, {
                method: 'POST'
            })

            if (!res.ok) throw new Error('Failed to publish')

            toast({
                title: "نجاح",
                description: "تم نشر الصفحة بنجاح"
            })
            await fetchLandingPage()
        } catch (error) {
            console.error('Error publishing:', error)
            toast({
                title: "خطأ",
                description: "فشل في نشر الصفحة",
                variant: "destructive"
            })
        } finally {
            setIsLoading(false)
        }
    }

    const handleUnpublish = async () => {
        if (!confirm('هل أنت متأكد من إلغاء نشر الصفحة؟ ستبقى التخصيصات محفوظة كمسودة.')) {
            return
        }

        setIsLoading(true)
        try {
            const res = await fetch(`/api/admin/tenants/${tenant.id}/landing-page/unpublish`, {
                method: 'POST'
            })

            if (!res.ok) throw new Error('Failed to unpublish')

            toast({
                title: "نجاح",
                description: "تم إلغاء نشر الصفحة - الآن في وضع المسودة"
            })
            await fetchLandingPage()
        } catch (error) {
            console.error('Error unpublishing:', error)
            toast({
                title: "خطأ",
                description: "فشل في إلغاء النشر",
                variant: "destructive"
            })
        } finally {
            setIsLoading(false)
        }
    }

    const handleReset = async () => {
        if (!confirm('هل أنت متأكد من إعادة تعيين الصفحة إلى القالب الافتراضي؟ سيتم فقدان جميع التخصيصات.')) {
            return
        }

        setIsLoading(true)
        try {
            const res = await fetch(`/api/admin/tenants/${tenant.id}/landing-page/reset`, {
                method: 'POST'
            })

            if (!res.ok) throw new Error('Failed to reset')

            toast({
                title: "نجاح",
                description: "تم إعادة تعيين الصفحة إلى القالب الافتراضي"
            })
            await fetchLandingPage()
        } catch (error) {
            console.error('Error resetting:', error)
            toast({
                title: "خطأ",
                description: "فشل في إعادة التعيين",
                variant: "destructive"
            })
        } finally {
            setIsLoading(false)
        }
    }

    const handlePreview = () => {
        if (tenant.subdomain) {
            const isDev = process.env.NODE_ENV === 'development' || window.location.hostname === 'localhost'
            const previewUrl = isDev
                ? `http://localhost:3000/${tenant.subdomain}`
                : `${window.location.origin}/${tenant.subdomain}`
            window.open(previewUrl, '_blank')
        } else {
            // Fallback: use tenant ID for preview via internal route
            window.open(`/landing/${tenant.id}?preview=true`, '_blank')
        }
    }

    if (isLoading && !data) {
        return (
            <div className="flex items-center justify-center p-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        )
    }

    // Full iframe reload — use only for save, section reorder, or explicit refresh
    const refreshPreview = () => {
        setPreviewKey(prev => prev + 1)
    }

    // Live update via postMessage — use for settings changes (no iframe reload)
    const notifyPreview = () => {
        setLivePreviewVersion(v => v + 1)
    }

    return (
        <div className="flex flex-col h-[calc(100vh-120px)]" dir="rtl">
            {/* Header */}
            <div className="flex justify-between items-center flex-shrink-0 pb-3">
                <div>
                    <h2 className="text-2xl font-bold">الموقع الإلكتروني</h2>
                    <p className="text-sm text-muted-foreground mt-1">
                        قم بتخصيص المظهر والمحتوى للصفحة المقصودة الخاصة بـ {tenant.name}
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowPreview(!showPreview)}
                    >
                        {showPreview ? (
                            <>
                                <PanelRightClose className="h-4 w-4 ms-2" />
                                إخفاء المعاينة
                            </>
                        ) : (
                            <>
                                <PanelRight className="h-4 w-4 ms-2" />
                                إظهار المعاينة
                            </>
                        )}
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={handlePreview}
                    >
                        <Eye className="h-4 w-4 ms-2" />
                        فتح في نافذة
                    </Button>
                    <VersionHistory
                        configId={data?.config?.id}
                        tenantId={tenant.id}
                        currentConfig={data?.config ? data.config as unknown as Record<string, unknown> : null}
                        currentSections={data?.sections ? data.sections as unknown as Record<string, unknown>[] : []}
                        onRestore={fetchLandingPage}
                    />
                    <ExportImport
                        configId={data?.config?.id}
                        tenantId={tenant.id}
                        onImport={fetchLandingPage}
                    />
                    {canEdit && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleReset}
                            disabled={isLoading}
                        >
                            <RotateCcw className="h-4 w-4 ms-2" />
                            إعادة تعيين
                        </Button>
                    )}
                    {canEdit && (
                        <Button
                            size="sm"
                            onClick={form.handleSubmit(handleSave)}
                            disabled={isSaving || !hasChanges}
                        >
                            {isSaving ? (
                                <Loader2 className="h-4 w-4 ms-2 animate-spin" />
                            ) : (
                                <Save className="h-4 w-4 ms-2" />
                            )}
                            حفظ
                        </Button>
                    )}
                    {canPublish && (
                        <Button
                            size="sm"
                            onClick={handlePublish}
                            disabled={isLoading || data?.config?.status === 'published'}
                        >
                            <Rocket className="h-4 w-4 ms-2" />
                            نشر
                        </Button>
                    )}
                    {canPublish && data?.config?.status === 'published' && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleUnpublish}
                            disabled={isLoading}
                        >
                            <EyeOff className="h-4 w-4 ms-2" />
                            إلغاء النشر
                        </Button>
                    )}
                </div>
            </div>

            {/* Status Badge */}
            {data?.config && (
                <div className="flex items-center gap-2 flex-shrink-0 pb-3">
                    <span className="text-sm text-muted-foreground">الحالة:</span>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${data.config.status === 'published'
                        ? 'bg-success/10 text-success'
                        : 'bg-warning/10 text-warning dark:text-warning'
                        }`}>
                        {data.config.status === 'published' ? 'منشورة' : 'مسودة'}
                    </span>
                    {data.config.published_at && (
                        <span className="text-xs text-muted-foreground">
                            آخر نشر: {new Date(data.config.published_at).toLocaleDateString('ar')}
                        </span>
                    )}
                </div>
            )}

            {/* Main Content - Page Builder Layout */}
            <div className={`flex-1 min-h-0 flex gap-4 ${showPreview ? '' : ''}`}>
                {/* Settings Panel - independently scrollable */}
                <div className={`overflow-y-auto min-w-0 ${showPreview ? 'w-1/2 lg:w-[45%]' : 'w-full'}`}>
                    <Form {...form}>
                        <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
                            <TabsList className="inline-flex h-10 w-full justify-start overflow-x-auto">
                                <TabsTrigger value="branding">العلامة</TabsTrigger>
                                <TabsTrigger value="theme">المظهر</TabsTrigger>
                                <TabsTrigger value="header">الترويسة</TabsTrigger>
                                <TabsTrigger value="banner">البانر</TabsTrigger>
                                <TabsTrigger value="footer">التذييل</TabsTrigger>
                                <TabsTrigger value="sections">الأقسام</TabsTrigger>
                                <TabsTrigger value="cta">CTA</TabsTrigger>
                                <TabsTrigger value="seo">SEO</TabsTrigger>
                                <TabsTrigger value="auth">تسجيل الدخول</TabsTrigger>
                                <TabsTrigger value="chat">المحادثة</TabsTrigger>
                            </TabsList>

                            <TabsContent value="branding" className="space-y-6 mt-4">
                                <BrandingSection
                                    form={form}
                                    tenantId={tenant.id}
                                    onUpdate={() => {
                                        setHasChanges(true)
                                        notifyPreview()
                                    }}
                                />
                            </TabsContent>

                            <TabsContent value="theme" className="space-y-6 mt-4">
                                <ThemeSettingsSection
                                    form={form}
                                    onUpdate={() => {
                                        setHasChanges(true)
                                        notifyPreview()
                                    }}
                                    onPreviewScroll={(target, selector) => previewRef.current?.scrollToSection(target, selector)}
                                />
                            </TabsContent>

                            <TabsContent value="header" className="space-y-6 mt-4">
                                <HeaderSettingsSection
                                    form={form}
                                    onUpdate={() => {
                                        setHasChanges(true)
                                        notifyPreview()
                                    }}
                                />
                            </TabsContent>

                            <TabsContent value="banner" className="space-y-6 mt-4">
                                <BannerSettingsEditor
                                    settings={form.watch('banner_settings') || {}}
                                    onChange={(settings: BannerSettings) => {
                                        form.setValue('banner_settings', settings)
                                        setHasChanges(true)
                                        notifyPreview()
                                    }}
                                />
                            </TabsContent>

                            <TabsContent value="auth" className="space-y-6 mt-4">
                                <AuthSettingsEditor
                                    settings={form.watch('auth_settings') || {}}
                                    onChange={(settings: AuthSettings) => {
                                        form.setValue('auth_settings', settings)
                                        setHasChanges(true)
                                        notifyPreview()
                                    }}
                                    tenantId={tenant.id}
                                    onPreviewScroll={(target, selector) => previewRef.current?.scrollToSection(target, selector)}
                                    onOpenAuthModal={(tab) => previewRef.current?.openAuthModal(tab)}
                                    onCloseAuthModal={() => previewRef.current?.closeAuthModal()}
                                />
                            </TabsContent>

                            <TabsContent value="chat" className="space-y-6 mt-4">
                                <WebChatSettingsEditor
                                    settings={form.watch('web_chat_settings') || {}}
                                    onChange={(settings: WebChatSettings) => {
                                        form.setValue('web_chat_settings', settings)
                                        setHasChanges(true)
                                        notifyPreview()
                                    }}
                                />
                            </TabsContent>

                            <TabsContent value="footer" className="space-y-6 mt-4">
                                <FooterSettingsSection
                                    form={form}
                                    onUpdate={() => {
                                        setHasChanges(true)
                                        notifyPreview()
                                    }}
                                />
                            </TabsContent>

                            <TabsContent value="sections" className="space-y-6 mt-4">
                                <SectionBuilder
                                    sections={data?.sections || []}
                                    configId={data?.config?.id}
                                    tenantId={tenant.id}
                                    onUpdate={() => {
                                        fetchSectionsOnly()
                                        notifyPreview()
                                    }}
                                    onLiveChange={(updatedSection) => {
                                        if (data) {
                                            const updatedSections = data.sections.map(s =>
                                                s.id === updatedSection.id ? updatedSection : s
                                            )
                                            setData({ ...data, sections: updatedSections })
                                        }
                                        notifyPreview()
                                    }}
                                    onPreviewScroll={(target, selector) => previewRef.current?.scrollToSection(target, selector)}
                                    onDirtyChange={setSectionsDirty}
                                />
                            </TabsContent>

                            <TabsContent value="cta" className="space-y-6 mt-4">
                                <CtaConfiguration
                                    form={form}
                                    onUpdate={() => {
                                        setHasChanges(true)
                                        notifyPreview()
                                    }}
                                />
                            </TabsContent>

                            <TabsContent value="seo" className="space-y-6 mt-4">
                                <SeoSettings
                                    form={form}
                                    onUpdate={() => setHasChanges(true)}
                                    tenantSubdomain={tenant.subdomain}
                                />
                                {/* Custom Domain Settings (Phase 5) */}
                                <CustomDomainSettings tenantId={tenant.id} />
                            </TabsContent>
                        </Tabs>
                    </Form>
                </div>

                {/* Preview Panel - fills remaining height, always visible */}
                {showPreview && (
                    <div className="w-1/2 lg:w-[55%] min-w-0">
                        <PreviewPanel
                            ref={previewRef}
                            key={previewKey}
                            tenantSlug={tenant.subdomain}
                            tenantId={tenant.id}
                            isPublished={data?.config?.status === 'published'}
                            onRefresh={refreshPreview}
                            liveData={livePreviewVersion > 0 ? { config: { ...form.getValues(), tenant_name: (data?.config as unknown as Record<string, unknown>)?.tenant_name, tenant_subdomain: (data?.config as unknown as Record<string, unknown>)?.tenant_subdomain } as Record<string, unknown>, sections: data?.sections as unknown as Record<string, unknown>[] } : null}
                        />
                    </div>
                )}
            </div>

            {/* ═══ Unsaved Changes — Refresh Guard ═══ */}
            <Dialog open={showRefreshDialog} onOpenChange={setShowRefreshDialog}>
                <DialogContent dir="rtl" className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>تغييرات غير محفوظة</DialogTitle>
                        <DialogDescription>
                            لديك تغييرات لم يتم حفظها. إعادة تحميل الصفحة سيؤدي إلى فقدان جميع التغييرات.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button variant="outline" onClick={() => setShowRefreshDialog(false)}>
                            البقاء في الصفحة
                        </Button>
                        <Button variant="destructive" onClick={() => {
                            setShowRefreshDialog(false)
                            window.location.reload()
                        }}>
                            إعادة التحميل
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* ═══ Unsaved Section Changes Dialog (tab navigation guard) ═══ */}
            <Dialog open={pendingTab !== null} onOpenChange={(open) => { if (!open) setPendingTab(null) }}>
                <DialogContent dir="rtl" className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>تغييرات غير محفوظة</DialogTitle>
                        <DialogDescription>
                            لديك تغييرات غير محفوظة في الأقسام. هل تريد المتابعة بدون حفظ؟
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button variant="outline" onClick={() => setPendingTab(null)}>
                            العودة للتعديل
                        </Button>
                        <Button variant="destructive" onClick={() => {
                            if (pendingTab) setActiveTab(pendingTab)
                            setPendingTab(null)
                        }}>
                            تجاهل والمتابعة
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
