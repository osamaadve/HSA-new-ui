
import { useState, useEffect } from 'react'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Search, Loader2, Users, User, CheckCircle2 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Agent {
    id: string
    name: string
    email: string
    avatar_url?: string
    role: string
    stats?: {
        current_load: number
        max_load: number
    }
    status?: 'online' | 'busy' | 'offline' | 'break'
    team_name?: string
}

interface TicketAssignmentDialogProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    onAssign: (assigneeId: string) => Promise<void>
    currentAssigneeId?: string
}

export function TicketAssignmentDialog({
    open,
    onOpenChange,
    onAssign,
    currentAssigneeId
}: TicketAssignmentDialogProps) {
    const [agents, setAgents] = useState<Agent[]>([])
    const [loading, setLoading] = useState(false)
    const [assigning, setAssigning] = useState(false)
    const [searchQuery, setSearchQuery] = useState('')
    const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null)

    // Load agents when dialog opens
    useEffect(() => {
        if (open) {
            loadAgents()
            setSelectedAgentId(null)
            setSearchQuery('')
        }
    }, [open])

    const loadAgents = async () => {
        try {
            setLoading(true)
            // We use the manager team API to get agents with their workload stats
            const response = await fetch('/api/manager/team?days=7')
            if (response.ok) {
                const data = await response.json()
                setAgents(data.data || [])
            }
        } catch (error) {
            console.error('Failed to load agents:', error)
        } finally {
            setLoading(false)
        }
    }

    const handleAssign = async () => {
        if (!selectedAgentId) return

        try {
            setAssigning(true)
            await onAssign(selectedAgentId)
            onOpenChange(false)
        } catch (error) {
            // Error handling is done by parent/hook
        } finally {
            setAssigning(false)
        }
    }

    const filteredAgents = agents.filter(agent =>
        agent.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        agent.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        agent.team_name?.toLowerCase().includes(searchQuery.toLowerCase())
    )

    const getLoadColor = (current: number, max: number) => {
        const usage = (current / max) * 100
        if (usage >= 90) return 'text-destructive'
        if (usage >= 70) return 'text-amber-500'
        return 'text-emerald-500'
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle>تعيين التذكرة</DialogTitle>
                    <DialogDescription>
                        اختر موظفاً لإسناد التذكرة إليه. يمكنك رؤية حمل العمل الحالي لكل موظف.
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-4">
                    <div className="relative">
                        <Search className="absolute right-3 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="بحث عن موظف..."
                            className="pr-9"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                        />
                    </div>

                    <ScrollArea className="h-[300px] border rounded-md p-2">
                        {loading ? (
                            <div className="flex justify-center items-center h-full">
                                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                            </div>
                        ) : filteredAgents.length > 0 ? (
                            <div className="space-y-2">
                                {filteredAgents.map((agent) => {
                                    const isSelected = selectedAgentId === agent.id
                                    const isCurrent = currentAssigneeId === agent.id

                                    return (
                                        <div
                                            key={agent.id}
                                            className={cn(
                                                "flex items-center justify-between p-3 rounded-lg cursor-pointer transition-colors border",
                                                isSelected
                                                    ? "bg-primary/5 border-primary"
                                                    : "hover:bg-muted/50 border-transparent",
                                                isCurrent && "opacity-60 bg-muted"
                                            )}
                                            onClick={() => !isCurrent && setSelectedAgentId(agent.id)}
                                        >
                                            <div className="flex items-center gap-3">
                                                <Avatar className="h-9 w-9">
                                                    <AvatarImage src={agent.avatar_url} />
                                                    <AvatarFallback>
                                                        {agent.name.charAt(0)}
                                                    </AvatarFallback>
                                                </Avatar>
                                                <div>
                                                    <p className="font-medium text-sm flex items-center gap-2">
                                                        {agent.name}
                                                        {isCurrent && (
                                                            <span className="text-[10px] bg-muted-foreground/20 px-1.5 py-0.5 rounded text-muted-foreground">
                                                                الحالي
                                                            </span>
                                                        )}
                                                    </p>
                                                    <p className="text-xs text-muted-foreground flex items-center gap-2">
                                                        <span className="flex items-center gap-1">
                                                            <Users className="h-3 w-3" />
                                                            {agent.team_name || 'بدون فريق'}
                                                        </span>
                                                        •
                                                        <span>{agent.email}</span>
                                                    </p>
                                                </div>
                                            </div>

                                            {agent.stats && (
                                                <div className="text-right">
                                                    <div className={cn("text-xs font-medium", getLoadColor(agent.stats.current_load, agent.stats.max_load))}>
                                                        {agent.stats.current_load} / {agent.stats.max_load}
                                                    </div>
                                                    <div className="text-[10px] text-muted-foreground">
                                                        تذكرة نشطة
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )
                                })}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                                <User className="h-8 w-8 mb-2 opacity-50" />
                                <p>لم يتم العثور على موظفين</p>
                            </div>
                        )}
                    </ScrollArea>
                </div>

                <DialogFooter>
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        disabled={assigning}
                    >
                        إلغاء
                    </Button>
                    <Button
                        onClick={handleAssign}
                        disabled={!selectedAgentId || assigning}
                    >
                        {assigning && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                        تأكيد التعيين
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
