/**
 * Customer Profile Page
 * 
 * View and edit customer profile information.
 * Email is read-only, but name, phone, and avatar can be updated.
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
import { User } from 'lucide-react'

export default function CustomerProfilePage() {
    const { user } = useAuth()
    const { toast } = useToast()

    const [formData, setFormData] = useState({
        name: '',
        phone: '',
    })
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)

    useEffect(() => {
        loadProfile()
    }, [])

    const loadProfile = async () => {
        try {
            setLoading(true)
            const response = await fetch('/api/customer/profile')

            if (!response.ok) throw new Error('Failed to load profile')

            const data = await response.json()
            setFormData({
                name: data.data.name || '',
                phone: data.data.phone || '',
            })
        } catch (error) {
            console.error('Error loading profile:', error)
        } finally {
            setLoading(false)
        }
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()

        try {
            setSaving(true)

            const response = await fetch('/api/customer/profile', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            })

            if (!response.ok) {
                throw new Error('Failed to update profile')
            }

            toast({
                title: 'تم تحديث الملف الشخصي',
                description: 'تم حفظ التغييرات بنجاح',
            })
        } catch (error) {
            toast({
                title: 'فشل في تحديث الملف الشخصي',
                description: 'حدث خطأ أثناء حفظ التغييرات',
                variant: 'destructive',
            })
        } finally {
            setSaving(false)
        }
    }

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    return (
        <div className="mx-auto max-w-2xl space-y-6">
            <div>
                <h1 className="text-3xl font-bold">الملف الشخصي</h1>
                <p className="text-muted-foreground">إدارة معلومات حسابك</p>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle>المعلومات الشخصية</CardTitle>
                </CardHeader>
                <CardContent>
                    <form onSubmit={handleSubmit} className="space-y-6">
                        {/* Avatar */}
                        <div className="flex items-center gap-4">
                            <Avatar className="h-20 w-20">
                                <AvatarImage src={user?.avatar_url} />
                                <AvatarFallback>
                                    <User className="h-10 w-10" />
                                </AvatarFallback>
                            </Avatar>
                            <div>
                                <p className="font-medium">{formData.name || 'المستخدم'}</p>
                                <p className="text-sm text-muted-foreground">{user?.email}</p>
                            </div>
                        </div>

                        {/* Name */}
                        <div className="space-y-2">
                            <Label htmlFor="name">الاسم الكامل</Label>
                            <Input
                                id="name"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                placeholder="أدخل اسمك الكامل"
                            />
                        </div>

                        {/* Email (Read-only) */}
                        <div className="space-y-2">
                            <Label htmlFor="email">البريد الإلكتروني</Label>
                            <Input
                                id="email"
                                value={user?.email || ''}
                                disabled
                                className="bg-muted"
                            />
                            <p className="text-xs text-muted-foreground">
                                لا يمكن تغيير البريد الإلكتروني
                            </p>
                        </div>

                        {/* Phone */}
                        <div className="space-y-2">
                            <Label htmlFor="phone">رقم الهاتف</Label>
                            <Input
                                id="phone"
                                type="tel"
                                value={formData.phone}
                                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                placeholder="+966 50 123 4567"
                                dir="ltr"
                            />
                        </div>

                        {/* Role Badge */}
                        <div className="space-y-2">
                            <Label>الدور</Label>
                            <div className="flex items-center gap-2">
                                <div className="rounded-md bg-gray-100 px-3 py-2 text-sm font-medium text-gray-700">
                                    عميل
                                </div>
                            </div>
                        </div>

                        {/* Actions */}
                        <div className="flex justify-end">
                            <Button type="submit" disabled={saving}>
                                {saving ? 'جارٍ الحفظ...' : 'حفظ التغييرات'}
                            </Button>
                        </div>
                    </form>
                </CardContent>
            </Card>
        </div>
    )
}
