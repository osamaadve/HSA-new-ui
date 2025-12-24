"use client"

import { useState } from "react"
import { MoreHorizontal, Pencil, Key, UserX, UserCheck, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { GlobalUser } from "@/lib/types/user"
import { useToast } from "@/components/ui/use-toast"

interface UserActionsProps {
    user: GlobalUser
    onUpdate: () => void
    onEdit: (user: GlobalUser) => void
}

export function UserActions({ user, onUpdate, onEdit }: UserActionsProps) {
    const [showDeleteDialog, setShowDeleteDialog] = useState(false)
    const [loading, setLoading] = useState(false)
    const { toast } = useToast()

    const handleStatusChange = async (newStatus: string) => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/users/${user.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: newStatus }),
            })

            if (!response.ok) throw new Error("فشل في تحديث حالة المستخدم")

            const statusAction = newStatus === "active" ? "تنشيط" : newStatus === "suspended" ? "تعليق" : "إلغاء تنشيط"
            toast({
                title: "تم بنجاح",
                description: `تم ${statusAction} المستخدم`,
                variant: "success",
            })
            onUpdate()
        } catch (error) {
            console.error("Error updating user status:", error)
            toast({
                title: "خطأ",
                description: "فشل في تحديث حالة المستخدم",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    const handleResetPassword = async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/users/${user.id}/reset-password`, {
                method: "POST",
            })

            if (!response.ok) throw new Error("فشل في إعادة تعيين كلمة المرور")

            toast({
                title: "تم بنجاح",
                description: "تم إرسال بريد إلكتروني لإعادة تعيين كلمة المرور",
                variant: "success",
            })
        } catch (error) {
            console.error("Error resetting password:", error)
            toast({
                title: "خطأ",
                description: "فشل في إعادة تعيين كلمة المرور",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    const handleDelete = async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/users/${user.id}`, {
                method: "DELETE",
            })

            if (!response.ok) throw new Error("فشل في حذف المستخدم")

            toast({
                title: "تم بنجاح",
                description: "تم حذف المستخدم بنجاح",
                variant: "success",
            })
            setShowDeleteDialog(false)
            onUpdate()
        } catch (error) {
            console.error("Error deleting user:", error)
            toast({
                title: "خطأ",
                description: "فشل في حذف المستخدم",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" disabled={loading}>
                        <MoreHorizontal className="h-4 w-4" />
                        <span className="sr-only">Open menu</span>
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    <DropdownMenuLabel>الإجراءات</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => onEdit(user)} className="flex justify-end gap-2">
                        <span>تعديل المستخدم</span>
                        <Pencil className="h-4 w-4" />
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleResetPassword} className="flex justify-end gap-2">
                        <span>إعادة تعيين كلمة المرور</span>
                        <Key className="h-4 w-4" />
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {user.status === "active" && (
                        <>
                            <DropdownMenuItem onClick={() => handleStatusChange("suspended")} className="flex justify-end gap-2">
                                <span>تعليق المستخدم</span>
                                <UserX className="h-4 w-4" />
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleStatusChange("inactive")} className="flex justify-end gap-2">
                                <span>إلغاء تنشيط المستخدم</span>
                                <UserX className="h-4 w-4" />
                            </DropdownMenuItem>
                        </>
                    )}
                    {user.status !== "active" && (
                        <DropdownMenuItem onClick={() => handleStatusChange("active")} className="flex justify-end gap-2">
                            <span>تنشيط المستخدم</span>
                            <UserCheck className="h-4 w-4" />
                        </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        onClick={() => setShowDeleteDialog(true)}
                        className="text-destructive focus:text-destructive flex justify-end gap-2"
                    >
                        <span>حذف المستخدم</span>
                        <Trash2 className="h-4 w-4" />
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>هل أنت متأكد؟</DialogTitle>
                        <DialogDescription>
                            سيتم حذف المستخدم <strong>{user.name}</strong> ({user.email}) بشكل دائم.
                            لا يمكن التراجع عن هذا الإجراء.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>
                            إلغاء
                        </Button>
                        <Button
                            onClick={handleDelete}
                            variant="destructive"
                            disabled={loading}
                        >
                            {loading ? "جاري الحذف..." : "حذف"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
