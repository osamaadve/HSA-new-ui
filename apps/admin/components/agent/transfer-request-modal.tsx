'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Loader2, ArrowLeftRight, User } from 'lucide-react'
import { useToast } from '@/components/ui/use-toast'

interface Agent {
    id: string
    full_name: string
    email: string
    team_id: string | null
    team_name: string | null
}

interface TransferRequestModalProps {
    ticketId: string
    ticketNumber: string
    open: boolean
    onOpenChange: (open: boolean) => void
    onSuccess: () => void
}

export function TransferRequestModal({
    ticketId,
    ticketNumber,
    open,
    onOpenChange,
    onSuccess
}: TransferRequestModalProps) {
    const [agents, setAgents] = useState<Agent[]>([])
    const [selectedAgentId, setSelectedAgentId] = useState<string>('')
    const [reason, setReason] = useState('')
    const [loading, setLoading] = useState(false)
    const [loadingAgents, setLoadingAgents] = useState(false)
    const { toast } = useToast()

    // Fetch agents when modal opens
    useEffect(() => {
        if (open) {
            fetchAgents()
        } else {
            // Reset form when closed
            setSelectedAgentId('')
            setReason('')
        }
    }, [open])

    const fetchAgents = async () => {
        setLoadingAgents(true)
        try {
            const response = await fetch('/api/agent/users/agents')
            const data = await response.json()
            if (data.success && data.agents) {
                setAgents(data.agents)
            } else {
                toast({ title: 'خطأ', description: 'فشل في جلب قائمة الموظفين', variant: 'destructive' })
            }
        } catch (error) {
            console.error('Error fetching agents:', error)
            toast({ title: 'خطأ', description: 'حدث خطأ في جلب قائمة الموظفين', variant: 'destructive' })
        } finally {
            setLoadingAgents(false)
        }
    }

    const handleSubmit = async () => {
        if (!selectedAgentId) {
            toast({ title: 'تنبيه', description: 'يرجى اختيار الموظف المستهدف', variant: 'destructive' })
            return
        }
        if (!reason.trim()) {
            toast({ title: 'تنبيه', description: 'يرجى إدخال سبب التحويل', variant: 'destructive' })
            return
        }

        setLoading(true)
        try {
            const response = await fetch('/api/agent/transfer/request', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ticket_id: ticketId,
                    to_agent_id: selectedAgentId,
                    reason: reason.trim()
                })
            })

            const data = await response.json()

            if (data.success) {
                toast({ title: 'نجاح', description: 'تم إرسال طلب التحويل بنجاح' })
                onOpenChange(false)
                onSuccess()
            } else {
                toast({ title: 'خطأ', description: data.error || 'فشل في إرسال الطلب', variant: 'destructive' })
            }
        } catch (error) {
            console.error('Error submitting transfer:', error)
            toast({ title: 'خطأ', description: 'حدث خطأ في إرسال الطلب', variant: 'destructive' })
        } finally {
            setLoading(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[425px]" dir="rtl">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <ArrowLeftRight className="h-5 w-5" />
                        تحويل التذكرة {ticketNumber}
                    </DialogTitle>
                    <DialogDescription>
                        اختر الموظف الذي تريد تحويل التذكرة إليه وأدخل السبب
                    </DialogDescription>
                </DialogHeader>

                <div className="grid gap-4 py-4">
                    {/* Agent Selection */}
                    <div className="grid gap-2">
                        <Label htmlFor="agent">الموظف المستهدف *</Label>
                        {loadingAgents ? (
                            <div className="flex items-center justify-center h-10 border rounded-md">
                                <Loader2 className="h-4 w-4 animate-spin" />
                            </div>
                        ) : (
                            <Select value={selectedAgentId} onValueChange={setSelectedAgentId}>
                                <SelectTrigger id="agent">
                                    <SelectValue placeholder="اختر الموظف" />
                                </SelectTrigger>
                                <SelectContent>
                                    {agents.map((agent) => (
                                        <SelectItem key={agent.id} value={agent.id}>
                                            <div className="flex items-center gap-2">
                                                <User className="h-4 w-4 text-muted-foreground" />
                                                <span>{agent.full_name}</span>
                                                {agent.team_name && (
                                                    <span className="text-xs text-muted-foreground">
                                                        ({agent.team_name})
                                                    </span>
                                                )}
                                            </div>
                                        </SelectItem>
                                    ))}
                                    {agents.length === 0 && (
                                        <div className="p-2 text-sm text-muted-foreground text-center">
                                            لا يوجد موظفين متاحين
                                        </div>
                                    )}
                                </SelectContent>
                            </Select>
                        )}
                    </div>

                    {/* Reason */}
                    <div className="grid gap-2">
                        <Label htmlFor="reason">سبب التحويل * (ملاحظة داخلية)</Label>
                        <Textarea
                            id="reason"
                            placeholder="أدخل سبب التحويل..."
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            rows={3}
                            className="resize-none"
                        />
                        <p className="text-xs text-muted-foreground">
                            سيتم تسجيل هذا السبب كملاحظة داخلية في التذكرة
                        </p>
                    </div>
                </div>

                <DialogFooter className="gap-2 sm:gap-0">
                    <Button
                        variant="outline"
                        onClick={() => onOpenChange(false)}
                        disabled={loading}
                    >
                        إلغاء
                    </Button>
                    <Button
                        onClick={handleSubmit}
                        disabled={loading || !selectedAgentId || !reason.trim()}
                    >
                        {loading && <Loader2 className="ms-2 h-4 w-4 animate-spin" />}
                        إرسال طلب التحويل
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
