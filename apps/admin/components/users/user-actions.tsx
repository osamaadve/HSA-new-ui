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

            if (!response.ok) throw new Error("Failed to update user status")

            toast({
                title: "Success",
                description: `User ${newStatus === "active" ? "activated" : newStatus === "suspended" ? "suspended" : "deactivated"}`,
                variant: "success",
            })
            onUpdate()
        } catch (error) {
            console.error("Error updating user status:", error)
            toast({
                title: "Error",
                description: "Failed to update user status",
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

            if (!response.ok) throw new Error("Failed to reset password")

            toast({
                title: "Success",
                description: "Password reset email sent",
                variant: "success",
            })
        } catch (error) {
            console.error("Error resetting password:", error)
            toast({
                title: "Error",
                description: "Failed to reset password",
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

            if (!response.ok) throw new Error("Failed to delete user")

            toast({
                title: "Success",
                description: "User deleted successfully",
                variant: "success",
            })
            setShowDeleteDialog(false)
            onUpdate()
        } catch (error) {
            console.error("Error deleting user:", error)
            toast({
                title: "Error",
                description: "Failed to delete user",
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
                    <DropdownMenuLabel>Actions</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => onEdit(user)}>
                        <Pencil className="mr-2 h-4 w-4" />
                        Edit User
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleResetPassword}>
                        <Key className="mr-2 h-4 w-4" />
                        Reset Password
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {user.status === "active" && (
                        <>
                            <DropdownMenuItem onClick={() => handleStatusChange("suspended")}>
                                <UserX className="mr-2 h-4 w-4" />
                                Suspend User
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handleStatusChange("inactive")}>
                                <UserX className="mr-2 h-4 w-4" />
                                Deactivate User
                            </DropdownMenuItem>
                        </>
                    )}
                    {user.status !== "active" && (
                        <DropdownMenuItem onClick={() => handleStatusChange("active")}>
                            <UserCheck className="mr-2 h-4 w-4" />
                            Activate User
                        </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                        onClick={() => setShowDeleteDialog(true)}
                        className="text-destructive focus:text-destructive"
                    >
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete User
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Are you sure?</DialogTitle>
                        <DialogDescription>
                            This will permanently delete the user <strong>{user.name}</strong> ({user.email}).
                            This action cannot be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>
                            Cancel
                        </Button>
                        <Button
                            onClick={handleDelete}
                            variant="destructive"
                            disabled={loading}
                        >
                            {loading ? "Deleting..." : "Delete"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}
