"use client"

import { useState, useEffect } from "react"
import { X, Plus, Users, Clock, Ticket, MoreHorizontal, CheckCircle, XCircle, Loader2, UserMinus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Checkbox } from "@/components/ui/checkbox"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useToast } from "@/components/ui/use-toast"
import { Tenant, TenantTeam } from "@/lib/types/tenant"
import { AddTeamMembersModal } from "./add-team-members-modal"

interface TeamMember {
    id: string
    full_name: string
    email: string
    role: string
    avatar_url?: string
    is_active: boolean
    team_id: string
    assigned_tickets_count?: number
    resolved_tickets_count?: number
    avg_response_minutes?: number
    status?: 'online' | 'offline' | 'busy'
}

interface TeamMembersPanelProps {
    tenant: Tenant
    team: TenantTeam
    open: boolean
    onClose: () => void
    onUpdate?: () => void
}

export function TeamMembersPanel({
    tenant,
    team,
    open,
    onClose,
    onUpdate
}: TeamMembersPanelProps) {
    const { toast } = useToast()
    const [members, setMembers] = useState<TeamMember[]>([])
    const [loading, setLoading] = useState(true)
    const [selectedMembers, setSelectedMembers] = useState<Set<string>>(new Set())
    const [addModalOpen, setAddModalOpen] = useState(false)
    const [removing, setRemoving] = useState<string | null>(null)

    useEffect(() => {
        if (open && team) {
            fetchMembers()
        }
    }, [open, team])

    const fetchMembers = async () => {
        try {
            setLoading(true)
            const response = await fetch(
                `/api/admin/tenants/${tenant.id}/teams/${team.id}/members`
            )

            if (!response.ok) throw new Error("Failed to fetch members")

            const data = await response.json()
            if (data.success) {
                setMembers(data.members || [])
            }
        } catch (error) {
            console.error("Error fetching members:", error)
            toast({
                title: "Error",
                description: "Failed to load team members",
                variant: "destructive"
            })
            setMembers([])
        } finally {
            setLoading(false)
        }
    }

    const handleRemoveMember = async (memberId: string) => {
        if (!confirm("Are you sure you want to remove this member from the team?")) {
            return
        }

        try {
            setRemoving(memberId)
            const response = await fetch(
                `/api/admin/tenants/${tenant.id}/teams/${team.id}/members`,
                {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ user_id: memberId })
                }
            )

            if (!response.ok) throw new Error("Failed to remove member")

            toast({
                title: "Success",
                description: "Member removed from team"
            })

            setMembers(prev => prev.filter(m => m.id !== memberId))
            setSelectedMembers(prev => {
                const next = new Set(prev)
                next.delete(memberId)
                return next
            })
            onUpdate?.()
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to remove member",
                variant: "destructive"
            })
        } finally {
            setRemoving(null)
        }
    }

    const handleBulkRemove = async () => {
        if (selectedMembers.size === 0) return
        if (!confirm(`Remove ${selectedMembers.size} member(s) from the team?`)) return

        for (const memberId of selectedMembers) {
            await handleRemoveMember(memberId)
        }
        setSelectedMembers(new Set())
    }

    const toggleMemberSelection = (memberId: string) => {
        setSelectedMembers(prev => {
            const next = new Set(prev)
            if (next.has(memberId)) {
                next.delete(memberId)
            } else {
                next.add(memberId)
            }
            return next
        })
    }

    const toggleAllSelection = () => {
        if (selectedMembers.size === members.length) {
            setSelectedMembers(new Set())
        } else {
            setSelectedMembers(new Set(members.map(m => m.id)))
        }
    }

    const getInitials = (name: string) => {
        return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    }

    const getStatusColor = (status?: string) => {
        switch (status) {
            case 'online': return 'bg-green-500'
            case 'busy': return 'bg-yellow-500'
            default: return 'bg-gray-400'
        }
    }

    if (!open) return null

    return (
        <>
            {/* Backdrop */}
            <div
                className="fixed inset-0 bg-black/50 z-40"
                onClick={onClose}
            />

            {/* Panel */}
            <div className="fixed right-0 top-0 h-full w-full max-w-lg bg-background border-l shadow-xl z-50 flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between p-4 border-b">
                    <div className="flex items-center gap-3">
                        <div className="p-2 rounded-lg bg-primary/10">
                            <Users className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                            <h2 className="font-semibold">{team.name}</h2>
                            <p className="text-sm text-muted-foreground">
                                {members.length} member{members.length !== 1 ? 's' : ''}
                            </p>
                        </div>
                    </div>
                    <Button variant="ghost" size="icon" onClick={onClose}>
                        <X className="h-5 w-5" />
                    </Button>
                </div>

                {/* Actions Bar */}
                <div className="flex items-center justify-between p-3 border-b bg-muted/30">
                    <div className="flex items-center gap-2">
                        <Checkbox
                            checked={selectedMembers.size === members.length && members.length > 0}
                            onCheckedChange={toggleAllSelection}
                        />
                        <span className="text-sm text-muted-foreground">
                            {selectedMembers.size > 0
                                ? `${selectedMembers.size} selected`
                                : 'Select all'}
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        {selectedMembers.size > 0 && (
                            <Button
                                variant="destructive"
                                size="sm"
                                onClick={handleBulkRemove}
                            >
                                <UserMinus className="h-4 w-4 mr-1" />
                                Remove
                            </Button>
                        )}
                        <Button size="sm" onClick={() => setAddModalOpen(true)}>
                            <Plus className="h-4 w-4 mr-1" />
                            Add Members
                        </Button>
                    </div>
                </div>

                {/* Members List */}
                <div className="flex-1 overflow-y-auto">
                    {loading ? (
                        <div className="flex items-center justify-center h-full">
                            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                        </div>
                    ) : members.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-center p-4">
                            <Users className="h-12 w-12 text-muted-foreground mb-4" />
                            <h3 className="font-medium mb-1">No Members</h3>
                            <p className="text-sm text-muted-foreground mb-4">
                                This team doesn't have any members yet.
                            </p>
                            <Button onClick={() => setAddModalOpen(true)}>
                                <Plus className="h-4 w-4 mr-2" />
                                Add Members
                            </Button>
                        </div>
                    ) : (
                        <div className="divide-y">
                            {members.map((member) => (
                                <div
                                    key={member.id}
                                    className="p-4 hover:bg-muted/50 transition-colors"
                                >
                                    <div className="flex items-start gap-3">
                                        <Checkbox
                                            checked={selectedMembers.has(member.id)}
                                            onCheckedChange={() => toggleMemberSelection(member.id)}
                                            className="mt-1"
                                        />

                                        <div className="relative">
                                            <Avatar className="h-10 w-10">
                                                {member.avatar_url && (
                                                    <AvatarImage src={member.avatar_url} />
                                                )}
                                                <AvatarFallback>
                                                    {getInitials(member.full_name)}
                                                </AvatarFallback>
                                            </Avatar>
                                            <span
                                                className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-background ${getStatusColor(member.status)}`}
                                            />
                                        </div>

                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="font-medium truncate">
                                                    {member.full_name}
                                                </span>
                                                {!member.is_active && (
                                                    <Badge variant="secondary" className="text-xs">
                                                        Inactive
                                                    </Badge>
                                                )}
                                            </div>
                                            <p className="text-sm text-muted-foreground truncate">
                                                {member.email}
                                            </p>
                                            <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                                                <div className="flex items-center gap-1">
                                                    <Ticket className="h-3 w-3" />
                                                    <span>{member.assigned_tickets_count || 0} active</span>
                                                </div>
                                                <div className="flex items-center gap-1">
                                                    <CheckCircle className="h-3 w-3" />
                                                    <span>{member.resolved_tickets_count || 0} resolved</span>
                                                </div>
                                                <div className="flex items-center gap-1">
                                                    <Clock className="h-3 w-3" />
                                                    <span>{member.avg_response_minutes || 0}m avg</span>
                                                </div>
                                            </div>
                                        </div>

                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-8 w-8"
                                                    disabled={removing === member.id}
                                                >
                                                    {removing === member.id ? (
                                                        <Loader2 className="h-4 w-4 animate-spin" />
                                                    ) : (
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    )}
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                                <DropdownMenuItem
                                                    onClick={() => navigator.clipboard.writeText(member.id)}
                                                >
                                                    Copy ID
                                                </DropdownMenuItem>
                                                <DropdownMenuItem
                                                    onClick={() => navigator.clipboard.writeText(member.email)}
                                                >
                                                    Copy Email
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem
                                                    className="text-red-600"
                                                    onClick={() => handleRemoveMember(member.id)}
                                                >
                                                    Remove from Team
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Footer Stats */}
                {members.length > 0 && (
                    <div className="p-4 border-t bg-muted/30">
                        <div className="grid grid-cols-3 gap-4 text-center">
                            <div>
                                <p className="text-lg font-semibold">
                                    {members.reduce((sum, m) => sum + (m.assigned_tickets_count || 0), 0)}
                                </p>
                                <p className="text-xs text-muted-foreground">Active Tickets</p>
                            </div>
                            <div>
                                <p className="text-lg font-semibold">
                                    {members.filter(m => m.status === 'online').length}
                                </p>
                                <p className="text-xs text-muted-foreground">Online</p>
                            </div>
                            <div>
                                <p className="text-lg font-semibold">
                                    {Math.round(members.reduce((sum, m) => sum + (m.avg_response_minutes || 0), 0) / members.length)}m
                                </p>
                                <p className="text-xs text-muted-foreground">Avg Response</p>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Add Members Modal */}
            <AddTeamMembersModal
                tenant={tenant}
                team={team}
                open={addModalOpen}
                onOpenChange={setAddModalOpen}
                onSuccess={() => {
                    fetchMembers()
                    onUpdate?.()
                }}
            />
        </>
    )
}
