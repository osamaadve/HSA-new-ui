"use client"

import { useState, useEffect } from "react"
import { UserCheck, UserX, MessageCircle, Clock, AlertCircle, Loader2, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { useToast } from "@/components/ui/use-toast"
import { formatDistanceToNow } from "date-fns"

interface HandoffRequest {
  handoff_id: string
  session_id: string
  status: string
  priority: string
  summary: string | null
  reason: string | null
  requested_at: string
  user_name: string | null
  user_email: string | null
  message_count: number
}

export default function LiveChatPage() {
  const [handoffs, setHandoffs] = useState<HandoffRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [processing, setProcessing] = useState<string | null>(null)
  const { toast } = useToast()

  useEffect(() => {
    fetchHandoffs()
    // Poll for new handoffs every 30 seconds
    const interval = setInterval(fetchHandoffs, 30000)
    return () => clearInterval(interval)
  }, [])

  const fetchHandoffs = async () => {
    try {
      const res = await fetch("/api/chat/handoff")
      const data = await res.json()
      
      if (!res.ok) {
        throw new Error(data.error || "Failed to fetch handoffs")
      }

      setHandoffs(data.handoffs || [])
    } catch (error: unknown) {
      console.error("Failed to fetch handoffs:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleAction = async (handoffId: string, action: "accept" | "decline") => {
    setProcessing(handoffId)
    try {
      const res = await fetch("/api/chat/handoff", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          handoff_id: handoffId,
          action,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || `Failed to ${action} handoff`)
      }

      toast({
        title: action === "accept" ? "Handoff accepted!" : "Handoff declined",
        description: action === "accept" 
          ? "You can now continue the conversation with the customer."
          : "The handoff request has been declined.",
      })

      // Remove from list
      setHandoffs((prev) => prev.filter((h) => h.handoff_id !== handoffId))

      // If accepted, redirect to chat (future: implement agent chat UI)
      if (action === "accept" && data.session_id) {
        // For now, just show success
        toast({
          title: "Ready to chat",
          description: "Agent chat interface coming soon. Session ID: " + data.session_id?.slice(0, 8),
        })
      }
    } catch (error: unknown) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : 'An error occurred',
        variant: "destructive",
      })
    } finally {
      setProcessing(null)
    }
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "urgent":
        return "destructive"
      case "high":
        return "default"
      case "normal":
        return "secondary"
      default:
        return "outline"
    }
  }

  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <MessageCircle className="h-6 w-6" />
            Live Chat Queue
          </h1>
          <p className="text-muted-foreground">
            Customers requesting to speak with a human agent
          </p>
        </div>
        <Button variant="outline" onClick={fetchHandoffs} disabled={loading}>
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      ) : handoffs.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <AlertCircle className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
            <p className="text-muted-foreground">No pending handoff requests</p>
            <p className="text-sm text-muted-foreground mt-1">
              New requests will appear here automatically
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {handoffs.map((handoff) => (
            <Card key={handoff.handoff_id} className="relative overflow-hidden">
              {/* Priority indicator */}
              {handoff.priority === "urgent" && (
                <div className="absolute top-0 left-0 w-1 h-full bg-destructive" />
              )}
              {handoff.priority === "high" && (
                <div className="absolute top-0 left-0 w-1 h-full bg-orange-500" />
              )}

              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-lg">
                      {handoff.user_name || "Anonymous Customer"}
                    </CardTitle>
                    {handoff.user_email && (
                      <p className="text-sm text-muted-foreground">
                        {handoff.user_email}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={getPriorityColor(handoff.priority) as "default" | "secondary" | "destructive" | "outline" | "success" | null | undefined}>
                      {handoff.priority}
                    </Badge>
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatDistanceToNow(new Date(handoff.requested_at), { addSuffix: true })}
                    </span>
                  </div>
                </div>
              </CardHeader>

              <CardContent>
                <div className="space-y-3">
                  {/* Summary/Reason */}
                  {(handoff.summary || handoff.reason) && (
                    <div className="bg-muted/50 rounded p-3 text-sm">
                      <p className="font-medium mb-1">Customer's first message:</p>
                      <p className="text-muted-foreground">
                        {handoff.summary || handoff.reason}
                      </p>
                    </div>
                  )}

                  {/* Stats */}
                  <div className="flex items-center gap-4 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <MessageCircle className="h-4 w-4" />
                      {handoff.message_count} messages in chat
                    </span>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 pt-2">
                    <Button
                      onClick={() => handleAction(handoff.handoff_id, "accept")}
                      disabled={processing === handoff.handoff_id}
                      className="flex-1"
                    >
                      {processing === handoff.handoff_id ? (
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      ) : (
                        <UserCheck className="h-4 w-4 mr-2" />
                      )}
                      Accept
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => handleAction(handoff.handoff_id, "decline")}
                      disabled={processing === handoff.handoff_id}
                    >
                      <UserX className="h-4 w-4 mr-2" />
                      Decline
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
