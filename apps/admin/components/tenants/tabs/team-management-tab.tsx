"use client"

import { useState, useEffect } from "react"
import { Plus, MoreHorizontal, Users, Ticket, X, ChevronLeft, Folder, Loader2, Clock, CheckCircle, Edit3, UserMinus } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/components/ui/use-toast"
import { Tenant, TenantTeam } from "@/lib/types/tenant"
import { CreateTeamModal } from "../create-team-modal"
import { EditTeamModal } from "../edit-team-modal"
import { AddTeamMembersModal } from "../add-team-members-modal"
import { UpdateMemberRoleModal } from "../update-member-role-modal"
import { Input } from "@/components/ui/input"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { cn } from "@/lib/utils"
import { useAdminPermissions } from "@/lib/hooks/use-admin-permissions"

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
    is_primary_manager?: boolean
    role_in_team?: string
}

interface TeamManagementTabProps {
    tenant: Tenant
}

export function TeamManagementTab({ tenant }: TeamManagementTabProps) {
    const { toast } = useToast()
    const { hasPermission } = useAdminPermissions()
    const canDeleteTeams = hasPermission('tenant_settings.teams_delete')
    
    const [teams, setTeams] = useState<TenantTeam[]>([])
    const [loading, setLoading] = useState(true)
    const [createModalOpen, setCreateModalOpen] = useState(false)
    const [editModalOpen, setEditModalOpen] = useState(false)
    const [addMembersModalOpen, setAddMembersModalOpen] = useState(false)
    const [selectedTeam, setSelectedTeam] = useState<TenantTeam | null>(null)
    const [teamForMembers, setTeamForMembers] = useState<TenantTeam | null>(null)
    const [updateRoleModalOpen, setUpdateRoleModalOpen] = useState(false)
    const [memberForRoleUpdate, setMemberForRoleUpdate] = useState<TeamMember | null>(null)
    const [teamForRoleUpdate, setTeamForRoleUpdate] = useState<string | null>(null)

    // Tree state
    const [expandedTeams, setExpandedTeams] = useState<Set<string>>(new Set())
    const [teamMembers, setTeamMembers] = useState<Record<string, TeamMember[]>>({})
    const [loadingMembers, setLoadingMembers] = useState<Set<string>>(new Set())

    // Filters and pagination
    const [search, setSearch] = useState("")
    const [statusFilter, setStatusFilter] = useState<string>("")
    const [total, setTotal] = useState(0)
    const [page, setPage] = useState(1)
    const [limit] = useState(50)

    const fetchTeams = async () => {
        try {
            setLoading(true)

            // Build query params
            const params = new URLSearchParams()
            params.set('limit', limit.toString())
            params.set('offset', ((page - 1) * limit).toString())
            if (search) params.set('search', search)
            if (statusFilter) params.set('status', statusFilter)

            const response = await fetch(`/api/admin/tenants/${tenant.id}/teams?${params}`)
            if (!response.ok) throw new Error("Failed to fetch teams")
            const data = await response.json()

            if (data.success && data.teams) {
                setTeams(data.teams || [])
                setTotal(data.total || 0)
            } else {
                throw new Error(data.error || "Failed to fetch teams")
            }
        } catch (error) {
            console.error("Error fetching teams:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في تحميل الفرق",
                variant: "destructive",
            })
            setTeams([])
        } finally {
            setLoading(false)
        }
    }

    // Lazy load members for a team
    const loadTeamMembers = async (teamId: string, forceRefresh = false) => {
        if (!forceRefresh && teamMembers[teamId]) return // Already loaded

        setLoadingMembers(prev => new Set(prev).add(teamId))
        try {
            const response = await fetch(
                `/api/admin/tenants/${tenant.id}/teams/${teamId}/members`
            )
            const data = await response.json()
            if (data.success) {
                setTeamMembers(prev => ({ ...prev, [teamId]: data.members || [] }))
            }
        } catch (error) {
            console.error("Error loading members:", error)
            toast({
                title: "خطأ",
                description: "فشل تحميل أعضاء الفريق",
                variant: "destructive"
            })
        } finally {
            setLoadingMembers(prev => {
                const next = new Set(prev)
                next.delete(teamId)
                return next
            })
        }
    }

    // Toggle team expand/collapse
    const toggleTeamExpand = async (teamId: string) => {
        const isExpanded = expandedTeams.has(teamId)

        if (!isExpanded) {
            // Expanding - load members if needed
            await loadTeamMembers(teamId)
        }

        setExpandedTeams(prev => {
            const next = new Set(prev)
            if (isExpanded) {
                next.delete(teamId)
            } else {
                next.add(teamId)
            }
            return next
        })
    }

    useEffect(() => {
        fetchTeams()
    }, [tenant.id, page, search, statusFilter])

    const handleEdit = (team: TenantTeam) => {
        setSelectedTeam(team)
        setEditModalOpen(true)
    }

    const handleAddMembers = (team: TenantTeam) => {
        setTeamForMembers(team)
        setAddMembersModalOpen(true)
    }

    const clearFilters = () => {
        setSearch("")
        setStatusFilter("")
        setPage(1)
    }

    const handleDeleteTeam = async (teamId: string) => {
        if (!confirm("هل أنت متأكد من حذف هذا الفريق؟")) return

        try {
            const response = await fetch(`/api/admin/tenants/${tenant.id}/teams/${teamId}`, {
                method: "DELETE",
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || "Failed to delete team")
            }

            toast({
                title: "تم بنجاح",
                description: "تم حذف الفريق بنجاح",
            })
            fetchTeams()
        } catch (error) {
            console.error("Error deleting team:", error)
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل في حذف الفريق",
                variant: "destructive",
            })
        }
    }

    const handleRemoveMember = async (teamId: string, memberId: string) => {
        if (!confirm("هل أنت متأكد من إزالة هذا العضو من الفريق؟")) return

        try {
            const response = await fetch(
                `/api/admin/tenants/${tenant.id}/teams/${teamId}/members`,
                {
                    method: 'DELETE',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ user_id: memberId })
                }
            )

            if (!response.ok) throw new Error("Failed to remove member")

            toast({
                title: "نجاح",
                description: "تمت إزالة العضو من الفريق"
            })

            // Clear cache and reload members for this team
            setTeamMembers(prev => {
                const next = { ...prev }
                delete next[teamId]
                return next
            })
            await loadTeamMembers(teamId, true)
            fetchTeams() // Refresh team counts
        } catch {
            toast({
                title: "خطأ",
                description: "فشل إزالة العضو",
                variant: "destructive"
            })
        }
    }

    const handleUpdateRole = (teamId: string, member: TeamMember) => {
        setTeamForRoleUpdate(teamId)
        setMemberForRoleUpdate(member)
        setUpdateRoleModalOpen(true)
    }

    const handleRoleUpdateSuccess = async () => {
        // Capture IDs before clearing modal state
        const teamId = teamForRoleUpdate
        if (teamId) {
            setTeamMembers(prev => {
                const next = { ...prev }
                delete next[teamId]
                return next
            })
            await loadTeamMembers(teamId, true)
        }
        fetchTeams()
    }

    const getInitials = (name: string) => {
        return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    }

    const getStatusColor = (status?: string) => {
        switch (status) {
            case 'online': return 'bg-success'
            case 'busy': return 'bg-warning'
            default: return 'bg-muted-foreground'
        }
    }

    const getRoleBadgeVariant = (role: string) => {
        switch (role) {
            case 'support_manager': return 'default'
            case 'support_agent': return 'secondary'
            default: return 'outline'
        }
    }

    const getRoleLabel = (role: string) => {
        switch (role) {
            case 'support_manager': return 'مدير النظام'
            case 'support_agent': return 'وكيل دعم'
            case 'customer': return 'عميل'
            default: return role
        }
    }

    const getTeamRoleLabel = (role: string) => {
        switch (role) {
            case 'manager': return 'مدير الفريق'
            case 'agent': return 'وكيل الفريق'
            case 'member': return 'عضو الفريق'
            default: return role
        }
    }

    const totalPages = Math.ceil(total / limit)
    const hasFilters = search || statusFilter

    return (
        <div className="space-y-4">
            <div className="flex justify-between items-center">
                <h3 className="text-lg font-medium">الفرق ({total})</h3>
                <Button onClick={() => setCreateModalOpen(true)}>
                    <Plus className="ml-2 h-4 w-4" />
                    إنشاء فريق
                </Button>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap gap-2 items-center">
                <div className="flex-1 min-w-[200px]">
                    <Input
                        placeholder="البحث بالاسم أو الوصف..."
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value)
                            setPage(1)
                        }}
                    />
                </div>
                <Select value={statusFilter} onValueChange={(value) => {
                    setStatusFilter(value === "all" ? "" : value)
                    setPage(1)
                }}>
                    <SelectTrigger className="w-[180px]">
                        <SelectValue placeholder="تصفية بالحالة" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all">جميع الحالات</SelectItem>
                        <SelectItem value="true">نشط</SelectItem>
                        <SelectItem value="false">غير نشط</SelectItem>
                    </SelectContent>
                </Select>
                {hasFilters && (
                    <Button variant="ghost" size="sm" onClick={clearFilters}>
                        <X className="ml-2 h-4 w-4" />
                        مسح الفلاتر
                    </Button>
                )}
            </div>

            {/* Tree List */}
            <div className="rounded-lg border bg-card">
                {loading ? (
                    <div className="flex items-center justify-center py-12">
                        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                    </div>
                ) : teams.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-center">
                        <Users className="h-12 w-12 text-muted-foreground mb-4" />
                        <h3 className="font-medium mb-1">لا توجد فرق</h3>
                        <p className="text-sm text-muted-foreground mb-4">
                            لم يتم إنشاء أي فرق بعد
                        </p>
                        <Button onClick={() => setCreateModalOpen(true)}>
                            <Plus className="ml-2 h-4 w-4" />
                            إنشاء فريق
                        </Button>
                    </div>
                ) : (
                    <div className="divide-y">
                        {teams.map((team) => {
                            const isExpanded = expandedTeams.has(team.id)
                            const isLoadingMembers = loadingMembers.has(team.id)
                            const members = teamMembers[team.id] || []

                            return (
                                <Collapsible
                                    key={team.id}
                                    open={isExpanded}
                                    onOpenChange={() => toggleTeamExpand(team.id)}
                                >
                                    {/* Team Row (Parent) */}
                                    <div className="flex items-center gap-3 p-4 hover:bg-muted/50 transition-colors">
                                        <CollapsibleTrigger asChild>
                                            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
                                                {isLoadingMembers ? (
                                                    <Loader2 className="h-4 w-4 animate-spin" />
                                                ) : (
                                                    <ChevronLeft className={cn(
                                                        "h-4 w-4 transition-transform duration-200",
                                                        isExpanded && "-rotate-90"
                                                    )} />
                                                )}
                                            </Button>
                                        </CollapsibleTrigger>

                                        <div className={cn(
                                            "p-2 rounded-lg shrink-0",
                                            team.has_manager ? "bg-primary/10" : "bg-warning/20"
                                        )}>
                                            <Folder className={cn(
                                                "h-4 w-4",
                                                team.has_manager ? "text-primary" : "text-warning"
                                            )} />
                                        </div>

                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="font-medium truncate">{team.name}</span>
                                                {!team.has_manager && (
                                                    <Badge variant="outline" className="text-warning border-warning/30 bg-warning/10 text-xs">
                                                        بدون مدير
                                                    </Badge>
                                                )}
                                            </div>
                                            {team.description && (
                                                <p className="text-xs text-muted-foreground truncate">
                                                    {team.description}
                                                </p>
                                            )}
                                            {team.manager_email && (
                                                <p className="text-xs text-muted-foreground truncate">
                                                    المدير: {team.manager_name || team.manager_email}
                                                </p>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            <Badge variant="outline" className="gap-1">
                                                <Users className="h-3 w-3" />
                                                {team.member_count} أعضاء
                                            </Badge>
                                            <Badge variant="outline" className="gap-1">
                                                <Ticket className="h-3 w-3" />
                                                {team.active_tickets_count} تذاكر
                                            </Badge>
                                            <Badge variant={team.is_active ? "default" : "secondary"}>
                                                {team.is_active ? "نشط" : "غير نشط"}
                                            </Badge>
                                        </div>

                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" className="h-8 w-8 p-0">
                                                    <span className="sr-only">Open menu</span>
                                                    <MoreHorizontal className="h-4 w-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>الإجراءات</DropdownMenuLabel>
                                                <DropdownMenuItem onClick={() => navigator.clipboard.writeText(team.id)}>
                                                    نسخ المعرف
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem onClick={() => handleAddMembers(team)}>
                                                    <Users className="ml-2 h-4 w-4" />
                                                    إضافة أعضاء
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => handleEdit(team)}>
                                                    تعديل الإعدادات
                                                </DropdownMenuItem>
                                                {canDeleteTeams && (
                                                    <>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem
                                                            className="text-destructive"
                                                            onClick={() => handleDeleteTeam(team.id)}
                                                        >
                                                            حذف الفريق
                                                        </DropdownMenuItem>
                                                    </>
                                                )}
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </div>

                                    {/* Members (Children) */}
                                    <CollapsibleContent>
                                        <div className="bg-muted/30">
                                            {members.length === 0 ? (
                                                <div className="flex items-center justify-center py-6 text-sm text-muted-foreground">
                                                    <span>لا يوجد أعضاء في هذا الفريق</span>
                                                    <Button
                                                        variant="link"
                                                        size="sm"
                                                        className="mr-2"
                                                        onClick={() => handleAddMembers(team)}
                                                    >
                                                        إضافة أعضاء
                                                    </Button>
                                                </div>
                                            ) : (
                                                members.map((member) => (
                                                    <div
                                                        key={member.id}
                                                        className="flex items-center gap-3 py-3 px-4 pr-16 hover:bg-muted/50 transition-colors border-t border-border/50"
                                                    >
                                                        <div className="relative shrink-0">
                                                            <Avatar className="h-8 w-8">
                                                                {member.avatar_url && (
                                                                    <AvatarImage src={member.avatar_url} />
                                                                )}
                                                                <AvatarFallback className="text-xs">
                                                                    {getInitials(member.full_name)}
                                                                </AvatarFallback>
                                                            </Avatar>
                                                            <span
                                                                className={cn(
                                                                    "absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-background",
                                                                    getStatusColor(member.status)
                                                                )}
                                                            />
                                                        </div>

                                                        <div className="flex-1 min-w-0">
                                                            <div className="flex items-center gap-2">
                                                                <span className="font-medium text-sm truncate">
                                                                    {member.full_name}
                                                                </span>
                                                                {!member.is_active && (
                                                                    <Badge variant="secondary" className="text-xs">
                                                                        غير نشط
                                                                    </Badge>
                                                                )}
                                                                {member.is_primary_manager && (
                                                                    <Badge variant="default" className="text-xs bg-warning hover:bg-warning">
                                                                        مدير رئيسي للفريق
                                                                    </Badge>
                                                                )}
                                                                {member.role_in_team && (
                                                                    <Badge 
                                                                        variant="outline" 
                                                                        className={cn(
                                                                            "text-xs",
                                                                            member.role_in_team === 'manager' && "border-warning/30 text-warning",
                                                                            member.role_in_team === 'agent' && "border-primary text-primary",
                                                                            member.role_in_team === 'member' && "border-border text-muted-foreground"
                                                                        )}
                                                                    >
                                                                        {getTeamRoleLabel(member.role_in_team)}
                                                                    </Badge>
                                                                )}
                                                            </div>
                                                            <p className="text-xs text-muted-foreground truncate">
                                                                {member.email}
                                                            </p>
                                                        </div>

                                                        <div className="flex items-center gap-2 shrink-0">
                                                            <Badge variant={getRoleBadgeVariant(member.role)} className="text-xs">
                                                                {getRoleLabel(member.role)}
                                                            </Badge>
                                                            <div className="flex items-center gap-3 text-xs text-muted-foreground">
                                                                <div className="flex items-center gap-1">
                                                                    <Ticket className="h-3 w-3" />
                                                                    <span>{member.assigned_tickets_count || 0}</span>
                                                                </div>
                                                                <div className="flex items-center gap-1">
                                                                    <CheckCircle className="h-3 w-3" />
                                                                    <span>{member.resolved_tickets_count || 0}</span>
                                                                </div>
                                                                <div className="flex items-center gap-1">
                                                                    <Clock className="h-3 w-3" />
                                                                    <span>{member.avg_response_minutes || 0}د</span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <DropdownMenu>
                                                            <DropdownMenuTrigger asChild>
                                                                <Button variant="ghost" className="h-8 w-8 p-0">
                                                                    <MoreHorizontal className="h-4 w-4" />
                                                                </Button>
                                                            </DropdownMenuTrigger>
                                                            <DropdownMenuContent align="end">
                                                                <DropdownMenuLabel>إجراءات</DropdownMenuLabel>
                                                                <DropdownMenuItem
                                                                    onClick={() => navigator.clipboard.writeText(member.id)}
                                                                >
                                                                    نسخ المعرف
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    onClick={() => navigator.clipboard.writeText(member.email)}
                                                                >
                                                                    نسخ البريد الإلكتروني
                                                                </DropdownMenuItem>
                                                                <DropdownMenuSeparator />
                                                                <DropdownMenuItem
                                                                    onClick={() => handleUpdateRole(team.id, member)}
                                                                >
                                                                    <Edit3 className="h-4 w-4 ml-2" />
                                                                    تحديث الدور
                                                                </DropdownMenuItem>
                                                                <DropdownMenuItem
                                                                    className="text-destructive"
                                                                    onClick={() => handleRemoveMember(team.id, member.id)}
                                                                >
                                                                    <UserMinus className="h-4 w-4 ml-2" />
                                                                    إزالة من الفريق
                                                                </DropdownMenuItem>
                                                            </DropdownMenuContent>
                                                        </DropdownMenu>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </CollapsibleContent>
                                </Collapsible>
                            )
                        })}
                    </div>
                )}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
                <div className="flex items-center justify-between">
                    <div className="text-sm text-muted-foreground">
                        صفحة {page} من {totalPages} • عرض {teams.length} من {total} فريق
                    </div>
                    <div className="flex gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPage(p => Math.max(1, p - 1))}
                            disabled={page === 1 || loading}
                        >
                            السابق
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                            disabled={page >= totalPages || loading}
                        >
                            التالي
                        </Button>
                    </div>
                </div>
            )}

            <CreateTeamModal
                tenant={tenant}
                open={createModalOpen}
                onOpenChange={setCreateModalOpen}
                onSuccess={fetchTeams}
            />

            <EditTeamModal
                tenant={tenant}
                team={selectedTeam}
                open={editModalOpen}
                onOpenChange={setEditModalOpen}
                onSuccess={fetchTeams}
            />

            {teamForMembers && (
                <AddTeamMembersModal
                    tenant={tenant}
                    team={teamForMembers}
                    open={addMembersModalOpen}
                    onOpenChange={(open) => {
                        setAddMembersModalOpen(open)
                        if (!open) setTeamForMembers(null)
                    }}
                    onSuccess={async () => {
                        // Capture team ID before modal closes
                        const teamId = teamForMembers?.id
                        if (teamId) {
                            setTeamMembers(prev => {
                                const next = { ...prev }
                                delete next[teamId]
                                return next
                            })
                            await loadTeamMembers(teamId, true)
                        }
                        fetchTeams()
                    }}
                />
            )}

            {memberForRoleUpdate && teamForRoleUpdate && (
                <UpdateMemberRoleModal
                    tenant={tenant}
                    teamId={teamForRoleUpdate}
                    member={memberForRoleUpdate}
                    open={updateRoleModalOpen}
                    onOpenChange={(open) => {
                        setUpdateRoleModalOpen(open)
                        if (!open) {
                            setMemberForRoleUpdate(null)
                            setTeamForRoleUpdate(null)
                        }
                    }}
                    onSuccess={handleRoleUpdateSuccess}
                />
            )}
        </div>
    )
}
