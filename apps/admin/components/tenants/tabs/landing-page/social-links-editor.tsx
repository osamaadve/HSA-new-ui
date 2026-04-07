'use client'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Plus, Trash2, GripVertical } from 'lucide-react'
import { SocialBrandIcon } from '@/components/landing/sections/landing-icons'
import type { SocialLink } from '@/lib/types/landing-page'

interface Props {
    links: SocialLink[]
    onChange: (links: SocialLink[]) => void
    maxLinks?: number
}

const SOCIAL_PLATFORMS = [
    { value: 'whatsapp', label: 'واتساب', placeholder: 'https://wa.me/966500000000' },
    { value: 'instagram', label: 'انستغرام', placeholder: 'https://instagram.com/username' },
    { value: 'twitter', label: 'تويتر/X', placeholder: 'https://twitter.com/username' },
    { value: 'facebook', label: 'فيسبوك', placeholder: 'https://facebook.com/page' },
    { value: 'linkedin', label: 'لينكدإن', placeholder: 'https://linkedin.com/company/name' },
    { value: 'tiktok', label: 'تيك توك', placeholder: 'https://tiktok.com/@username' },
    { value: 'youtube', label: 'يوتيوب', placeholder: 'https://youtube.com/@channel' },
    { value: 'snapchat', label: 'سناب شات', placeholder: 'https://snapchat.com/add/username' },
] as const

export function SocialLinksEditor({ links, onChange, maxLinks = 10 }: Props) {
    const addLink = () => {
        if (links.length >= maxLinks) return
        onChange([...links, { platform: 'whatsapp', url: '' }])
    }

    const updateLink = (index: number, field: keyof SocialLink, value: string) => {
        const updated = [...links]
        updated[index] = { ...updated[index], [field]: value }
        onChange(updated)
    }

    const removeLink = (index: number) => {
        onChange(links.filter((_, i) => i !== index))
    }

    const moveLink = (index: number, direction: 'up' | 'down') => {
        if (direction === 'up' && index === 0) return
        if (direction === 'down' && index === links.length - 1) return
        
        const updated = [...links]
        const newIndex = direction === 'up' ? index - 1 : index + 1
        ;[updated[index], updated[newIndex]] = [updated[newIndex], updated[index]]
        onChange(updated)
    }

    const getPlatformInfo = (platform: string) => {
        return SOCIAL_PLATFORMS.find(p => p.value === platform) || SOCIAL_PLATFORMS[0]
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <Label className="text-base font-semibold">روابط التواصل الاجتماعي</Label>
                <span className="text-xs text-muted-foreground">{links.length}/{maxLinks}</span>
            </div>

            {links.length === 0 ? (
                <div className="text-center py-6 border-2 border-dashed rounded-lg">
                    <p className="text-sm text-muted-foreground mb-2">لا توجد روابط تواصل اجتماعي</p>
                    <Button type="button" variant="outline" size="sm" onClick={addLink}>
                        <Plus className="h-4 w-4 ms-1" />
                        إضافة رابط
                    </Button>
                </div>
            ) : (
                <div className="space-y-3">
                    {links.map((link, index) => {
                        const platformInfo = getPlatformInfo(link.platform)
                        return (
                            <div 
                                key={index} 
                                className="flex items-start gap-2 p-3 border rounded-lg bg-muted/30"
                            >
                                <div className="flex flex-col gap-1 pt-2">
                                    <button
                                        type="button"
                                        onClick={() => moveLink(index, 'up')}
                                        disabled={index === 0}
                                        className="p-1 hover:bg-muted rounded disabled:opacity-30"
                                    >
                                        <GripVertical className="h-3 w-3" />
                                    </button>
                                </div>

                                <div className="flex-1 grid grid-cols-3 gap-2">
                                    <Select
                                        value={link.platform}
                                        onValueChange={(value) => updateLink(index, 'platform', value)}
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {SOCIAL_PLATFORMS.map((platform) => (
                                                <SelectItem key={platform.value} value={platform.value}>
                                                    <span className="flex items-center gap-2">
                                                        <SocialBrandIcon platform={platform.value} size={16} />
                                                        <span>{platform.label}</span>
                                                    </span>
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>

                                    <div className="col-span-2">
                                        <Input
                                            value={link.url}
                                            onChange={(e) => updateLink(index, 'url', e.target.value)}
                                            placeholder={platformInfo.placeholder}
                                            dir="ltr"
                                        />
                                    </div>
                                </div>

                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => removeLink(index)}
                                    className="text-destructive hover:text-destructive"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </div>
                        )
                    })}
                </div>
            )}

            {links.length > 0 && links.length < maxLinks && (
                <Button type="button" variant="outline" size="sm" onClick={addLink} className="w-full">
                    <Plus className="h-4 w-4 ms-1" />
                    إضافة رابط آخر
                </Button>
            )}
        </div>
    )
}
