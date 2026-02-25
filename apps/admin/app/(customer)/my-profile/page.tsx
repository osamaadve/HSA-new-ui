/**
 * Customer Profile Page - DARK MODE COMPATIBLE
 * 
 * Uses theme-aware colors for proper dark mode support
 */

'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/app/providers'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { useToast } from '@/components/ui/use-toast'
import { User, Mail, Phone, Shield, Check, Ticket, MapPin } from 'lucide-react'
import { CustomerDistrictSelect } from '@/components/customer/district-select'
import { useRouter } from 'next/navigation'

interface TicketStats {
    total: number
    open: number
    closed: number
}

export default function CustomerProfilePage() {
    const router = useRouter()
    const { user } = useAuth()
    const { toast } = useToast()

    const [formData, setFormData] = useState({
        name: '',
        phone: '',
        district_id: null as string | null,
    })
    const [districtName, setDistrictName] = useState<string | null>(null)
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [hasChanges, setHasChanges] = useState(false)
    const [originalData, setOriginalData] = useState({ name: '', phone: '', district_id: null as string | null })
    const [ticketStats, setTicketStats] = useState<TicketStats>({ total: 0, open: 0, closed: 0 })

    useEffect(() => {
        loadProfile()
        loadTicketStats()
    }, [])

    useEffect(() => {
        setHasChanges(
            formData.name !== originalData.name ||
            formData.phone !== originalData.phone ||
            formData.district_id !== originalData.district_id
        )
    }, [formData, originalData])

    const loadProfile = async () => {
        try {
            setLoading(true)
            const response = await fetch('/api/customer/profile')

            if (!response.ok) throw new Error('Failed to load profile')

            const data = await response.json()
            const profile = {
                name: data.data.name || '',
                phone: data.data.phone || '',
                district_id: data.data.district_id || null,
            }
            setFormData(profile)
            setOriginalData(profile)
            setDistrictName(data.data.district_name || null)
        } catch (error) {
            console.error('Error loading profile:', error)
        } finally {
            setLoading(false)
        }
    }

    const loadTicketStats = async () => {
        try {
            const response = await fetch('/api/customer/tickets')
            if (!response.ok) return

            const data = await response.json()
            const tickets = data.data || []

            setTicketStats({
                total: tickets.length,
                open: tickets.filter((t: { status: string }) => ['open', 'in_progress', 'pending'].includes(t.status)).length,
                closed: tickets.filter((t: { status: string }) => ['closed', 'resolved'].includes(t.status)).length,
            })
        } catch (error) {
            console.error('Error loading ticket stats:', error)
        }
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()

        if (!hasChanges) return

        try {
            setSaving(true)

            const response = await fetch('/api/customer/profile', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            })

            if (!response.ok) throw new Error('Failed to update profile')

            setOriginalData(formData)
            toast({
                title: 'تم الحفظ',
                description: 'تم تحديث الملف الشخصي بنجاح',
            })
        } catch (error) {
            toast({
                title: 'فشل الحفظ',
                description: 'حدث خطأ أثناء الحفظ',
                variant: 'destructive',
            })
        } finally {
            setSaving(false)
        }
    }

    const getInitials = (name: string) => {
        return name
            .split(' ')
            .map(n => n[0])
            .join('')
            .toUpperCase()
            .slice(0, 2)
    }

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    return (
        <div className="max-w-lg mx-auto px-4 py-4 space-y-4">
            {/* Profile Header */}
            <div className="text-center pb-4 border-b border-border">
                <Avatar className="h-20 w-20 mx-auto mb-3">
                    <AvatarImage src={user?.avatar_url} />
                    <AvatarFallback className="bg-primary text-primary-foreground text-xl">
                        {formData.name ? getInitials(formData.name) : <User className="h-8 w-8" />}
                    </AvatarFallback>
                </Avatar>
                <h1 className="text-lg font-bold text-foreground">{formData.name || 'المستخدم'}</h1>
                <p className="text-sm text-muted-foreground">{user?.email}</p>
                <div className="flex justify-center gap-1 mt-2">
                    <span className="inline-flex items-center gap-1 bg-muted text-muted-foreground text-xs px-2 py-1 rounded-full">
                        <Shield className="h-3 w-3" />
                        عميل
                    </span>
                </div>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-3 gap-2">
                <button
                    onClick={() => router.push('/my-tickets')}
                    className="bg-muted hover:bg-muted/80 rounded-lg p-3 text-center transition-colors"
                >
                    <div className="text-xl font-bold text-foreground">{ticketStats.total}</div>
                    <div className="text-xs text-muted-foreground">إجمالي التذاكر</div>
                </button>
                <button
                    onClick={() => router.push('/my-tickets?status=open')}
                    className="bg-blue-500/10 dark:bg-blue-500/20 hover:bg-blue-500/20 dark:hover:bg-blue-500/30 rounded-lg p-3 text-center transition-colors"
                >
                    <div className="text-xl font-bold text-blue-600 dark:text-blue-400">{ticketStats.open}</div>
                    <div className="text-xs text-muted-foreground">مفتوحة</div>
                </button>
                <button
                    onClick={() => router.push('/my-tickets?status=closed')}
                    className="bg-green-500/10 dark:bg-green-500/20 hover:bg-green-500/20 dark:hover:bg-green-500/30 rounded-lg p-3 text-center transition-colors"
                >
                    <div className="text-xl font-bold text-green-600 dark:text-green-400">{ticketStats.closed}</div>
                    <div className="text-xs text-muted-foreground">مغلقة</div>
                </button>
            </div>

            {/* Edit Form */}
            <Card>
                <CardHeader className="pb-2 pt-4 px-4">
                    <CardTitle className="text-sm font-semibold">المعلومات الشخصية</CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                    <form onSubmit={handleSubmit} className="space-y-4">
                        {/* Name */}
                        <div className="space-y-1.5">
                            <Label htmlFor="name" className="text-sm flex items-center gap-1">
                                <User className="h-3.5 w-3.5" />
                                الاسم الكامل
                            </Label>
                            <Input
                                id="name"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                placeholder="أدخل اسمك الكامل"
                                className="h-9 text-sm"
                            />
                        </div>

                        {/* Email (Read-only) */}
                        <div className="space-y-1.5">
                            <Label htmlFor="email" className="text-sm flex items-center gap-1">
                                <Mail className="h-3.5 w-3.5" />
                                البريد الإلكتروني
                            </Label>
                            <Input
                                id="email"
                                value={user?.email || ''}
                                disabled
                                className="h-9 text-sm bg-muted"
                            />
                            <p className="text-[10px] text-muted-foreground">لا يمكن تغيير البريد الإلكتروني</p>
                        </div>

                        {/* Phone */}
                        <div className="space-y-1.5">
                            <Label htmlFor="phone" className="text-sm flex items-center gap-1">
                                <Phone className="h-3.5 w-3.5" />
                                رقم الهاتف
                            </Label>
                            <Input
                                id="phone"
                                type="tel"
                                value={formData.phone}
                                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                placeholder="+966 50 123 4567"
                                dir="ltr"
                                className="h-9 text-sm"
                            />
                        </div>

                        {/* District - Civil Services Feature */}
                        <div className="space-y-1.5">
                            <Label className="text-sm flex items-center gap-1">
                                <MapPin className="h-3.5 w-3.5" />
                                المديرية
                            </Label>
                            <CustomerDistrictSelect
                                value={formData.district_id}
                                onValueChange={(value) => setFormData({ ...formData, district_id: value })}
                            />
                            {districtName && formData.district_id === originalData.district_id && (
                                <p className="text-[10px] text-muted-foreground">
                                    المديرية الحالية: {districtName}
                                </p>
                            )}
                        </div>

                        {/* Save Button */}
                        <Button
                            type="submit"
                            disabled={saving || !hasChanges}
                            className="w-full h-9"
                        >
                            {saving ? (
                                'جارٍ الحفظ...'
                            ) : hasChanges ? (
                                <>
                                    <Check className="ml-1 h-3.5 w-3.5" />
                                    حفظ التغييرات
                                </>
                            ) : (
                                'لا توجد تغييرات'
                            )}
                        </Button>
                    </form>
                </CardContent>
            </Card>

            {/* Quick Actions */}
            <Card>
                <CardContent className="p-4">
                    <h3 className="text-sm font-semibold mb-3 text-foreground">إجراءات سريعة</h3>
                    <div className="space-y-2">
                        <Button
                            variant="outline"
                            className="w-full h-9 justify-start text-sm"
                            onClick={() => router.push('/my-tickets/new')}
                        >
                            <Ticket className="ml-2 h-4 w-4" />
                            إنشاء تذكرة جديدة
                        </Button>
                        <Button
                            variant="outline"
                            className="w-full h-9 justify-start text-sm"
                            onClick={() => router.push('/my-tickets')}
                        >
                            <Ticket className="ml-2 h-4 w-4" />
                            عرض جميع التذاكر
                        </Button>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
