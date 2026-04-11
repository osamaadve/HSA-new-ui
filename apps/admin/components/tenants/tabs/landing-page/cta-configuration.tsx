'use client'

import { UseFormReturn } from 'react-hook-form'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage } from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import type { LandingPageConfig } from '@/lib/types/landing-page'

interface Props {
    form: UseFormReturn<Partial<LandingPageConfig>>
    onUpdate: () => void
}

export function CtaConfiguration({ form, onUpdate }: Props) {
    return (
        <Card>
            <CardHeader>
                <CardTitle>الدعوة لاتخاذ إجراء (CTA)</CardTitle>
                <CardDescription>قم بتكوين زر الإجراء الرئيسي للصفحة</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <FormField
                    control={form.control}
                    name="cta_enabled"
                    render={({ field }) => (
                        <FormItem className="flex items-center justify-between rounded-lg border p-4">
                            <div className="space-y-0.5">
                                <FormLabel className="text-base">تفعيل زر الإجراء</FormLabel>
                                <FormDescription>
                                    إظهار زر الدعوة لاتخاذ إجراء في الصفحة
                                </FormDescription>
                            </div>
                            <FormControl>
                                <Switch
                                    checked={field.value ?? true}
                                    onCheckedChange={(checked) => {
                                        field.onChange(checked)
                                        onUpdate()
                                    }}
                                />
                            </FormControl>
                        </FormItem>
                    )}
                />

                <FormField
                    control={form.control}
                    name="cta_text"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>نص الزر</FormLabel>
                            <FormControl>
                                <Input
                                    {...field}
                                    value={field.value || 'ابدأ الآن'}
                                    onChange={(e) => {
                                        field.onChange(e.target.value)
                                        onUpdate()
                                    }}
                                    placeholder="ابدأ الآن"
                                    maxLength={100}
                                />
                            </FormControl>
                            <FormDescription>
                                النص الذي سيظهر على الزر (100 حرف كحد أقصى)
                            </FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <FormField
                    control={form.control}
                    name="cta_url"
                    render={({ field }) => (
                        <FormItem>
                            <FormLabel>رابط الزر</FormLabel>
                            <FormControl>
                                <Input
                                    {...field}
                                    value={field.value || ''}
                                    onChange={(e) => {
                                        field.onChange(e.target.value)
                                        onUpdate()
                                    }}
                                    placeholder="https://example.com/signup"
                                    type="url"
                                />
                            </FormControl>
                            <FormDescription>
                                الصفحة التي سينتقل إليها المستخدم عند النقر على الزر
                            </FormDescription>
                            <FormMessage />
                        </FormItem>
                    )}
                />

                <div className="grid grid-cols-2 gap-4">
                    <FormField
                        control={form.control}
                        name="cta_style"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>نمط الزر</FormLabel>
                                <FormControl>
                                    <select
                                        className="w-full px-3 py-2 border rounded-md"
                                        {...field}
                                        value={field.value || 'primary'}
                                        onChange={(e) => {
                                            field.onChange(e.target.value)
                                            onUpdate()
                                        }}
                                    >
                                        <option value="primary">أساسي (Primary)</option>
                                        <option value="secondary">ثانوي (Secondary)</option>
                                        <option value="outline">حدود (Outline)</option>
                                        <option value="ghost">شفاف (Ghost)</option>
                                    </select>
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />

                    <FormField
                        control={form.control}
                        name="cta_size"
                        render={({ field }) => (
                            <FormItem>
                                <FormLabel>حجم الزر</FormLabel>
                                <FormControl>
                                    <select
                                        className="w-full px-3 py-2 border rounded-md"
                                        {...field}
                                        value={field.value || 'default'}
                                        onChange={(e) => {
                                            field.onChange(e.target.value)
                                            onUpdate()
                                        }}
                                    >
                                        <option value="sm">صغير (Small)</option>
                                        <option value="default">متوسط (Default)</option>
                                        <option value="lg">كبير (Large)</option>
                                    </select>
                                </FormControl>
                                <FormMessage />
                            </FormItem>
                        )}
                    />
                </div>

                {/* Preview */}
                <div className="mt-6 p-4 border rounded-lg bg-muted/50">
                    <p className="text-sm text-muted-foreground mb-3">معاينة:</p>
                    <button
                        className={`
              px-4 py-2 rounded-md font-medium transition-colors
              ${form.watch('cta_style') === 'primary' ? 'bg-primary text-primary-foreground hover:bg-primary/90' : ''}
              ${form.watch('cta_style') === 'secondary' ? 'bg-secondary text-secondary-foreground hover:bg-secondary/90' : ''}
              ${form.watch('cta_style') === 'outline' ? 'border-2 border-primary text-primary hover:bg-primary hover:text-primary-foreground' : ''}
              ${form.watch('cta_style') === 'ghost' ? 'text-primary hover:bg-primary/10' : ''}
              ${form.watch('cta_size') === 'sm' ? 'text-sm' : ''}
              ${form.watch('cta_size') === 'lg' ? 'text-lg px-6 py-3' : ''}
            `}
                        disabled
                    >
                        {form.watch('cta_text') || 'ابدأ الآن'}
                    </button>
                </div>
            </CardContent>
        </Card>
    )
}
