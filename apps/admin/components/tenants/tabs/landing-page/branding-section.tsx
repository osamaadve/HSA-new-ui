'use client'

import { UseFormReturn } from 'react-hook-form'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Upload, X } from 'lucide-react'
import { useState } from 'react'
import { useToast } from '@/components/ui/use-toast'
import type { LandingPageConfig } from '@/lib/types/landing-page'

interface Props {
    form: UseFormReturn<Partial<LandingPageConfig>>
    tenantId: string
    onUpdate: () => void
}

export function BrandingSection({ form, tenantId, onUpdate }: Props) {
    const { toast } = useToast()
    const [isUploading, setIsUploading] = useState(false)

    const handleLogoUpload = async (file: File) => {
        setIsUploading(true)
        try {
            const formData = new FormData()
            formData.append('file', file)
            formData.append('asset_type', 'logo')
            formData.append('usage_context', 'logo_header')

            const res = await fetch(`/api/admin/tenants/${tenantId}/landing-page/assets/upload`, {
                method: 'POST',
                body: formData
            })

            if (!res.ok) {
                const error = await res.json()
                throw new Error(error.error || 'فشل في رفع الملف')
            }

            const { publicUrl } = await res.json()
            form.setValue('logo_url', publicUrl)
            onUpdate()
            toast({
                title: "نجاح",
                description: "تم رفع الشعار بنجاح"
            })
        } catch (error: any) {
            console.error('Upload error:', error)
            toast({
                title: "خطأ",
                description: error.message || "فشل في رفع الشعار",
                variant: "destructive"
            })
        } finally {
            setIsUploading(false)
        }
    }

    return (
        <div className="space-y-6">
            {/* Logo */}
            <Card>
                <CardHeader>
                    <CardTitle>الشعار</CardTitle>
                    <CardDescription>قم برفع شعار شركتك أو علامتك التجارية</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <FormField
                        control={form.control}
                        name="logo_url"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>رابط الشعار</FormLabel>
                                <div className="flex gap-2">
                                    <FormControl>
                                        <Input {...field} value={field.value || ''} placeholder="https://..." />
                                    </FormControl>
                                    <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        id="logo-upload"
                                        onChange={(e) => {
                                            const file = e.target.files?.[0]
                                            if (file) handleLogoUpload(file)
                                        }}
                                    />
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => document.getElementById('logo-upload')?.click()}
                                        disabled={isUploading}
                                    >
                                        <Upload className="h-4 w-4" />
                                    </Button>
                                    {field.value && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="icon"
                                            onClick={() => {
                                                form.setValue('logo_url', null)
                                                onUpdate()
                                            }}
                                        >
                                            <X className="h-4 w-4" />
                                        </Button>
                                    )}
                                </div>
                                {field.value && (
                                    <div className="mt-2">
                                        <img src={field.value} alt="Logo preview" className="h-16 object-contain" />
                                    </div>
                                )}
                                <FormMessage />
                            </FormItem>
                        )}
                    />

                    <FormField
                        control={form.control}
                        name="logo_position"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>موضع الشعار</FormLabel>
                                <FormControl>
                                    <select
                                        className="w-full px-3 py-2 border rounded-md"
                                        {...field}
                                        value={field.value || 'header'}
                                        onChange={(e) => {
                                            field.onChange(e.target.value)
                                            onUpdate()
                                        }}
                                    >
                                        <option value="header">الرأس (Header)</option>
                                        <option value="hero">القسم الرئيسي (Hero)</option>
                                        <option value="footer">التذييل (Footer)</option>
                                        <option value="none">لا يظهر</option>
                                    </select>
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </CardContent>
            </Card>

            {/* Colors */}
            <Card>
                <CardHeader>
                    <CardTitle>الألوان</CardTitle>
                    <CardDescription>اختر ألوان علامتك التجارية</CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="grid grid-cols-2 gap-4">
                        <FormField
                            control={form.control}
                            name="color_primary"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>اللون الأساسي</FormLabel>
                                    <div className="flex gap-2">
                                        <FormControl>
                                            <Input
                                                type="color"
                                                {...field}
                                                value={field.value || '#3B82F6'}
                                                onChange={(e) => {
                                                    field.onChange(e.target.value)
                                                    onUpdate()
                                                }}
                                                className="h-10 w-20"
                                            />
                                        </FormControl>
                                        <Input
                                            {...field}
                                            value={field.value || '#3B82F6'}
                                            onChange={(e) => {
                                                field.onChange(e.target.value)
                                                onUpdate()
                                            }}
                                            placeholder="#3B82F6"
                                        />
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="color_secondary"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>اللون الثانوي</FormLabel>
                                    <div className="flex gap-2">
                                        <FormControl>
                                            <Input
                                                type="color"
                                                {...field}
                                                value={field.value || '#1E40AF'}
                                                onChange={(e) => {
                                                    field.onChange(e.target.value)
                                                    onUpdate()
                                                }}
                                                className="h-10 w-20"
                                            />
                                        </FormControl>
                                        <Input
                                            {...field}
                                            value={field.value || '#1E40AF'}
                                            onChange={(e) => {
                                                field.onChange(e.target.value)
                                                onUpdate()
                                            }}
                                            placeholder="#1E40AF"
                                        />
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="color_accent"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>لون التمييز</FormLabel>
                                    <div className="flex gap-2">
                                        <FormControl>
                                            <Input
                                                type="color"
                                                {...field}
                                                value={field.value || '#F59E0B'}
                                                onChange={(e) => {
                                                    field.onChange(e.target.value)
                                                    onUpdate()
                                                }}
                                                className="h-10 w-20"
                                            />
                                        </FormControl>
                                        <Input
                                            {...field}
                                            value={field.value || '#F59E0B'}
                                            onChange={(e) => {
                                                field.onChange(e.target.value)
                                                onUpdate()
                                            }}
                                            placeholder="#F59E0B"
                                        />
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <FormField
                            control={form.control}
                            name="color_background"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>لون الخلفية</FormLabel>
                                    <div className="flex gap-2">
                                        <FormControl>
                                            <Input
                                                type="color"
                                                {...field}
                                                value={field.value || '#FFFFFF'}
                                                onChange={(e) => {
                                                    field.onChange(e.target.value)
                                                    onUpdate()
                                                }}
                                                className="h-10 w-20"
                                            />
                                        </FormControl>
                                        <Input
                                            {...field}
                                            value={field.value || '#FFFFFF'}
                                            onChange={(e) => {
                                                field.onChange(e.target.value)
                                                onUpdate()
                                            }}
                                            placeholder="#FFFFFF"
                                        />
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </div>
                </CardContent>
            </Card>

            {/* Typography */}
            <Card>
                <CardHeader>
                    <CardTitle>الخط</CardTitle>
                    <CardDescription>اختر عائلة الخط للنصوص</CardDescription>
                </CardHeader>
                <CardContent>
                    <FormField
                        control={form.control}
                        name="font_family"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>عائلة الخط</FormLabel>
                                <FormControl>
                                    <select
                                        className="w-full px-3 py-2 border rounded-md"
                                        {...field}
                                        value={field.value || 'Inter'}
                                        onChange={(e) => {
                                            field.onChange(e.target.value)
                                            onUpdate()
                                        }}
                                    >
                                        <option value="Inter">Inter</option>
                                        <option value="Cairo">Cairo (عربي)</option>
                                        <option value="Tajawal">Tajawal (عربي)</option>
                                        <option value="Almarai">Almarai (عربي)</option>
                                        <option value="Roboto">Roboto</option>
                                        <option value="Open Sans">Open Sans</option>
                                    </select>
                                </FormControl>
                                <FormDescription>
                                    سيتم تطبيق هذا الخط على جميع النصوص في الصفحة
                                </FormDescription>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </CardContent>
            </Card>
        </div>
    )
}
