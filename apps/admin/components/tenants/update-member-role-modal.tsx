"use client"

import { useState } from "react"
import { Edit3, Crown, AlertTriangle, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/components/ui/use-toast"
import { Tenant } from "@/lib/types/tenant"
import { useEffect } from "react"

interface TeamMember {
    id: string
    full_name: string
    email: string
    role: string
    avatar_url?: string
    is_active: boolean
    is_primary_manager?: boolean
    role_in_team?: string
}

interface UpdateMemberRoleModalProps {
    tenant: Tenant
    teamId: string
    member: TeamMember | null
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function UpdateMemberRoleModal({
    tenant,
    teamId,
    member,
    open,
    onOpenChange,
    onSuccess
}: UpdateMemberRoleModalProps) {
    const { toast } = useToast()
    const [roleInTeam, setRoleInTeam] = useState<'member' | 'agent' | 'manager'>('member')
    const [isPrimaryManager, setIsPrimaryManager] = useState(false)
    const [updating, setUpdating] = useState(false)

    // Initialize state when modal opens with a new member
    useEffect(() => {
        if (open && member) {
            setRoleInTeam((member.role_in_team as 'member' | 'agent' | 'manager') || 'member')
            setIsPrimaryManager(member.is_primary_manager || false)
        }
    }, [open, member?.id])

    const handleUpdateRole = async () => {
        if (!member) return

        try {
            setUpdating(true)
            const response = await fetch(
                `/api/admin/tenants/${tenant.id}/teams/${teamId}/members`,
                {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        user_id: member.id,
                        role_in_team: roleInTeam,
                        is_primary_manager: isPrimaryManager && roleInTeam === 'manager'
                    })
                }
            )

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || "Failed to update role")
            }

            const data = await response.json()

            toast({
                title: "تم بنجاح",
                description: data.warning 
                    ? `تم تحديث الدور. ${data.warning}`
                    : "تم تحديث دور العضو بنجاح"
            })

            onSuccess()
            onOpenChange(false)
        } catch (error) {
            toast({
                title: "خطأ",
                description: error instanceof Error ? error.message : "فشل تحديث الدور",
                variant: "destructive"
            })
        } finally {
            setUpdating(false)
        }
    }

    if (!member) return null

    const canBeManager = member.role === 'support_manager'
    const isCurrentlyManager = roleInTeam === 'manager'

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Edit3 className="h-5 w-5" />
                        تحديث دور العضو
                    </DialogTitle>
                    <DialogDescription>
                        تحديث دور {member.full_name} في الفريق
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-6 py-4">
                    {/* Member Info */}
                    <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                        <div className="flex-1">
                            <p className="font-medium">{member.full_name}</p>
                            <p className="text-sm text-muted-foreground">{member.email}</p>
                        </div>
                        <div className="flex flex-col gap-1 items-end">
                            {member.is_primary_manager && (
                                <Badge variant="default" className="bg-amber-500">مدير رئيسي</Badge>
                            )}
                            {member.role_in_team && (
                                <Badge variant="outline">
                                    {member.role_in_team === 'manager' ? 'مدير' :
                                     member.role_in_team === 'agent' ? 'وكيل' : 'عضو'}
                                </Badge>
                            )}
                        </div>
                    </div>

                    {/* Role Selection */}
                    <div className="space-y-2">
                        <Label htmlFor="role-select">الدور في الفريق</Label>
                        <Select
                            value={roleInTeam}
                            onValueChange={(value: 'member' | 'agent' | 'manager') => {
                                setRoleInTeam(value)
                                // Reset primary manager if not manager
                                if (value !== 'manager') {
                                    setIsPrimaryManager(false)
                                }
                            }}
                        >
                            <SelectTrigger id="role-select">
                                <SelectValue placeholder="اختر الدور" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="agent">وكيل الفريق</SelectItem>
                                {canBeManager ? (
                                    <SelectItem value="manager">مدير الفريق</SelectItem>
                                ) : (
                                    <SelectItem value="manager" disabled>
                                        <span className="text-muted-foreground">مدير الفريق (يتطلب مدير دعم)</span>
                                    </SelectItem>
                                )}
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Primary Manager Toggle */}
                    {roleInTeam === 'manager' && (
                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <Label htmlFor="primary-manager" className="flex items-center gap-2">
                                    <Crown className="h-4 w-4 text-amber-500" />
                                    مدير رئيسي للفريق
                                </Label>
                                <Switch
                                    id="primary-manager"
                                    checked={isPrimaryManager}
                                    onCheckedChange={setIsPrimaryManager}
                                />
                            </div>
                            <p className="text-xs text-muted-foreground">
                                {isPrimaryManager
                                    ? 'سيتم تعيين هذا العضو كمدير رئيسي للفريق'
                                    : 'سيكون العضو مديراً بدون صلاحيات رئيسية'}
                            </p>
                            {isPrimaryManager && !member.is_primary_manager && (
                                <Alert variant="destructive" className="mt-2 py-2">
                                    <AlertTriangle className="h-4 w-4" />
                                    <AlertDescription className="text-xs">
                                        إذا كان هناك مدير رئيسي حالياً، سيتم تحويله إلى مدير عادي واستبداله بهذا العضو
                                    </AlertDescription>
                                </Alert>
                            )}
                        </div>
                    )}

                    {/* Manager restriction warning */}
                    {!canBeManager && isCurrentlyManager && (
                        <Alert variant="destructive" className="py-2">
                            <AlertTriangle className="h-4 w-4" />
                            <AlertDescription className="text-xs">
                                هذا العضو لا يمكن أن يكون مديراً للفريق لأنه ليس مدير دعم للشركة.
                                يجب أن يكون المستخدم مدير دعم ليصبح مدير فريق.
                            </AlertDescription>
                        </Alert>
                    )}
                </div>

                <DialogFooter>
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        disabled={updating}
                    >
                        إلغاء
                    </Button>
                    <Button
                        onClick={handleUpdateRole}
                        disabled={updating || (roleInTeam === (member?.role_in_team || 'member') && isPrimaryManager === (member?.is_primary_manager || false))}
                    >
                        {updating ? (
                            <>
                                <Loader2 className="h-4 w-4 ml-2 animate-spin" />
                                جاري التحديث...
                            </>
                        ) : (
                            <>
                                <Edit3 className="h-4 w-4 ml-2" />
                                تحديث الدور
                            </>
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
