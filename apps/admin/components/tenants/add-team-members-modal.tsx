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
                    (user: any) =>
                        ['support_agent', 'support_manager'].includes(user.role) &&
                        (!user.team_id || user.team_id !== team.id)
                ).map((user: any) => ({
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
                title: "Error",
                description: "Failed to load available users",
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
                title: "Success",
                description: `${selectedUsers.size} member(s) added to team`
            })

            onSuccess()
            onOpenChange(false)
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to add members",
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
            <DialogContent className="max-w-md">
                <DialogHeader>
                    <DialogTitle>Add Members to {team.name}</DialogTitle>
                    <DialogDescription>
                        Select users to add to this team. They will be able to receive tickets assigned to the team.
                    </DialogDescription>
                </DialogHeader>

                {/* Search */}
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Search by name or email..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="pl-10"
                    />
                </div>

                {/* Users List */}
                <div className="border rounded-lg max-h-[300px] overflow-y-auto">
                    {loading ? (
                        <div className="flex items-center justify-center py-8">
                            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                        </div>
                    ) : filteredUsers.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground">
                            {search ? 'No users match your search' : 'No available users found'}
                        </div>
                    ) : (
                        <div className="divide-y">
                            {filteredUsers.map((user) => (
                                <div
                                    key={user.id}
                                    onClick={() => toggleUser(user.id)}
                                    className={`flex items-center gap-3 p-3 cursor-pointer hover:bg-muted/50 transition-colors ${selectedUsers.has(user.id) ? 'bg-primary/5' : ''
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
                                        <div className="flex items-center gap-2">
                                            <span className="font-medium text-sm truncate">
                                                {user.name}
                                            </span>
                                            <Badge variant="outline" className="text-xs capitalize">
                                                {user.role.replace('_', ' ')}
                                            </Badge>
                                        </div>
                                        <p className="text-xs text-muted-foreground truncate">
                                            {user.email}
                                        </p>
                                    </div>

                                    {selectedUsers.has(user.id) && (
                                        <Check className="h-4 w-4 text-primary" />
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Selected Count */}
                {selectedUsers.size > 0 && (
                    <div className="flex items-center justify-between text-sm bg-muted/50 rounded-lg p-2">
                        <span className="text-muted-foreground">
                            {selectedUsers.size} user(s) selected
                        </span>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedUsers(new Set())}
                        >
                            Clear
                        </Button>
                    </div>
                )}

                <DialogFooter>
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        disabled={adding}
                    >
                        Cancel
                    </Button>
                    <Button
                        onClick={handleAddMembers}
                        disabled={adding || selectedUsers.size === 0}
                    >
                        {adding ? (
                            <>
                                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                Adding...
                            </>
                        ) : (
                            <>
                                <UserPlus className="h-4 w-4 mr-2" />
                                Add {selectedUsers.size > 0 ? `(${selectedUsers.size})` : ''}
                            </>
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
