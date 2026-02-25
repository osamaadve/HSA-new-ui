"use client"

import { useState, useEffect } from "react"
import { Search, Loader2, UserPlus, X, Check } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { useToast } from "@/components/ui/use-toast"
import { Tenant, TenantTeam, TenantUser } from "@/lib/types/tenant"

interface AddTeamMembersModalProps {
    tenant: Tenant
    team: TenantTeam
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function AddTeamMembersModal({
    tenant,
    team,
    open,
    onOpenChange,
    onSuccess
}: AddTeamMembersModalProps) {
    const { toast } = useToast()
    const [search, setSearch] = useState("")
    const [users, setUsers] = useState<TenantUser[]>([])
    const [loading, setLoading] = useState(true)
    const [adding, setAdding] = useState(false)
    const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set())

    useEffect(() => {
        if (open) {
            fetchAvailableUsers()
            setSelectedUsers(new Set())
            setSearch("")
        }
    }, [open])

    const fetchAvailableUsers = async () => {
        try {
            setLoading(true)
            // Fetch all users from tenant
            const response = await fetch(
                `/api/admin/tenants/${tenant.id}/users?limit=100`
            )

            if (!response.ok) throw new Error("Failed to fetch users")

            const data = await response.json()
            if (data.success) {
                // Filter to only show agents/managers not in this team
                const available = (data.users || []).filter(
                    (user: { id: string; full_name?: string; email: string; role?: string; team_id?: string }) =>
                        ['support_agent', 'support_manager'].includes(user.role || '') &&
                        (!user.team_id || user.team_id !== team.id)
                ).map((user: { id: string; full_name?: string; email: string; role?: string; team_id?: string }) => ({
                    ...user,
                    name: user.full_name || user.email // Map full_name to name
                }))
                setUsers(available)
            } else {
                throw new Error(data.error || "Failed to fetch users")
            }
        } catch (error) {
            console.error("Error fetching users:", error)
            toast({
                title: "خطأ",
                description: "فشل في تحميل المستخدمين المتاحين",
                variant: "destructive"
            })
            setUsers([])
        } finally {
            setLoading(false)
        }
    }

    const handleAddMembers = async () => {
        if (selectedUsers.size === 0) return

        try {
            setAdding(true)
            const response = await fetch(
                `/api/admin/tenants/${tenant.id}/teams/${team.id}/members`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ user_ids: Array.from(selectedUsers) })
                }
            )

            if (!response.ok) throw new Error("Failed to add members")

            toast({
                title: "تم بنجاح",
                description: `تم إضافة ${selectedUsers.size} عضو(أعضاء) للفريق`
            })

            onSuccess()
            onOpenChange(false)
        } catch (error) {
            toast({
                title: "خطأ",
                description: "فشل في إضافة الأعضاء",
                variant: "destructive"
            })
        } finally {
            setAdding(false)
        }
    }

    const toggleUser = (userId: string) => {
        setSelectedUsers(prev => {
            const next = new Set(prev)
            if (next.has(userId)) {
                next.delete(userId)
            } else {
                next.add(userId)
            }
            return next
        })
    }

    const getInitials = (name: string) => {
        return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    }

    // Filter users by search
    const filteredUsers = users.filter(user =>
        user.name.toLowerCase().includes(search.toLowerCase()) ||
        user.email.toLowerCase().includes(search.toLowerCase())
    )

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>إضافة أعضاء إلى {team.name}</DialogTitle>
                    <DialogDescription>
                        اختر المستخدمين لإضافتهم لهذا الفريق. سيكونون قادرين على استلام التذاكر المعينة للفريق.
                    </DialogDescription>
                </DialogHeader>

                {/* Search */}
                <div className="relative mb-4">
                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="البحث بالاسم أو البريد..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="pr-10"
                    />
                </div>

                {/* Users List - Grid Layout */}
                <div className="border rounded-lg p-2 min-h-[200px] max-h-[400px] overflow-y-auto bg-muted/10">
                    {loading ? (
                        <div className="flex items-center justify-center py-8">
                            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                        </div>
                    ) : filteredUsers.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground">
                            {search ? 'لا يوجد مستخدمون يطابقون بحثك' : 'لا يوجد مستخدمون متاحون'}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            {filteredUsers.map((user) => (
                                <div
                                    key={user.id}
                                    onClick={() => toggleUser(user.id)}
                                    className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${selectedUsers.has(user.id)
                                        ? 'bg-primary/10 border-primary shadow-sm'
                                        : 'bg-background hover:bg-muted/50'
                                        }`}
                                >
                                    <Checkbox
                                        checked={selectedUsers.has(user.id)}
                                        onCheckedChange={() => toggleUser(user.id)}
                                    />

                                    <Avatar className="h-8 w-8">
                                        {user.avatar_url && (
                                            <AvatarImage src={user.avatar_url} />
                                        )}
                                        <AvatarFallback className="text-xs">
                                            {getInitials(user.name)}
                                        </AvatarFallback>
                                    </Avatar>

                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center justify-between gap-1">
                                            <span className="font-medium text-sm truncate">
                                                {user.name}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <Badge variant="outline" className="text-[10px] px-1 py-0 h-4 capitalize opacity-70">
                                                {user.role === 'support_manager' ? 'مدير' : 'وكيل'}
                                            </Badge>
                                            <p className="text-xs text-muted-foreground truncate" title={user.email}>
                                                {user.email}
                                            </p>
                                        </div>
                                    </div>

                                    {selectedUsers.has(user.id) && (
                                        <Check className="h-4 w-4 text-primary shrink-0" />
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Selected Count */}
                {selectedUsers.size > 0 && (
                    <div className="flex items-center justify-between text-sm bg-muted/50 rounded-lg p-2 mt-4">
                        <span className="text-muted-foreground">
                            {selectedUsers.size} مستخدم(ين) محدد
                        </span>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedUsers(new Set())}
                        >
                            مسح
                        </Button>
                    </div>
                )}

                <DialogFooter className="mt-4">
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        disabled={adding}
                    >
                        إلغاء
                    </Button>
                    <Button
                        onClick={handleAddMembers}
                        disabled={adding || selectedUsers.size === 0}
                    >
                        {adding ? (
                            <>
                                <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                                جاري الإضافة...
                            </>
                        ) : (
                            <>
                                <UserPlus className="h-4 w-4 ml-2" />
                                إضافة {selectedUsers.size > 0 ? `(${selectedUsers.size})` : ''}
                            </>
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
