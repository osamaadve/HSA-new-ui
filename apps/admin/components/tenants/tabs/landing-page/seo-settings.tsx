'use client'

import { UseFormReturn } from 'react-hook-form'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { X } from 'lucide-react'
import { useState } from 'react'
import type { LandingPageConfig } from '@/lib/types/landing-page'

interface Props {
    form: UseFormReturn<Partial<LandingPageConfig>>
    onUpdate: () => void
    tenantSubdomain?: string
}

export function SeoSettings({ form, onUpdate, tenantSubdomain }: Props) {
    const [keywordInput, setKeywordInput] = useState('')

    const handleAddKeyword = () => {
        if (!keywordInput.trim()) return

        const currentKeywords = form.getValues('meta_keywords') || []
        if (currentKeywords.length >= 10) {
            return // Max 10 keywords
        }

        form.setValue('meta_keywords', [...currentKeywords, keywordInput.trim()])
        setKeywordInput('')
        onUpdate()
    }

    const handleRemoveKeyword = (index: number) => {
        const currentKeywords = form.getValues('meta_keywords') || []
        form.setValue('meta_keywords', currentKeywords.filter((_, i) => i !== index))
        onUpdate()
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle>تحسين محركات البحث (SEO)</CardTitle>
                <CardDescription>قم بتحسين ظهور صفحتك في نتائج البحث</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <FormField
                    control={form.control}
                    name="page_title"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>عنوان الصفحة</FormLabel>
                            <FormControl>
                                <Input
                                    {...field}
                                    value={field.value || ''}
                                    onChange={(e) => {
                                        field.onChange(e.target.value)
                                        onUpdate()
                                    }}
                                    placeholder="اسم الشركة - وصف مختصر"
                                    maxLength={200}
                                />
                            </FormControl>
                            <FormDescription>
                                العنوان الذي سيظهر في نتائج البحث وتبويب المتصفح ({field.value?.length || 0}/200)
                            </FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <FormField
                    control={form.control}
                    name="meta_description"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>وصف الصفحة</FormLabel>
                            <FormControl>
                                <Textarea
                                    {...field}
                                    value={field.value || ''}
                                    onChange={(e) => {
                                        field.onChange(e.target.value)
                                        onUpdate()
                                    }}
                                    placeholder="وصف مختصر لما تقدمه الشركة أو الخدمة..."
                                    rows={4}
                                    maxLength={500}
                                />
                            </FormControl>
                            <FormDescription>
                                الوصف الذي سيظهر في نتائج محركات البحث ({field.value?.length || 0}/500)
                            </FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <FormField
                    control={form.control}
                    name="meta_keywords"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>الكلمات المفتاحية</FormLabel>
                            <div className="space-y-2">
                                <div className="flex gap-2">
                                    <Input
                                        value={keywordInput}
                                        onChange={(e) => setKeywordInput(e.target.value)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.preventDefault()
                                                handleAddKeyword()
                                            }
                                        }}
                                        placeholder="أضف كلمة مفتاحية واضغط Enter"
                                        maxLength={50}
                                    />
                                    <button
                                        type="button"
                                        onClick={handleAddKeyword}
                                        className="px-4 py-2 bg-primary text-primary-foreground rounded-md hover:bg-primary/90"
                                    >
                                        إضافة
                                    </button>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {(field.value || []).map((keyword, index) => (
                                        <Badge key={index} variant="secondary" className="gap-1">
                                            {keyword}
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveKeyword(index)}
                                                className="hover:text-destructive"
                                            >
                                                <X className="h-3 w-3" />
                                            </button>
                                        </Badge>
                                    ))}
                                </div>
                            </div>
                            <FormDescription>
                                الكلمات الرئيسية التي تصف محتوى الصفحة ({field.value?.length || 0}/10)
                            </FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                {/* SEO Preview */}
                <div className="mt-6 p-4 border rounded-lg bg-muted/50">
                    <p className="text-sm font-medium mb-3">معاينة نتيجة البحث:</p>
                    <div className="space-y-1">
                        <p className="text-primary text-lg hover:underline cursor-pointer">
                            {form.watch('page_title') || 'عنوان الصفحة'}
                        </p>
                        <p className="text-success text-sm">
                            {tenantSubdomain
                                ? `https://${process.env.NEXT_PUBLIC_DOMAIN || 'yourdomain.com'}/${tenantSubdomain}`
                                : `https://${process.env.NEXT_PUBLIC_DOMAIN || 'yourdomain.com'}`
                            }
                        </p>
                        <p className="text-sm text-muted-foreground">
                            {form.watch('meta_description') || 'وصف الصفحة سيظهر هنا...'}
                        </p>
                    </div>
                </div>
            </CardContent>
        </Card>
    )
}
