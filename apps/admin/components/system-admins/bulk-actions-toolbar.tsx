"use client"

import { useState } from "react"
import { Loader2, CheckCircle, Ban, Trash2, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
    Modal,
    ModalContent,
    ModalDescription,
    ModalFooter,
    ModalHeader,
    ModalTitle,
} from "@/components/ui/modal"
import { useToast } from "@/components/ui/use-toast"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"

interface BulkActionsToolbarProps {
    selectedIds: string[]
    onClearSelection: () => void
    onActionComplete: () => void
}

export function BulkActionsToolbar({
    selectedIds,
    onClearSelection,
    onActionComplete
}: BulkActionsToolbarProps) {
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const [loading, setLoading] = useState(false)
    const [confirmAction, setConfirmAction] = useState<'activate' | 'suspend' | 'delete' | null>(null)
    
    const canBulkActions = hasPermission('system_admins.bulk_actions')

    const handleBulkAction = async (action: 'activate' | 'suspend' | 'delete') => {
        try {
            setLoading(true)
            const response = await fetch('/api/admin/system-admins/bulk', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    admin_ids: selectedIds,
                    action
                })
            })

            const data = await response.json()

            if (!response.ok) {
                throw new Error(data.error || 'Failed to perform bulk action')
            }

            const actionLabels = {
                activate: 'تفعيل',
                suspend: 'تعليق',
                delete: 'حذف'
            }

            toast({
                title: "تم بنجاح",
                description: `تم ${actionLabels[action]} ${data.summary.successful} من ${data.summary.total} مسؤول`,
            })

            onClearSelection()
            onActionComplete()
        } catch (error) {
            toast({
                variant: "destructive",
                title: "خطأ",
                description: error instanceof Error ? error.message : "حدث خطأ ما",
            })
        } finally {
            setLoading(false)
            setConfirmAction(null)
        }
    }

    // Hide toolbar if no permission or no selection
    if (selectedIds.length === 0 || !canBulkActions) return null

    const getConfirmContent = () => {
        switch (confirmAction) {
            case 'activate':
                return {
                    title: 'تفعيل المسؤولين المحددين',
                    description: `هل أنت متأكد من تفعيل ${selectedIds.length} مسؤول؟`,
                    buttonText: 'تفعيل',
                    buttonVariant: 'default' as const
                }
            case 'suspend':
                return {
                    title: 'تعليق المسؤولين المحددين',
                    description: `هل أنت متأكد من تعليق ${selectedIds.length} مسؤول؟ لن يتمكنوا من الوصول للنظام.`,
                    buttonText: 'تعليق',
                    buttonVariant: 'secondary' as const
                }
            case 'delete':
                return {
                    title: 'حذف المسؤولين المحددين',
                    description: `هل أنت متأكد من حذف ${selectedIds.length} مسؤول؟ لا يمكن التراجع عن هذا الإجراء.`,
                    buttonText: 'حذف',
                    buttonVariant: 'destructive' as const
                }
            default:
                return null
        }
    }

    const confirmContent = getConfirmContent()

    return (
        <>
            <div className="flex items-center gap-3 p-3 bg-primary/5 border border-primary/20 rounded-lg">
                <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">
                        تم تحديد {selectedIds.length} مسؤول
                    </span>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onClearSelection}
                        className="h-6 w-6 p-0"
                    >
                        <X className="h-4 w-4" />
                    </Button>
                </div>

                <div className="h-4 w-px bg-border" />

                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmAction('activate')}
                        disabled={loading}
                    >
                        <CheckCircle className="ms-2 h-4 w-4 text-success" />
                        تفعيل
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmAction('suspend')}
                        disabled={loading}
                    >
                        <Ban className="ms-2 h-4 w-4 text-warning" />
                        تعليق
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setConfirmAction('delete')}
                        disabled={loading}
                        className="text-destructive hover:text-destructive"
                    >
                        <Trash2 className="ms-2 h-4 w-4" />
                        حذف
                    </Button>
                </div>

                {loading && (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                )}
            </div>

            <Modal open={!!confirmAction} onOpenChange={(open) => !open && setConfirmAction(null)}>
                <ModalContent>
                    <ModalHeader>
                        <ModalTitle>{confirmContent?.title}</ModalTitle>
                        <ModalDescription>
                            {confirmContent?.description}
                        </ModalDescription>
                    </ModalHeader>
                    <ModalFooter>
                        <Button
                            variant="outline"
                            onClick={() => setConfirmAction(null)}
                            disabled={loading}
                        >
                            إلغاء
                        </Button>
                        <Button
                            variant={confirmContent?.buttonVariant}
                            onClick={() => confirmAction && handleBulkAction(confirmAction)}
                            disabled={loading}
                        >
                            {loading && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
                            {confirmContent?.buttonText}
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </>
    )
}
