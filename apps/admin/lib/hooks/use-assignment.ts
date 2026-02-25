
import { useState } from 'react'
import { useToast } from '@/components/ui/use-toast'
import { useAuth } from '@/app/providers'

interface UseAssignmentOptions {
    ticketId: string
    onAssign?: (assigneeId: string, teamId?: string) => void
}

export function useAssignment({ ticketId, onAssign }: UseAssignmentOptions) {
    const [isLoading, setIsLoading] = useState(false)
    const { toast } = useToast()
    const { user } = useAuth()

    // Assign ticket to a specific agent/team
    const assignTicket = async (assigneeId: string | null, teamId: string | null) => {
        setIsLoading(true)
        try {
            const response = await fetch(`/api/tickets/${ticketId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    assignee_id: assigneeId,
                    team_id: teamId,
                    // If unassigning (assigneeId is null), we might want to set status to 'open' or 'pending'
                    // If assigning, usually 'in_progress' or keep as is.
                    // For now, we leave status update to the backend or separate logic, 
                    // unless we want to enforce status change on assignment.
                    status: assigneeId ? 'in_progress' : undefined
                })
            })

            if (!response.ok) {
                throw new Error('Failed to assign ticket')
            }

            const data = await response.json()

            toast({
                title: 'تم تعيين التذكرة بنجاح',
                description: 'تم تحديث مسؤول التذكرة',
                variant: 'success'
            })

            if (onAssign && assigneeId) {
                onAssign(assigneeId, teamId || undefined)
            }

            return data
        } catch (error) {
            console.error('Assignment error:', error)
            toast({
                title: 'خطأ في التعيين',
                description: 'حدث خطأ أثناء محاولة تعيين التذكرة',
                variant: 'destructive'
            })
            throw error
        } finally {
            setIsLoading(false)
        }
    }

    // Claim ticket (assign to self)
    const claimTicket = async () => {
        if (!user?.id) return

        setIsLoading(true)
        try {
            const response = await fetch(`/api/agent/tickets/claim`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ticket_id: ticketId
                })
            })

            if (!response.ok) {
                const errorData = await response.json()
                throw new Error(errorData.error || 'Failed to claim ticket')
            }

            const data = await response.json()

            toast({
                title: 'تم استلام التذكرة',
                description: 'أصبحت أنت المسؤول عن هذه التذكرة الآن',
                variant: 'success'
            })

            if (onAssign) {
                onAssign(user.id)
            }

            return data
        } catch (error: unknown) {
            console.error('Claim error:', error)
            toast({
                title: 'فشل استلام التذكرة',
                description: error instanceof Error ? error.message : 'حدث خطأ أثناء محاولة استلام التذكرة',
                variant: 'destructive'
            })
            throw error
        } finally {
            setIsLoading(false)
        }
    }

    return {
        assignTicket,
        claimTicket,
        isLoading
    }
}
