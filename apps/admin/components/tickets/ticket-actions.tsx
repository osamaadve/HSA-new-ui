"use client"

import { useState, useEffect } from "react"
import { MoreHorizontal, Eye, UserPlus, Edit, CheckCircle, XCircle, ArrowUpRight, MessageSquare } from "lucide-react"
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

interface TicketActionsProps {
    ticket: Ticket
    onUpdate: () => void
}

export function TicketActions({ ticket, onUpdate }: TicketActionsProps) {
    const [showCloseDialog, setShowCloseDialog] = useState(false)
    const [showEscalateModal, setShowEscalateModal] = useState(false)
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

    const handleStatusChange = async (newStatus: string) => {
        try {
            setLoading(true)
            const response = await fetch(`/api/admin/tickets/${ticket.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ status: newStatus }),
            })

            if (!response.ok) throw new Error("Failed to update ticket status")

            toast({
                title: "Success",
                description: `Ticket ${newStatus === "closed" ? "closed" : "status updated"}`,
                variant: "success",
            })
            setShowCloseDialog(false)
            onUpdate()
        } catch (error) {
            console.error("Error updating ticket status:", error)
            toast({
                title: "Error",
                description: "Failed to update ticket status",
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
                        <Eye className="mr-2 h-4 w-4" />
                        View Details
                    </DropdownMenuItem>
                    {!ticket.assignee_id && (
                        <DropdownMenuItem onClick={handleAssignToMe}>
                            <UserPlus className="mr-2 h-4 w-4" />
                            Assign to Me
                        </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    {ticket.status !== "resolved" && (
                        <DropdownMenuItem onClick={() => handleStatusChange("resolved")}>
                            <CheckCircle className="mr-2 h-4 w-4" />
                            Mark as Resolved
                        </DropdownMenuItem>
                    )}
                    {ticket.status !== "closed" && (
                        <DropdownMenuItem onClick={() => setShowCloseDialog(true)}>
                            <XCircle className="mr-2 h-4 w-4" />
                            Close Ticket
                        </DropdownMenuItem>
                    )}
                    {canEscalate && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => setShowEscalateModal(true)}>
                                <ArrowUpRight className="mr-2 h-4 w-4" />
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
        </>
    )
}
