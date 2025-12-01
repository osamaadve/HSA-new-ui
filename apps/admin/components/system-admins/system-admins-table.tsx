"use client"

import { useState } from "react"
import { MoreHorizontal, Pencil, Trash, Ban, CheckCircle } from "lucide-react"
import { format } from "date-fns"

import { DataTable, TableColumn } from "@/components/ui/table"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/components/ui/use-toast"
import { SystemAdmin } from "@/lib/types/system-admin"
import {
    Modal,
    ModalContent,
    ModalDescription,
    ModalFooter,
    ModalHeader,
    ModalTitle,
} from "@/components/ui/modal"

interface SystemAdminsTableProps {
    data: SystemAdmin[]
    onRefresh: () => void
}

export function SystemAdminsTable({ data, onRefresh }: SystemAdminsTableProps) {
    const { toast } = useToast()
    const [loading, setLoading] = useState<string | null>(null)
    const [deleteId, setDeleteId] = useState<string | null>(null)

    const handleStatusChange = async (id: string, isActive: boolean) => {
        try {
            setLoading(id)
            const response = await fetch(`/api/admin/system-admins/${id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    is_active: isActive,
                    status: isActive ? "active" : "suspended",
                }),
            })

            if (!response.ok) {
                throw new Error("Failed to update status")
            }

            toast({
                title: "Success",
                description: `Admin ${isActive ? "activated" : "suspended"} successfully`,
            })
            onRefresh()
        } catch (error) {
            toast({
                variant: "destructive",
                title: "Error",
                description: "Failed to update admin status",
            })
        } finally {
            setLoading(null)
        }
    }

    const handleDelete = async () => {
        if (!deleteId) return

        try {
            const response = await fetch(`/api/admin/system-admins/${deleteId}`, {
                method: "DELETE",
            })

            if (!response.ok) {
                throw new Error("Failed to delete admin")
            }

            toast({
                title: "Success",
                description: "Admin deleted successfully",
            })
            onRefresh()
        } catch (error) {
            toast({
                variant: "destructive",
                title: "Error",
                description: "Failed to delete admin",
            })
        } finally {
            setDeleteId(null)
        }
    }

    const columns: TableColumn<SystemAdmin>[] = [
        {
            key: "full_name",
            label: "Name",
            sortable: true,
            render: (value) => <span className="font-medium">{value as string}</span>,
        },
        {
            key: "email",
            label: "Email",
            sortable: true,
        },
        {
            key: "admin_level",
            label: "Role",
            render: (value) => (
                <Badge variant="outline" className="capitalize">
                    {(value as string).replace("_", " ")}
                </Badge>
            ),
        },
        {
            key: "status",
            label: "Status",
            render: (value, row) => (
                <Badge variant={row.is_active ? "default" : "destructive"}>
                    {value as string}
                </Badge>
            ),
        },
        {
            key: "last_login",
            label: "Last Login",
            render: (value) => (
                <span>
                    {value ? format(new Date(value as string), "PP p") : "Never"}
                </span>
            ),
        },
        {
            key: "actions",
            label: "Actions",
            align: "right",
            render: (_, admin) => (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                            <span className="sr-only">Open menu</span>
                            <MoreHorizontal className="h-4 w-4" />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                        <DropdownMenuItem
                            onClick={() => navigator.clipboard.writeText(admin.email)}
                        >
                            Copy Email
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem>
                            <Pencil className="mr-2 h-4 w-4" />
                            Edit Details
                        </DropdownMenuItem>
                        {admin.is_active ? (
                            <DropdownMenuItem
                                onClick={() => handleStatusChange(admin.id, false)}
                                disabled={loading === admin.id}
                            >
                                <Ban className="mr-2 h-4 w-4" />
                                Suspend
                            </DropdownMenuItem>
                        ) : (
                            <DropdownMenuItem
                                onClick={() => handleStatusChange(admin.id, true)}
                                disabled={loading === admin.id}
                            >
                                <CheckCircle className="mr-2 h-4 w-4" />
                                Activate
                            </DropdownMenuItem>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                            className="text-red-600"
                            onClick={() => setDeleteId(admin.id)}
                        >
                            <Trash className="mr-2 h-4 w-4" />
                            Delete
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
            ),
        },
    ]

    return (
        <>
            <DataTable
                columns={columns}
                data={data}
                emptyState={
                    <div className="flex flex-col items-center justify-center py-8 text-center">
                        <p className="text-muted-foreground">No system admins found.</p>
                    </div>
                }
            />

            <Modal open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
                <ModalContent>
                    <ModalHeader>
                        <ModalTitle>Are you absolutely sure?</ModalTitle>
                        <ModalDescription>
                            This action cannot be undone. This will permanently delete the
                            system admin account and remove their access to the system.
                        </ModalDescription>
                    </ModalHeader>
                    <ModalFooter>
                        <Button
                            variant="outline"
                            onClick={() => setDeleteId(null)}
                        >
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={handleDelete}
                        >
                            Delete
                        </Button>
                    </ModalFooter>
                </ModalContent>
            </Modal>
        </>
    )
}
