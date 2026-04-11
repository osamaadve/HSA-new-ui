"use client"

import { useState, useEffect } from "react"
import { Ticket, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { useToast } from "@/components/ui/use-toast"

interface CreateTicketDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  sessionId: string
  initialSubject?: string
  onSuccess?: (ticketId: string, ticketNumber?: string) => void
}

interface Priority {
  id: string
  name: string
  level: number
}

interface Category {
  id: string
  name: string
}

export function CreateTicketDialog({
  open,
  onOpenChange,
  sessionId,
  initialSubject = "",
  onSuccess,
}: CreateTicketDialogProps) {
  const [loading, setLoading] = useState(false)
  const [subject, setSubject] = useState(initialSubject)
  const [description, setDescription] = useState("")
  const [priorityId, setPriorityId] = useState("")
  const [categoryId, setCategoryId] = useState("")
  const [priorities, setPriorities] = useState<Priority[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loadingOptions, setLoadingOptions] = useState(true)
  const { toast } = useToast()

  // Fetch priorities and categories
  useEffect(() => {
    if (open) {
      fetchOptions()
    }
  }, [open])

  const fetchOptions = async () => {
    setLoadingOptions(true)
    try {
      // Fetch priorities
      const prioritiesRes = await fetch("/api/priorities")
      if (prioritiesRes.ok) {
        const prioritiesData = await prioritiesRes.json()
        setPriorities(prioritiesData.data || [])
        // Set default priority (normal)
        const normalPriority = prioritiesData.data?.find((p: Priority) => p.level === 2)
        if (normalPriority) setPriorityId(normalPriority.id)
      }

      // Fetch categories
      const categoriesRes = await fetch("/api/categories")
      if (categoriesRes.ok) {
        const categoriesData = await categoriesRes.json()
        setCategories(categoriesData.data || [])
      }
    } catch {
      console.error("Failed to fetch options")
    } finally {
      setLoadingOptions(false)
    }
  }

  const handleSubmit = async () => {
    if (!subject.trim()) {
      toast({
        title: "Subject required",
        description: "Please enter a subject for the ticket",
        variant: "destructive",
      })
      return
    }

    if (!priorityId || !categoryId) {
      toast({
        title: "Required fields",
        description: "Please select a priority and category",
        variant: "destructive",
      })
      return
    }

    setLoading(true)

    try {
      const res = await fetch("/api/chat/create-ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          subject: subject.trim(),
          description: description.trim(),
          priority_id: priorityId,
          category_id: categoryId,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || "Failed to create ticket")
      }

      const ticketNumber = data.ticket?.ticket_number || data.ticket?.id?.slice(0, 8)
      toast({
        title: "Ticket created!",
        description: `Ticket #${ticketNumber} has been created.`,
      })

      onSuccess?.(data.ticket?.id, ticketNumber)
      onOpenChange(false)

      // Reset form
      setSubject("")
      setDescription("")
    } catch (error: unknown) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to create ticket",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Ticket className="h-5 w-5" />
            Create Support Ticket
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {loadingOptions ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="subject">Subject *</Label>
                <Input
                  id="subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief description of your issue"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Additional details</Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Any additional context (chat history will be included automatically)"
                  rows={3}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Priority *</Label>
                  <Select value={priorityId} onValueChange={setPriorityId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select priority" />
                    </SelectTrigger>
                    <SelectContent>
                      {priorities.map((priority) => (
                        <SelectItem key={priority.id} value={priority.id}>
                          {priority.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Category *</Label>
                  <Select value={categoryId} onValueChange={setCategoryId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select category" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          {category.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <p className="text-xs text-muted-foreground">
                * Your chat conversation will be automatically included in the ticket.
              </p>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={loading || loadingOptions}>
            {loading && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            Create Ticket
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
