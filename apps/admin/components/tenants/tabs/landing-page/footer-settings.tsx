'use client'

import { UseFormReturn } from 'react-hook-form'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import { LayoutTemplate, Share2, Link2, Plus, Trash2 } from 'lucide-react'
import type { LandingPageConfig, FooterSettings as FooterSettingsType, FooterColumn } from '@/lib/types/landing-page'
import { cn } from '@/lib/utils'
import { SocialLinksEditor } from './social-links-editor'

interface Props {
    form: UseFormReturn<Partial<LandingPageConfig>>
    onUpdate: () => void
}

const FOOTER_STYLES = [
    { value: 'simple', label: 'بسيط', desc: 'سطر واحد مع حقوق النشر' },
    { value: 'centered', label: 'مركزي', desc: 'محتوى مركزي مع روابط' },
    { value: 'columns', label: 'أعمدة', desc: 'أعمدة متعددة للروابط' },
]

const DEFAULT_FOOTER: FooterSettingsType = {
    style: 'simple',
    showLogo: true,
    showCopyright: true,
    copyrightText: null,
    columns: [],
    showSocialLinks: true,
    socialLinks: [],
    showContactInfo: true,
    backgroundColor: null,
    textColor: null,
}

export function FooterSettingsSection({ form, onUpdate }: Props) {
    const footerSettings: FooterSettingsType = {
        ...DEFAULT_FOOTER,
        ...form.watch('footer_settings'),
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const updateFooter = (field: keyof FooterSettingsType, value: any) => {
        const current = form.getValues('footer_settings') || {} as FooterSettingsType
        form.setValue('footer_settings', { ...current, [field]: value })
        onUpdate()
    }

    const addColumn = () => {
        const columns = footerSettings.columns || []
        if (columns.length >= 4) return
        updateFooter('columns', [...columns, { title: '', links: [] }])
    }

    const updateColumn = (index: number, field: keyof FooterColumn, value: FooterColumn[keyof FooterColumn]) => {
        const columns = [...(footerSettings.columns || [])]
        columns[index] = { ...columns[index], [field]: value }
        updateFooter('columns', columns)
    }

    const removeColumn = (index: number) => {
        const columns = (footerSettings.columns || []).filter((_, i) => i !== index)
        updateFooter('columns', columns)
    }

    const addLinkToColumn = (columnIndex: number) => {
        const columns = [...(footerSettings.columns || [])]
        const links = columns[columnIndex].links || []
        if (links.length >= 10) return
        columns[columnIndex] = {
            ...columns[columnIndex],
            links: [...links, { label: '', href: '' }]
        }
        updateFooter('columns', columns)
    }

    const updateLinkInColumn = (columnIndex: number, linkIndex: number, field: 'label' | 'href', value: string) => {
        const columns = [...(footerSettings.columns || [])]
        const links = [...columns[columnIndex].links]
        links[linkIndex] = { ...links[linkIndex], [field]: value }
        columns[columnIndex] = { ...columns[columnIndex], links }
        updateFooter('columns', columns)
    }

    const removeLinkFromColumn = (columnIndex: number, linkIndex: number) => {
        const columns = [...(footerSettings.columns || [])]
        columns[columnIndex] = {
            ...columns[columnIndex],
            links: columns[columnIndex].links.filter((_, i) => i !== linkIndex)
        }
        updateFooter('columns', columns)
    }

    return (
        <div className="space-y-6">
            {/* Style */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <LayoutTemplate className="h-5 w-5" />
                        نمط التذييل
                    </CardTitle>
                    <CardDescription>اختر شكل ومظهر التذييل</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                    {/* Footer Style */}
                    <div className="space-y-3">
                        <Label>نوع التذييل</Label>
                        <div className="grid grid-cols-3 gap-3">
                            {FOOTER_STYLES.map((style) => {
                                const isSelected = footerSettings.style === style.value
                                return (
                                    <button
                                        key={style.value}
                                        type="button"
                                        onClick={() => updateFooter('style', style.value)}
                                        className={cn(
                                            "p-4 rounded-lg border-2 transition-all text-right",
                                            isSelected ? "border-primary bg-primary/5" : "border-gray-200 hover:border-gray-300"
                                        )}
                                    >
                                        <div className="font-medium">{style.label}</div>
                                        <div className="text-xs text-muted-foreground">{style.desc}</div>
                                    </button>
                                )
                            })}
                        </div>
                    </div>

                    {/* Custom Colors */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>لون خلفية التذييل</Label>
                            <div className="flex gap-2">
                                <Input
                                    type="color"
                                    value={footerSettings.backgroundColor || '#1E40AF'}
                                    onChange={(e) => updateFooter('backgroundColor', e.target.value)}
                                    className="h-10 w-16"
                                />
                                <Input
                                    value={footerSettings.backgroundColor || ''}
                                    onChange={(e) => updateFooter('backgroundColor', e.target.value)}
                                    placeholder="استخدم اللون الافتراضي"
                                />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label>لون النص</Label>
                            <div className="flex gap-2">
                                <Input
                                    type="color"
                                    value={footerSettings.textColor || '#FFFFFF'}
                                    onChange={(e) => updateFooter('textColor', e.target.value)}
                                    className="h-10 w-16"
                                />
                                <Input
                                    value={footerSettings.textColor || ''}
                                    onChange={(e) => updateFooter('textColor', e.target.value)}
                                    placeholder="استخدم اللون الافتراضي"
                                />
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Visibility Options */}
            <Card>
                <CardHeader>
                    <CardTitle>عناصر التذييل</CardTitle>
                    <CardDescription>اختر العناصر التي تظهر في التذييل</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <Label>إظهار الشعار</Label>
                            <Switch
                                checked={footerSettings.showLogo}
                                onCheckedChange={(checked) => updateFooter('showLogo', checked)}
                            />
                        </div>
                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <Label>إظهار حقوق النشر</Label>
                            <Switch
                                checked={footerSettings.showCopyright}
                                onCheckedChange={(checked) => updateFooter('showCopyright', checked)}
                            />
                        </div>
                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <Label>إظهار روابط التواصل</Label>
                            <Switch
                                checked={footerSettings.showSocialLinks}
                                onCheckedChange={(checked) => updateFooter('showSocialLinks', checked)}
                            />
                        </div>
                        <div className="flex items-center justify-between rounded-lg border p-3">
                            <Label>إظهار معلومات الاتصال</Label>
                            <Switch
                                checked={footerSettings.showContactInfo}
                                onCheckedChange={(checked) => updateFooter('showContactInfo', checked)}
                            />
                        </div>
                    </div>

                    {footerSettings.showCopyright && (
                        <div className="space-y-2">
                            <Label>نص حقوق النشر (اختياري)</Label>
                            <Input
                                value={footerSettings.copyrightText || ''}
                                onChange={(e) => updateFooter('copyrightText', e.target.value)}
                                placeholder="© 2026 اسم الشركة. جميع الحقوق محفوظة."
                            />
                            <p className="text-xs text-muted-foreground">
                                اتركه فارغاً لاستخدام النص الافتراضي
                            </p>
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* Footer Columns (for columns style) */}
            {footerSettings.style === 'columns' && (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Link2 className="h-5 w-5" />
                            أعمدة الروابط
                        </CardTitle>
                        <CardDescription>
                            أضف أعمدة تحتوي على روابط (حتى 4 أعمدة)
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {(footerSettings.columns || []).map((column, colIndex) => (
                            <div key={colIndex} className="border rounded-lg p-4 space-y-3">
                                <div className="flex items-center gap-2">
                                    <Input
                                        value={column.title}
                                        onChange={(e) => updateColumn(colIndex, 'title', e.target.value)}
                                        placeholder="عنوان العمود"
                                        className="flex-1"
                                    />
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => removeColumn(colIndex)}
                                        className="text-destructive"
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>

                                <div className="space-y-2 mr-4">
                                    {(column.links || []).map((link, linkIndex) => (
                                        <div key={linkIndex} className="flex items-center gap-2">
                                            <Input
                                                value={link.label}
                                                onChange={(e) => updateLinkInColumn(colIndex, linkIndex, 'label', e.target.value)}
                                                placeholder="نص الرابط"
                                                className="flex-1"
                                            />
                                            <Input
                                                value={link.href}
                                                onChange={(e) => updateLinkInColumn(colIndex, linkIndex, 'href', e.target.value)}
                                                placeholder="/page أو https://..."
                                                className="flex-1"
                                                dir="ltr"
                                            />
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => removeLinkFromColumn(colIndex, linkIndex)}
                                                className="text-destructive"
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    ))}
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => addLinkToColumn(colIndex)}
                                        disabled={(column.links || []).length >= 10}
                                    >
                                        <Plus className="h-4 w-4 ml-1" />
                                        إضافة رابط
                                    </Button>
                                </div>
                            </div>
                        ))}

                        {(footerSettings.columns || []).length < 4 && (
                            <Button type="button" variant="outline" onClick={addColumn} className="w-full">
                                <Plus className="h-4 w-4 ml-1" />
                                إضافة عمود جديد
                            </Button>
                        )}
                    </CardContent>
                </Card>
            )}

            {/* Social Links */}
            {footerSettings.showSocialLinks && (
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Share2 className="h-5 w-5" />
                            روابط التواصل
                        </CardTitle>
                        <CardDescription>أيقونات التواصل الاجتماعي في التذييل</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <SocialLinksEditor
                            links={footerSettings.socialLinks || []}
                            onChange={(links) => updateFooter('socialLinks', links)}
                            maxLinks={8}
                        />
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
