'use client'

import { useState, useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { landingPageConfigSchema } from '@/lib/validations/landing-page'
import type { LandingPageData, LandingPageConfig } from '@/lib/types/landing-page'
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/use-toast'
import { Loader2, Save, Eye, RotateCcw, Rocket } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Form } from '@/components/ui/form'
import { BrandingSection } from './landing-page/branding-section'
import { SectionBuilder } from './landing-page/section-builder'
import { CtaConfiguration } from './landing-page/cta-configuration'
import { SeoSettings } from './landing-page/seo-settings'

interface Props {
    tenant: {
        id: string
        name: string
        subdomain?: string
    }
}

export function LandingPageTab({ tenant }: Props) {
    const { toast } = useToast()
    const [isLoading, setIsLoading] = useState(false)
    const [isSaving, setIsSaving] = useState(false)
    const [data, setData] = useState<LandingPageData | null>(null)
    const [hasChanges, setHasChanges] = useState(false)

    const form = useForm<Partial<LandingPageConfig>>({
        resolver: zodResolver(landingPageConfigSchema)
    })

    // Fetch landing page config
    useEffect(() => {
        fetchLandingPage()
    }, [tenant.id])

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
                description: "فشل في تحميل إعدادات الصفحة المقصودة",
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
                description: "تم إنشاء الصفحة المقصودة بنجاح"
            })
            await fetchLandingPage()
        } catch (error) {
            console.error('Error initializing landing page:', error)
            toast({
                title: "خطأ",
                description: "فشل في إنشاء الصفحة المقصودة",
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
            // For development: use localhost with subdomain path
            // For production: would use https://${tenant.subdomain}.yourdomain.com
            const isDev = process.env.NODE_ENV === 'development' || window.location.hostname === 'localhost'
            const previewUrl = isDev
                ? `http://localhost:3000/landing/${tenant.subdomain}`
                : `https://${tenant.subdomain}.yourdomain.com`
            window.open(previewUrl, '_blank')
        } else {
            // Fallback: use tenant ID for preview
            window.open(`http://localhost:3000/landing/${tenant.id}`, '_blank')
        }
    }

    if (isLoading && !data) {
        return (
            <div className="flex items-center justify-center p-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        )
    }

    return (
        <div className="space-y-6" dir="rtl">
            {/* Header */}
            <div className="flex justify-between items-center">
                <div>
                    <h2 className="text-2xl font-bold">الصفحة المقصودة</h2>
                    <p className="text-sm text-muted-foreground mt-1">
                        قم بتخصيص المظهر والمحتوى للصفحة المقصودة الخاصة بـ {tenant.name}
                    </p>
                </div>
                <div className="flex gap-2">
                    <Button
                        variant="outline"
                        onClick={handlePreview}
                        disabled={!data?.config || data.config.status !== 'published'}
                    >
                        <Eye className="h-4 w-4 ml-2" />
                        معاينة
                    </Button>
                    <Button
                        variant="outline"
                        onClick={handleReset}
                        disabled={isLoading}
                    >
                        <RotateCcw className="h-4 w-4 ml-2" />
                        إعادة تعيين
                    </Button>
                    <Button
                        onClick={form.handleSubmit(handleSave)}
                        disabled={isSaving || !hasChanges}
                    >
                        {isSaving ? (
                            <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                        ) : (
                            <Save className="h-4 w-4 ml-2" />
                        )}
                        حفظ التغييرات
                    </Button>
                    <Button
                        onClick={handlePublish}
                        disabled={isLoading || data?.config?.status === 'published'}
                    >
                        <Rocket className="h-4 w-4 ml-2" />
                        نشر
                    </Button>
                </div>
            </div>

            {/* Status Badge */}
            {data?.config && (
                <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">الحالة:</span>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${data.config.status === 'published'
                        ? 'bg-green-100 text-green-700'
                        : 'bg-yellow-100 text-yellow-700'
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

            {/* Main Content Tabs */}
            <Form {...form}>
                <Tabs defaultValue="branding" className="w-full">
                    <TabsList className="grid w-full grid-cols-4">
                        <TabsTrigger value="branding">العلامة التجارية</TabsTrigger>
                        <TabsTrigger value="sections">الأقسام</TabsTrigger>
                        <TabsTrigger value="cta">الدعوة لاتخاذ إجراء</TabsTrigger>
                        <TabsTrigger value="seo">تحسين محركات البحث</TabsTrigger>
                    </TabsList>

                    <TabsContent value="branding" className="space-y-6 mt-6">
                        <BrandingSection
                            form={form}
                            tenantId={tenant.id}
                            onUpdate={() => setHasChanges(true)}
                        />
                    </TabsContent>

                    <TabsContent value="sections" className="space-y-6 mt-6">
                        <SectionBuilder
                            sections={data?.sections || []}
                            configId={data?.config?.id}
                            tenantId={tenant.id}
                            onUpdate={fetchLandingPage}
                        />
                    </TabsContent>

                    <TabsContent value="cta" className="space-y-6 mt-6">
                        <CtaConfiguration
                            form={form}
                            onUpdate={() => setHasChanges(true)}
                        />
                    </TabsContent>

                    <TabsContent value="seo" className="space-y-6 mt-6">
                        <SeoSettings
                            form={form}
                            onUpdate={() => setHasChanges(true)}
                        />
                    </TabsContent>
                </Tabs>
            </Form>
        </div>
    )
}
