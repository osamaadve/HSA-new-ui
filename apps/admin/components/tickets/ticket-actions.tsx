"use client"

import { useState, useEffect } from "react"
import { MoreHorizontal, Eye, UserPlus, Edit, CheckCircle, XCircle, ArrowUpRight, MessageSquare, Sparkles } from "lucide-react"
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
import { Ticket } from "@/lib/types/ticket"
import { useToast } from "@/components/ui/use-toast"
import { useRouter } from "next/navigation"
import { EscalateTicketModal } from "./escalate-ticket-modal"
import { RequestManagerReviewButton } from "./request-manager-review-button"
import { MarkSolvedModal } from "./mark-solved-modal"

interface TicketActionsProps {
    ticket: Ticket
    onUpdate: () => void
}

export function TicketActions({ ticket, onUpdate }: TicketActionsProps) {
    const [showCloseDialog, setShowCloseDialog] = useState(false)
    const [showEscalateModal, setShowEscalateModal] = useState(false)
    const [showSolvedModal, setShowSolvedModal] = useState(false)
    const [canEscalate, setCanEscalate] = useState(false)
    const [loading, setLoading] = useState(false)
    const { toast } = useToast()
    const router = useRouter()

    // Check if user can escalate this ticket
    useEffect(() => {
        const checkEscalationPermission = async () => {
            if (ticket.team_id && ticket.status !== 'closed' && ticket.status !== 'resolved') {
                try {
                    const response = await fetch(`/api/agent/tickets/${ticket.id}/escalation-targets`)
                    if (response.ok) {
                        const data = await response.json()
                        setCanEscalate(data.can_escalate && data.targets?.length > 0)
                    }
                } catch (error) {
                    console.error('Error checking escalation permission:', error)
                }
            }
        }
        checkEscalationPermission()
    }, [ticket.id, ticket.team_id, ticket.status])

    const handleMarkSolved = async (solutionSummary: string) => {
        try {
            setLoading(true)
            const response = await fetch(`/api/tickets/${ticket.id}/status`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    new_status: "solved",
                    solution_summary: solutionSummary
                }),
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || "Failed to mark as solved")
            }

            toast({
                title: "Success",
                description: "Ticket marked as solved. Client will be notified to evaluate.",
                variant: "success",
            })
            setShowSolvedModal(false)
            onUpdate()
        } catch (error: unknown) {
            console.error("Error marking ticket as solved:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to mark ticket as solved",
                variant: "destructive",
            })
            throw error
        } finally {
            setLoading(false)
        }
    }

    const handleStatusChange = async (newStatus: string, reason?: string) => {
        try {
            setLoading(true)
            const response = await fetch(`/api/tickets/${ticket.id}/status`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    new_status: newStatus,
                    reason: reason
                }),
            })

            if (!response.ok) {
                const error = await response.json()
                throw new Error(error.error || "Failed to update ticket status")
            }

            toast({
                title: "Success",
                description: `Ticket ${newStatus === "closed" ? "closed" : "status updated"}`,
                variant: "success",
            })
            setShowCloseDialog(false)
            onUpdate()
        } catch (error: unknown) {
            console.error("Error updating ticket status:", error)
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to update ticket status",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    const handleAssignToMe = async () => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tickets/${ticket.id}/assign`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ assign_to_current_user: true }),
            })

            if (!response.ok) throw new Error("Failed to assign ticket")

            toast({
                title: "Success",
                description: "Ticket assigned to you",
                variant: "success",
            })
            onUpdate()
        } catch (error) {
            console.error("Error assigning ticket:", error)
            toast({
                title: "Error",
                description: "Failed to assign ticket",
                variant: "destructive",
            })
        } finally {
            setLoading(false)
        }
    }

    const handleViewDetails = () => {
        router.push(`/tickets/${ticket.id}`)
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
                    <DropdownMenuItem onClick={handleViewDetails}>
                        <Eye className="me-2 h-4 w-4" />
                        View Details
                    </DropdownMenuItem>
                    {!ticket.assignee_id && (
                        <DropdownMenuItem onClick={handleAssignToMe}>
                            <UserPlus className="me-2 h-4 w-4" />
                            Assign to Me
                        </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    {ticket.status === "in_progress" && (
                        <DropdownMenuItem onClick={() => setShowSolvedModal(true)}>
                            <Sparkles className="me-2 h-4 w-4" />
                            Mark as Solved
                        </DropdownMenuItem>
                    )}
                    {/* Don't allow direct close if ticket is solved/resolved - client must evaluate */}
                    {ticket.status !== "closed" && ticket.status !== "solved" && ticket.status !== "resolved" && (
                        <DropdownMenuItem onClick={() => setShowCloseDialog(true)}>
                            <XCircle className="me-2 h-4 w-4" />
                            Close Ticket
                        </DropdownMenuItem>
                    )}
                    {canEscalate && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => setShowEscalateModal(true)}>
                                <ArrowUpRight className="me-2 h-4 w-4" />
                                تصعيد إلى فريق آخر
                            </DropdownMenuItem>
                        </>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>

            <Dialog open={showCloseDialog} onOpenChange={setShowCloseDialog}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Close Ticket?</DialogTitle>
                        <DialogDescription>
                            Are you sure you want to close ticket <strong>{ticket.ticket_number}</strong>?
                            This action can be reversed later if needed.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setShowCloseDialog(false)}>
                            Cancel
                        </Button>
                        <Button onClick={() => handleStatusChange("closed")} disabled={loading}>
                            {loading ? "Closing..." : "Close Ticket"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Escalate Modal */}
            <EscalateTicketModal
                ticket={{
                    id: ticket.id,
                    ticket_number: ticket.ticket_number,
                    subject: ticket.subject,
                    team_id: ticket.team_id,
                }}
                open={showEscalateModal}
                onOpenChange={setShowEscalateModal}
                onSuccess={onUpdate}
            />

            {/* Mark as Solved Modal */}
            <MarkSolvedModal
                ticketId={ticket.id}
                ticketNumber={ticket.ticket_number}
                open={showSolvedModal}
                onOpenChange={setShowSolvedModal}
                onSubmit={handleMarkSolved}
            />
        </>
    )
}
