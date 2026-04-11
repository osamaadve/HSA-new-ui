'use client'

import { useState, useEffect } from 'react'
import { Globe, CheckCircle2, XCircle, Clock, Shield, Copy, RefreshCw, Trash2, Loader2, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useToast } from '@/components/ui/use-toast'
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

interface CustomDomainSettingsProps {
    tenantId: string
}

interface DomainStatus {
    domain: string | null
    verified: boolean
    verification_token: string | null
    verified_at: string | null
    ssl_status: string | null
    dns_status: string | null
    dns_instructions: {
        cname_record: { type: string; name: string; value: string }
        txt_record: { type: string; name: string; value: string }
    } | null
}

export function CustomDomainSettings({ tenantId }: CustomDomainSettingsProps) {
    const { toast } = useToast()
    const [domainInput, setDomainInput] = useState('')
    const [status, setStatus] = useState<DomainStatus | null>(null)
    const [isLoading, setIsLoading] = useState(true)
    const [isSaving, setIsSaving] = useState(false)
    const [isVerifying, setIsVerifying] = useState(false)
    const [isRemoving, setIsRemoving] = useState(false)

    // Fetch current domain status
    useEffect(() => {
        fetchStatus()
    }, [tenantId])

    const fetchStatus = async () => {
        setIsLoading(true)
        try {
            const res = await fetch(`/api/admin/tenants/${tenantId}/custom-domain`)
            if (res.ok) {
                const data = await res.json()
                setStatus(data)
                if (data.domain) setDomainInput(data.domain)
            }
        } catch (err) {
            console.error('Error fetching domain status:', err)
        } finally {
            setIsLoading(false)
        }
    }

    const handleAddDomain = async () => {
        if (!domainInput.trim()) return

        setIsSaving(true)
        try {
            const res = await fetch(`/api/admin/tenants/${tenantId}/custom-domain`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ domain: domainInput.trim() }),
            })

            const data = await res.json()

            if (!res.ok) {
                toast({ title: 'خطأ', description: data.error || 'فشل في إضافة النطاق', variant: 'destructive' })
                return
            }

            toast({ title: 'تم بنجاح', description: 'تم إضافة النطاق. قم بإعداد سجلات DNS الآن.' })
            await fetchStatus()
        } catch (err) {
            console.error('Error adding domain:', err)
            toast({ title: 'خطأ', description: 'فشل في الاتصال بالخادم', variant: 'destructive' })
        } finally {
            setIsSaving(false)
        }
    }

    const handleVerify = async () => {
        setIsVerifying(true)
        try {
            const res = await fetch(`/api/admin/tenants/${tenantId}/custom-domain/verify`, {
                method: 'POST',
            })

            const data = await res.json()

            if (data.verified) {
                toast({ title: 'تم التحقق', description: 'تم التحقق من النطاق بنجاح! النطاق جاهز للاستخدام.' })
            } else {
                const errorMsg = data.checks?.errors?.join('\n') || 'لم يتم التحقق من سجلات DNS بعد. تأكد من إعداد السجلات وانتظر حتى يتم نشرها.'
                toast({ title: 'فشل التحقق', description: errorMsg, variant: 'destructive' })
            }

            await fetchStatus()
        } catch (err) {
            console.error('Error verifying domain:', err)
            toast({ title: 'خطأ', description: 'فشل في التحقق', variant: 'destructive' })
        } finally {
            setIsVerifying(false)
        }
    }

    const handleRemove = async () => {
        setIsRemoving(true)
        try {
            const res = await fetch(`/api/admin/tenants/${tenantId}/custom-domain`, {
                method: 'DELETE',
            })

            if (res.ok) {
                toast({ title: 'تم الحذف', description: 'تم إزالة النطاق المخصص' })
                setDomainInput('')
                setStatus(null)
                await fetchStatus()
            } else {
                toast({ title: 'خطأ', description: 'فشل في إزالة النطاق', variant: 'destructive' })
            }
        } catch (err) {
            console.error('Error removing domain:', err)
            toast({ title: 'خطأ', description: 'فشل في الاتصال بالخادم', variant: 'destructive' })
        } finally {
            setIsRemoving(false)
        }
    }

    const copyToClipboard = (text: string, label: string) => {
        navigator.clipboard.writeText(text)
        toast({ title: 'تم النسخ', description: `تم نسخ ${label}` })
    }

    const getStatusBadge = (statusValue: string | null, type: 'dns' | 'ssl') => {
        const labels: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
            verified: { label: 'تم التحقق', icon: <CheckCircle2 className="h-4 w-4" />, color: 'text-success bg-success/10' },
            active: { label: 'نشط', icon: <Shield className="h-4 w-4" />, color: 'text-success bg-success/10' },
            pending: { label: 'قيد الانتظار', icon: <Clock className="h-4 w-4" />, color: 'text-warning bg-warning/10' },
            failed: { label: 'فشل', icon: <XCircle className="h-4 w-4" />, color: 'text-destructive bg-destructive/10' },
            expired: { label: 'منتهي', icon: <XCircle className="h-4 w-4" />, color: 'text-destructive bg-destructive/10' },
            error: { label: 'خطأ', icon: <XCircle className="h-4 w-4" />, color: 'text-destructive bg-destructive/10' },
        }

        const info = labels[statusValue || 'pending'] || labels.pending
        return (
            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${info.color}`}>
                {info.icon}
                {type === 'dns' ? 'DNS' : 'SSL'}: {info.label}
            </span>
        )
    }

    if (isLoading) {
        return (
            <Card>
                <CardContent className="flex items-center justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </CardContent>
            </Card>
        )
    }

    const hasDomain = status?.domain

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Globe className="h-5 w-5" />
                    نطاق مخصص
                </CardTitle>
                <CardDescription>
                    اربط نطاقك الخاص بالموقع الإلكتروني لتظهر بعنوان احترافي
                </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
                {/* Domain Input */}
                {!hasDomain && (
                    <div className="space-y-3">
                        <Label>عنوان النطاق</Label>
                        <div className="flex gap-2">
                            <Input
                                value={domainInput}
                                onChange={(e) => setDomainInput(e.target.value)}
                                placeholder="www.example.com"
                                dir="ltr"
                                className="font-mono"
                            />
                            <Button onClick={handleAddDomain} disabled={isSaving || !domainInput.trim()}>
                                {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'إضافة'}
                            </Button>
                        </div>
                        <p className="text-sm text-muted-foreground">
                            أدخل النطاق بدون http:// أو https://. مثال: www.mysite.com
                        </p>
                    </div>
                )}

                {/* Domain Status & Actions */}
                {hasDomain && (
                    <>
                        {/* Current Domain */}
                        <div className="flex items-center justify-between p-4 rounded-lg border bg-muted/30">
                            <div className="flex items-center gap-3">
                                <Globe className="h-5 w-5 text-primary" />
                                <div>
                                    <p className="font-mono font-medium" dir="ltr">{status.domain}</p>
                                    <div className="flex items-center gap-2 mt-1">
                                        {getStatusBadge(status.dns_status, 'dns')}
                                        {getStatusBadge(status.ssl_status, 'ssl')}
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={handleVerify}
                                    disabled={isVerifying}
                                >
                                    {isVerifying ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <RefreshCw className="h-4 w-4" />
                                    )}
                                    <span className="me-1">تحقق</span>
                                </Button>

                                {status.verified && (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        asChild
                                    >
                                        <a href={`https://${status.domain}`} target="_blank" rel="noopener noreferrer">
                                            <ExternalLink className="h-4 w-4 ms-1" />
                                            زيارة
                                        </a>
                                    </Button>
                                )}

                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="destructive" size="sm" disabled={isRemoving}>
                                            {isRemoving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                                        </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                        <AlertDialogHeader>
                                            <AlertDialogTitle>إزالة النطاق المخصص؟</AlertDialogTitle>
                                            <AlertDialogDescription>
                                                سيتم إزالة النطاق {status.domain} من هذا المستأجر. ستحتاج إلى إعادة إعدادات DNS إذا أردت إضافته مرة أخرى. قد يؤثر هذا على ترتيب محركات البحث (SEO).
                                            </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                            <AlertDialogCancel>إلغاء</AlertDialogCancel>
                                            <AlertDialogAction onClick={handleRemove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                                                إزالة النطاق
                                            </AlertDialogAction>
                                        </AlertDialogFooter>
                                    </AlertDialogContent>
                                </AlertDialog>
                            </div>
                        </div>

                        {/* DNS Instructions */}
                        {!status.verified && status.dns_instructions && (
                            <div className="space-y-4 p-4 rounded-lg border border-warning/30 bg-warning/10">
                                <h4 className="font-semibold text-warning flex items-center gap-2">
                                    <Clock className="h-4 w-4" />
                                    إعداد DNS مطلوب
                                </h4>
                                <p className="text-sm text-warning">
                                    أضف السجلات التالية في لوحة تحكم النطاق الخاص بك (مثل GoDaddy، Namecheap، Cloudflare):
                                </p>

                                {/* CNAME Record */}
                                <div className="bg-card text-card-foreground rounded-md p-3 border border-warning/30">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-xs font-semibold text-warning uppercase">سجل CNAME</span>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => copyToClipboard(status.dns_instructions!.cname_record.value, 'قيمة CNAME')}
                                            className="h-7 text-xs"
                                        >
                                            <Copy className="h-3 w-3 ms-1" /> نسخ
                                        </Button>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 text-sm font-mono" dir="ltr">
                                        <div>
                                            <span className="text-xs text-muted-foreground block">Type</span>
                                            CNAME
                                        </div>
                                        <div>
                                            <span className="text-xs text-muted-foreground block">Name</span>
                                            {status.dns_instructions.cname_record.name}
                                        </div>
                                        <div>
                                            <span className="text-xs text-muted-foreground block">Value</span>
                                            {status.dns_instructions.cname_record.value}
                                        </div>
                                    </div>
                                </div>

                                {/* TXT Record */}
                                <div className="bg-card text-card-foreground rounded-md p-3 border border-warning/30">
                                    <div className="flex items-center justify-between mb-2">
                                        <span className="text-xs font-semibold text-warning uppercase">سجل TXT (اختياري - للتحقق)</span>
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            onClick={() => copyToClipboard(status.dns_instructions!.txt_record.value, 'قيمة TXT')}
                                            className="h-7 text-xs"
                                        >
                                            <Copy className="h-3 w-3 ms-1" /> نسخ
                                        </Button>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 text-sm font-mono" dir="ltr">
                                        <div>
                                            <span className="text-xs text-muted-foreground block">Type</span>
                                            TXT
                                        </div>
                                        <div>
                                            <span className="text-xs text-muted-foreground block">Name</span>
                                            {status.dns_instructions.txt_record.name}
                                        </div>
                                        <div className="truncate">
                                            <span className="text-xs text-muted-foreground block">Value</span>
                                            <span title={status.dns_instructions.txt_record.value}>
                                                {status.dns_instructions.txt_record.value.slice(0, 20)}...
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <p className="text-xs text-warning">
                                    قد يستغرق نشر سجلات DNS من دقائق إلى 48 ساعة. بعد إضافة السجلات، اضغط &quot;تحقق&quot; للتأكد.
                                </p>
                            </div>
                        )}

                        {/* Verified Success */}
                        {status.verified && (
                            <div className="p-4 rounded-lg border border-success/30 bg-success/10">
                                <div className="flex items-center gap-2 text-success">
                                    <CheckCircle2 className="h-5 w-5" />
                                    <span className="font-semibold">النطاق مفعّل وجاهز!</span>
                                </div>
                                <p className="text-sm text-success mt-1">
                                    يمكن للزوار الوصول إلى صفحتك المقصودة عبر{' '}
                                    <a
                                        href={`https://${status.domain}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="font-mono underline"
                                        dir="ltr"
                                    >
                                        https://{status.domain}
                                    </a>
                                </p>
                                {status.verified_at && (
                                    <p className="text-xs text-success mt-1">
                                        تم التحقق في: {new Date(status.verified_at).toLocaleDateString('ar-SA')}
                                    </p>
                                )}
                            </div>
                        )}
                    </>
                )}
            </CardContent>
        </Card>
    )
}
