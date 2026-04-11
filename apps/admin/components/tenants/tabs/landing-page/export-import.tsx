'use client'

import { useState, useRef } from 'react'
import { Download, Upload, Copy, Loader2, FileJson, ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useToast } from '@/components/ui/use-toast'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface ExportImportProps {
    configId?: string
    tenantId: string
    onImport: () => void
}

export function ExportImport({ configId, tenantId, onImport }: ExportImportProps) {
    const { toast } = useToast()
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [isExporting, setIsExporting] = useState(false)
    const [isImporting, setIsImporting] = useState(false)
    const [isDuplicating, setIsDuplicating] = useState(false)
    const [showDuplicateDialog, setShowDuplicateDialog] = useState(false)
    const [duplicateName, setDuplicateName] = useState('')

    const handleExport = async () => {
        if (!configId) {
            toast({
                title: 'خطأ',
                description: 'لا توجد صفحة للتصدير',
                variant: 'destructive',
            })
            return
        }

        setIsExporting(true)
        try {
            const res = await fetch(`/api/admin/tenants/${tenantId}/landing-page/export`)
            
            if (!res.ok) throw new Error('Failed to export')

            const data = await res.json()
            
            // Create and download JSON file
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = `landing-page-${tenantId}-${new Date().toISOString().split('T')[0]}.json`
            document.body.appendChild(a)
            a.click()
            document.body.removeChild(a)
            URL.revokeObjectURL(url)

            toast({
                title: 'نجاح',
                description: 'تم تصدير الصفحة بنجاح',
            })
        } catch (error) {
            console.error('Error exporting:', error)
            toast({
                title: 'خطأ',
                description: 'فشل في تصدير الصفحة',
                variant: 'destructive',
            })
        } finally {
            setIsExporting(false)
        }
    }

    const handleImportClick = () => {
        fileInputRef.current?.click()
    }

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (!file) return

        // Validate file type
        if (!file.name.endsWith('.json')) {
            toast({
                title: 'خطأ',
                description: 'يجب اختيار ملف JSON',
                variant: 'destructive',
            })
            return
        }

        // Validate file size (max 5MB) (§12.19)
        const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5MB
        if (file.size > MAX_FILE_SIZE) {
            toast({
                title: 'خطأ',
                description: 'حجم الملف كبير جداً. الحد الأقصى 5 ميجابايت.',
                variant: 'destructive',
            })
            return
        }

        setIsImporting(true)
        try {
            const text = await file.text()
            const importData = JSON.parse(text)

            // Validate import structure
            if (!importData.config || !importData.sections) {
                throw new Error('Invalid import format')
            }

            const res = await fetch(`/api/admin/tenants/${tenantId}/landing-page/import`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(importData),
            })

            if (!res.ok) throw new Error('Failed to import')

            toast({
                title: 'نجاح',
                description: 'تم استيراد الصفحة بنجاح',
            })
            onImport()
        } catch (error) {
            console.error('Error importing:', error)
            toast({
                title: 'خطأ',
                description: error instanceof SyntaxError 
                    ? 'الملف غير صالح - تأكد من أنه ملف JSON صحيح'
                    : 'فشل في استيراد الصفحة',
                variant: 'destructive',
            })
        } finally {
            setIsImporting(false)
            // Reset file input
            if (fileInputRef.current) {
                fileInputRef.current.value = ''
            }
        }
    }

    const handleDuplicate = async () => {
        if (!configId) {
            toast({
                title: 'خطأ',
                description: 'لا توجد صفحة للنسخ',
                variant: 'destructive',
            })
            return
        }

        setIsDuplicating(true)
        try {
            const res = await fetch(`/api/admin/tenants/${tenantId}/landing-page/duplicate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: duplicateName || 'نسخة' }),
            })

            if (!res.ok) throw new Error('Failed to duplicate')

            toast({
                title: 'نجاح',
                description: 'تم نسخ الصفحة بنجاح',
            })
            setShowDuplicateDialog(false)
            setDuplicateName('')
            onImport() // Refresh to show new page
        } catch (error) {
            console.error('Error duplicating:', error)
            toast({
                title: 'خطأ',
                description: 'فشل في نسخ الصفحة',
                variant: 'destructive',
            })
        } finally {
            setIsDuplicating(false)
        }
    }

    return (
        <>
            <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                accept=".json"
                onChange={handleFileChange}
            />

            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm">
                        <FileJson className="h-4 w-4 ms-2" />
                        أدوات
                        <ChevronDown className="h-3 w-3 me-2" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem onClick={handleExport} disabled={isExporting || !configId}>
                        {isExporting ? (
                            <Loader2 className="h-4 w-4 ms-2 animate-spin" />
                        ) : (
                            <Download className="h-4 w-4 ms-2" />
                        )}
                        تصدير كـ JSON
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleImportClick} disabled={isImporting}>
                        {isImporting ? (
                            <Loader2 className="h-4 w-4 ms-2 animate-spin" />
                        ) : (
                            <Upload className="h-4 w-4 ms-2" />
                        )}
                        استيراد من JSON
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem 
                        onClick={() => setShowDuplicateDialog(true)} 
                        disabled={!configId}
                    >
                        <Copy className="h-4 w-4 ms-2" />
                        نسخ الصفحة
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            {/* Duplicate Dialog */}
            <Dialog open={showDuplicateDialog} onOpenChange={setShowDuplicateDialog}>
                <DialogContent dir="rtl">
                    <DialogHeader>
                        <DialogTitle>نسخ الصفحة</DialogTitle>
                        <DialogDescription>
                            إنشاء نسخة جديدة من الموقع الإلكتروني الحالية
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <Label htmlFor="duplicate-name">اسم النسخة</Label>
                            <Input
                                id="duplicate-name"
                                placeholder="نسخة"
                                value={duplicateName}
                                onChange={(e) => setDuplicateName(e.target.value)}
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setShowDuplicateDialog(false)}>
                            إلغاء
                        </Button>
                        <Button onClick={handleDuplicate} disabled={isDuplicating}>
                            {isDuplicating && <Loader2 className="h-4 w-4 ms-2 animate-spin" />}
                            نسخ
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
