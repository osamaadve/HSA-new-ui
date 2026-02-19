'use client'

import { useState, useEffect } from 'react'
import { History, Save, RotateCcw, Trash2, Clock, Loader2, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { useToast } from '@/components/ui/use-toast'
import { ScrollArea } from '@/components/ui/scroll-area'

interface Version {
    id: string
    version_number: number
    name: string
    description?: string
    created_at: string
    created_by?: string
}

interface VersionHistoryProps {
    configId?: string
    tenantId: string
    currentConfig: Record<string, unknown> | null
    currentSections: Record<string, unknown>[]
    onRestore: () => void
}

export function VersionHistory({
    configId,
    tenantId,
    currentConfig,
    currentSections,
    onRestore,
}: VersionHistoryProps) {
    const { toast } = useToast()
    const [versions, setVersions] = useState<Version[]>([])
    const [isLoading, setIsLoading] = useState(false)
    const [isSaving, setIsSaving] = useState(false)
    const [showSaveDialog, setShowSaveDialog] = useState(false)
    const [showRestoreAlert, setShowRestoreAlert] = useState(false)
    const [selectedVersion, setSelectedVersion] = useState<Version | null>(null)
    const [versionName, setVersionName] = useState('')
    const [versionDescription, setVersionDescription] = useState('')

    // Fetch versions on mount
    useEffect(() => {
        if (configId) {
            fetchVersions()
        }
    }, [configId])

    const fetchVersions = async () => {
        if (!configId) return
        
        setIsLoading(true)
        try {
            const res = await fetch(`/api/admin/tenants/${tenantId}/landing-page/versions`)
            if (res.ok) {
                const data = await res.json()
                setVersions(data.versions || [])
            }
        } catch (error) {
            console.error('Error fetching versions:', error)
        } finally {
            setIsLoading(false)
        }
    }

    const handleSaveVersion = async () => {
        if (!configId || !currentConfig) {
            toast({
                title: 'خطأ',
                description: 'يجب حفظ الإعدادات أولاً قبل إنشاء نسخة',
                variant: 'destructive',
            })
            return
        }

        setIsSaving(true)
        try {
            const res = await fetch(`/api/admin/tenants/${tenantId}/landing-page/versions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: versionName || `نسخة ${versions.length + 1}`,
                    description: versionDescription,
                    config: currentConfig,
                    sections: currentSections,
                }),
            })

            if (!res.ok) throw new Error('Failed to save version')

            toast({
                title: 'نجاح',
                description: 'تم حفظ النسخة بنجاح',
            })
            
            setShowSaveDialog(false)
            setVersionName('')
            setVersionDescription('')
            fetchVersions()
        } catch (error) {
            console.error('Error saving version:', error)
            toast({
                title: 'خطأ',
                description: 'فشل في حفظ النسخة',
                variant: 'destructive',
            })
        } finally {
            setIsSaving(false)
        }
    }

    const handleRestoreVersion = async () => {
        if (!selectedVersion || !configId) return

        setIsLoading(true)
        try {
            const res = await fetch(
                `/api/admin/tenants/${tenantId}/landing-page/versions/${selectedVersion.id}/restore`,
                { method: 'POST' }
            )

            if (!res.ok) throw new Error('Failed to restore version')

            toast({
                title: 'نجاح',
                description: `تم استعادة "${selectedVersion.name}" بنجاح`,
            })
            
            setShowRestoreAlert(false)
            setSelectedVersion(null)
            onRestore()
        } catch (error) {
            console.error('Error restoring version:', error)
            toast({
                title: 'خطأ',
                description: 'فشل في استعادة النسخة',
                variant: 'destructive',
            })
        } finally {
            setIsLoading(false)
        }
    }

    const handleDeleteVersion = async (version: Version) => {
        if (!confirm(`هل أنت متأكد من حذف "${version.name}"؟`)) return

        try {
            const res = await fetch(
                `/api/admin/tenants/${tenantId}/landing-page/versions/${version.id}`,
                { method: 'DELETE' }
            )

            if (!res.ok) throw new Error('Failed to delete version')

            toast({
                title: 'نجاح',
                description: 'تم حذف النسخة',
            })
            fetchVersions()
        } catch (error) {
            console.error('Error deleting version:', error)
            toast({
                title: 'خطأ',
                description: 'فشل في حذف النسخة',
                variant: 'destructive',
            })
        }
    }

    const formatDate = (dateString: string) => {
        return new Date(dateString).toLocaleDateString('ar', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        })
    }

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm">
                        <History className="h-4 w-4 ml-2" />
                        السجل
                        <ChevronDown className="h-3 w-3 mr-2" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuItem onClick={() => setShowSaveDialog(true)}>
                        <Save className="h-4 w-4 ml-2" />
                        حفظ نسخة جديدة
                    </DropdownMenuItem>
                    <Dialog>
                        <DialogTrigger asChild>
                            <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                                <Clock className="h-4 w-4 ml-2" />
                                عرض السجل ({versions.length})
                            </DropdownMenuItem>
                        </DialogTrigger>
                        <DialogContent className="max-w-2xl" dir="rtl">
                            <DialogHeader>
                                <DialogTitle>سجل النسخ</DialogTitle>
                                <DialogDescription>
                                    عرض واستعادة النسخ السابقة من الصفحة المقصودة
                                </DialogDescription>
                            </DialogHeader>
                            
                            {isLoading ? (
                                <div className="flex items-center justify-center py-8">
                                    <Loader2 className="h-6 w-6 animate-spin" />
                                </div>
                            ) : versions.length === 0 ? (
                                <div className="text-center py-8 text-muted-foreground">
                                    <History className="h-12 w-12 mx-auto mb-4 opacity-20" />
                                    <p>لا توجد نسخ محفوظة</p>
                                    <p className="text-sm mt-1">
                                        احفظ نسخة من التصميم الحالي للرجوع إليها لاحقاً
                                    </p>
                                </div>
                            ) : (
                                <ScrollArea className="h-[400px] pr-4">
                                    <div className="space-y-3">
                                        {versions.map((version) => (
                                            <Card key={version.id} className="p-4">
                                                <div className="flex items-start justify-between">
                                                    <div className="flex-1">
                                                        <div className="flex items-center gap-2">
                                                            <span className="font-medium">
                                                                {version.name}
                                                            </span>
                                                            <span className="text-xs bg-muted px-2 py-0.5 rounded">
                                                                v{version.version_number}
                                                            </span>
                                                        </div>
                                                        {version.description && (
                                                            <p className="text-sm text-muted-foreground mt-1">
                                                                {version.description}
                                                            </p>
                                                        )}
                                                        <p className="text-xs text-muted-foreground mt-2">
                                                            {formatDate(version.created_at)}
                                                        </p>
                                                    </div>
                                                    <div className="flex gap-1">
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => {
                                                                setSelectedVersion(version)
                                                                setShowRestoreAlert(true)
                                                            }}
                                                        >
                                                            <RotateCcw className="h-4 w-4" />
                                                        </Button>
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => handleDeleteVersion(version)}
                                                        >
                                                            <Trash2 className="h-4 w-4 text-destructive" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            </Card>
                                        ))}
                                    </div>
                                </ScrollArea>
                            )}
                        </DialogContent>
                    </Dialog>
                </DropdownMenuContent>
            </DropdownMenu>

            {/* Save Version Dialog */}
            <Dialog open={showSaveDialog} onOpenChange={setShowSaveDialog}>
                <DialogContent dir="rtl">
                    <DialogHeader>
                        <DialogTitle>حفظ نسخة جديدة</DialogTitle>
                        <DialogDescription>
                            احفظ نسخة من التصميم الحالي للرجوع إليها لاحقاً
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <Label htmlFor="version-name">اسم النسخة</Label>
                            <Input
                                id="version-name"
                                placeholder={`نسخة ${versions.length + 1}`}
                                value={versionName}
                                onChange={(e) => setVersionName(e.target.value)}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="version-desc">وصف (اختياري)</Label>
                            <Textarea
                                id="version-desc"
                                placeholder="وصف التغييرات في هذه النسخة..."
                                value={versionDescription}
                                onChange={(e) => setVersionDescription(e.target.value)}
                                rows={3}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setShowSaveDialog(false)}>
                            إلغاء
                        </Button>
                        <Button onClick={handleSaveVersion} disabled={isSaving}>
                            {isSaving && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
                            حفظ النسخة
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Restore Confirmation Alert */}
            <AlertDialog open={showRestoreAlert} onOpenChange={setShowRestoreAlert}>
                <AlertDialogContent dir="rtl">
                    <AlertDialogHeader>
                        <AlertDialogTitle>استعادة النسخة</AlertDialogTitle>
                        <AlertDialogDescription>
                            هل أنت متأكد من استعادة "{selectedVersion?.name}"؟
                            سيتم استبدال الإعدادات الحالية بإعدادات هذه النسخة.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>إلغاء</AlertDialogCancel>
                        <AlertDialogAction onClick={handleRestoreVersion}>
                            {isLoading && <Loader2 className="h-4 w-4 ml-2 animate-spin" />}
                            استعادة
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}
