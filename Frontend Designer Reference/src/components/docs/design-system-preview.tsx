"use client"

import * as React from "react"
import { AlertTriangle, Loader, ShieldCheck, Sparkles } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SelectField, SelectItem } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  StatCard,
} from "@/components/ui/card"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "@/components/ui/use-toast"
import {
  Modal,
  ModalContent,
  ModalDescription,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  ModalTrigger,
} from "@/components/ui/modal"
import {
  DataTable,
  type TableColumn,
  type TablePagination,
  type TableSelection,
  type TableSorting,
} from "@/components/ui/table"
import { Pagination as StandalonePagination } from "@/components/ui/pagination"


type TicketRow = {
  id: string
  ticket_number: string
  title: string
  status: "new" | "open" | "in_progress" | "resolved" | "closed"
  priority: "low" | "medium" | "high" | "urgent"
  customer: { name: string; email: string }
  assignee?: { name: string }
  team?: string
  created_at: string
  sla_deadline: string
}

const TICKET_DATA: TicketRow[] = [
  {
    id: "1",
    ticket_number: "TCK-4209",
    title: "Checkout errors for EU customers",
    status: "in_progress",
    priority: "urgent",
    customer: { name: "Olivia Martin", email: "olivia@hsa.co" },
    assignee: { name: "Alex Rivera" },
    team: "Payments",
    created_at: "2025-11-24T09:15:00Z",
    sla_deadline: "2025-11-24T13:15:00Z",
  },
  {
    id: "2",
    ticket_number: "TCK-4217",
    title: "Slack integration timed out",
    status: "open",
    priority: "high",
    customer: { name: "Delta Health", email: "support@delta.io" },
    assignee: { name: "Priya Patel" },
    team: "Integrations",
    created_at: "2025-11-23T15:00:00Z",
    sla_deadline: "2025-11-24T15:00:00Z",
  },
  {
    id: "3",
    ticket_number: "TCK-4010",
    title: "Auto-assignment misrouting requests",
    status: "resolved",
    priority: "medium",
    customer: { name: "Northwind Airlines", email: "ops@northwind.ai" },
    assignee: { name: "James Lin" },
    team: "Automation",
    created_at: "2025-11-20T11:20:00Z",
    sla_deadline: "2025-11-21T11:20:00Z",
  },
]

const ticketColumns: TableColumn<TicketRow>[] = [
  {
    key: "ticket_number",
    label: "Ticket",
    sortable: true,
    render: (_, row) => (
      <div className="flex flex-col">
        <span className="font-semibold">{row.ticket_number}</span>
        <span className="text-sm text-muted-foreground line-clamp-1">
          {row.title}
        </span>
      </div>
    ),
  },
  {
    key: "status",
    label: "Status",
    sortable: true,
    render: (value: TicketRow["status"]) => (
      <Badge variant={statusVariant(value)} size="sm">
        {value.replace("_", " ")}
      </Badge>
    ),
  },
  {
    key: "priority",
    label: "Priority",
    sortable: true,
    render: (value: TicketRow["priority"]) => (
      <Badge variant={priorityVariant(value)} size="sm">
        {value}
      </Badge>
    ),
  },
  {
    key: "customer",
    label: "Customer",
    render: (_, row) => (
      <div>
        <p className="font-medium">{row.customer.name}</p>
        <p className="text-xs text-muted-foreground">{row.customer.email}</p>
      </div>
    ),
  },
  {
    key: "assignee",
    label: "Assignee",
    render: (_, row) => row.assignee?.name ?? "Unassigned",
  },
  {
    key: "sla_deadline",
    label: "SLA",
    sortable: true,
    render: (_, row) => new Date(row.sla_deadline).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
  },
]

const statusVariant = (status: TicketRow["status"]) => {
  switch (status) {
    case "new":
      return "info"
    case "open":
      return "warning"
    case "in_progress":
      return "secondary"
    case "resolved":
      return "success"
    case "closed":
      return "destructive"
    default:
      return "secondary"
  }
}

const priorityVariant = (priority: TicketRow["priority"]) => {
  switch (priority) {
    case "urgent":
      return "destructive"
    case "high":
      return "warning"
    case "medium":
      return "info"
    default:
      return "secondary"
  }
}

 export const DesignSystemPreview = () => {
   const [sorting, setSorting] = React.useState<TableSorting>({
     column: "sla_deadline",
     direction: "asc",
     onSort: () => {},
   })
   const [selectedIds, setSelectedIds] = React.useState<string[]>([])
   const [page, setPage] = React.useState(1)
   const [limit, setLimit] = React.useState(10)
   const [modalOpen, setModalOpen] = React.useState(false)

   const toggleSort = (column: string) => {
     setSorting((prev) => ({
       column,
       direction: prev.column === column && prev.direction === "asc" ? "desc" : "asc",
       onSort: toggleSort,
     }))
   }

   React.useEffect(() => {
     setSorting((prev) => ({ ...prev, onSort: toggleSort }))
     // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [])

   const pagination: TablePagination = {
     page,
     limit,
     total: 64,
     onPageChange: setPage,
     onLimitChange: (value) => setLimit(value),
   }

   const selection: TableSelection<TicketRow> = {
     selectedIds,
     onSelect: setSelectedIds,
   }

   const raiseToast = () =>
     toast({
       title: "Ticket escalated",
       description: "AI predicts an SLA breach in 27 minutes.",
       variant: "warning",
     })

   return (
     <div className="space-y-8">
       <SectionHeading
         title="Design Tokens"
         description="Color palette, typography, and spacing primitives sourced from the product specification."
       />
       <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
         <Card>
           <CardHeader>
             <CardTitle>Brand Colors</CardTitle>
             <CardDescription>WCAG AA-compliant palette.</CardDescription>
           </CardHeader>
           <CardContent className="grid gap-3">
             {[
               { name: "Primary 500", value: "#3b82f6" },
               { name: "Primary 700", value: "#1d4ed8" },
               { name: "Success 500", value: "#10b981" },
               { name: "Warning 500", value: "#f59e0b" },
               { name: "Error 500", value: "#ef4444" },
             ].map((color) => (
               <div key={color.name} className="flex items-center justify-between rounded-xl border border-border/70 p-3">
                 <div className="flex items-center gap-3">
                   <span
                     className="h-10 w-10 rounded-lg border border-white shadow-inner"
                     style={{ backgroundColor: color.value }}
                     aria-hidden
                   />
                   <div>
                     <p className="text-sm font-semibold">{color.name}</p>
                     <p className="text-xs text-muted-foreground">{color.value}</p>
                   </div>
                 </div>
                 <Badge variant="outline">4.5:1 contrast</Badge>
               </div>
             ))}
           </CardContent>
         </Card>
         <Card>
           <CardHeader>
             <CardTitle>Typography</CardTitle>
             <CardDescription>Inter & JetBrains Mono pairings.</CardDescription>
           </CardHeader>
           <CardContent className="space-y-4">
             <div>
               <p className="text-xs uppercase text-muted-foreground">Heading</p>
               <p className="text-3xl font-semibold tracking-tight">Inter 600 / 30px</p>
             </div>
             <div>
               <p className="text-xs uppercase text-muted-foreground">Body</p>
               <p className="text-base text-foreground">
                 Inter 400 / 16px. Optimized for long-form operational content.
               </p>
             </div>
             <div>
               <p className="text-xs uppercase text-muted-foreground">Code & Metadata</p>
               <p className="font-mono text-sm">JetBrains Mono 500 / 14px</p>
             </div>
           </CardContent>
         </Card>
         <Card>
           <CardHeader>
             <CardTitle>Spacing & Radius</CardTitle>
             <CardDescription>Responsive grid primitives.</CardDescription>
           </CardHeader>
           <CardContent className="space-y-4">
             <div className="flex items-center justify-between rounded-xl border border-dashed p-3">
               <p className="text-sm font-medium">Spacing 18</p>
               <span className="text-xs text-muted-foreground">4.5rem / 72px</span>
             </div>
             <div className="flex items-center justify-between rounded-xl border border-dashed p-3">
               <p className="text-sm font-medium">Spacing 88</p>
               <span className="text-xs text-muted-foreground">22rem / 352px</span>
             </div>
             <div className="flex items-center justify-between rounded-xl border border-dashed p-3">
               <p className="text-sm font-medium">Radius</p>
               <span className="text-xs text-muted-foreground">16px base with cascading adjustments.</span>
             </div>
           </CardContent>
         </Card>
       </div>

       <SectionHeading
         title="Base Components"
         description="Reusable primitives with built-in validation, icons, and state management."
       />
       <div className="grid gap-6 lg:grid-cols-2">
         <Card>
           <CardHeader>
             <CardTitle>Buttons & Inputs</CardTitle>
             <CardDescription>Variants, icon support, and loading states.</CardDescription>
           </CardHeader>
           <CardContent className="space-y-6">
             <div className="flex flex-wrap gap-3">
               <Button leftIcon={<Sparkles className="h-4 w-4" />}>Primary</Button>
               <Button variant="outline">Outline</Button>
               <Button variant="secondary">Secondary</Button>
               <Button variant="destructive">Danger</Button>
               <Button variant="success">Success</Button>
               <Button loading leftIcon={<Loader className="h-4 w-4" />} variant="warning">
                 Syncing
               </Button>
               <Button variant="ghost" size="icon" aria-label="Add new">
                 <Sparkles className="h-4 w-4" />
               </Button>
             </div>
             <div className="grid gap-4 md:grid-cols-2">
               <Input label="Email address" placeholder="ops@hsa.co" />
               <Input
                 label="Password"
                 type="password"
                 error="At least 8 characters with numbers"
                 helperText="Passwords sync with auth service"
               />
             </div>
             <SelectField label="Assignment" placeholder="Select resolver" helperText="Filters to the active tenant roster.">
               <SelectItem value="alex">Alex Rivera</SelectItem>
               <SelectItem value="jamie">Jamie Kim</SelectItem>
               <SelectItem value="priya">Priya Patel</SelectItem>
             </SelectField>
           </CardContent>
         </Card>

         <Card>
           <CardHeader>
             <CardTitle>Badges & Avatars</CardTitle>
             <CardDescription>Status indicators mapped to ticket lifecycle.</CardDescription>
           </CardHeader>
           <CardContent className="space-y-4">
             <div className="flex flex-wrap gap-2">
               <Badge variant="info">New</Badge>
               <Badge variant="warning">Open</Badge>
               <Badge variant="secondary">In Progress</Badge>
               <Badge variant="success">Resolved</Badge>
               <Badge variant="destructive">Closed</Badge>
             </div>
             <div className="flex items-center gap-4">
               {["Alex Rivera", "Priya Patel", "Jamie Lin"].map((name) => (
                 <Avatar key={name} label={`${name} avatar`}>
                   <AvatarImage src={`https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(name)}`} />
                   <AvatarFallback name={name} />
                 </Avatar>
               ))}
             </div>
             <div className="flex flex-wrap gap-2">
               <Badge variant="warning" removable onRemove={() => {}}>
                 High Priority
               </Badge>
               <Badge variant="outline" icon={<ShieldCheck className="h-3 w-3" />}>
                 SLA Protected
               </Badge>
             </div>
           </CardContent>
         </Card>
       </div>

       <SectionHeading
         title="Feedback & Navigation"
         description="Tabs, modals, toasts, and pagination patterns covering desktop and mobile."
       />
       <div className="grid gap-6 lg:grid-cols-2">
         <Card>
           <CardHeader>
             <CardTitle>Tabs & Modal</CardTitle>
             <CardDescription>Adaptive navigation + accessible dialog.</CardDescription>
           </CardHeader>
           <CardContent className="space-y-4">
             <Tabs defaultValue="sla">
               <TabsList>
                 <TabsTrigger value="sla">SLAs</TabsTrigger>
                 <TabsTrigger value="workflows">Workflows</TabsTrigger>
                 <TabsTrigger value="qa">QA Checks</TabsTrigger>
               </TabsList>
               <TabsContent value="sla">
                 <p className="text-sm text-muted-foreground">
                   Monitor SLA breaches, upcoming deadlines, and AI predictions.
                 </p>
               </TabsContent>
               <TabsContent value="workflows">
                 <p className="text-sm text-muted-foreground">
                   Configure round-robin, skill-based, or manual routing strategies.
                 </p>
               </TabsContent>
               <TabsContent value="qa">
                 <p className="text-sm text-muted-foreground">
                   Review macro accuracy, sentiment overrides, and quality KPIs.
                 </p>
               </TabsContent>
             </Tabs>
             <Modal open={modalOpen} onOpenChange={setModalOpen}>
               <ModalTrigger asChild>
                 <Button variant="outline">Schedule Maintenance</Button>
               </ModalTrigger>
               <ModalContent>
                 <ModalHeader>
                   <ModalTitle>Schedule window</ModalTitle>
                   <ModalDescription>
                     Notify teams and automate fallback routing while maintenance is active.
                   </ModalDescription>
                 </ModalHeader>
                 <div className="space-y-4">
                   <Input label="Start time" type="datetime-local" required />
                   <Input label="End time" type="datetime-local" required />
                 </div>
                 <ModalFooter>
                   <Button variant="ghost" onClick={() => setModalOpen(false)}>
                     Cancel
                   </Button>
                   <Button onClick={() => setModalOpen(false)}>Save window</Button>
                 </ModalFooter>
               </ModalContent>
             </Modal>
           </CardContent>
         </Card>

         <Card>
           <CardHeader>
             <CardTitle>Toast & Pagination</CardTitle>
             <CardDescription>Realtime alerts & record navigation.</CardDescription>
           </CardHeader>
           <CardContent className="space-y-4">
             <Button variant="warning" leftIcon={<AlertTriangle className="h-4 w-4" />} onClick={raiseToast}>
               Trigger SLA warning
             </Button>
             <StandalonePagination
               page={page}
               pageSize={limit}
               total={640}
               onPageChange={setPage}
               onPageSizeChange={setLimit}
             />
           </CardContent>
         </Card>
       </div>

       <SectionHeading
         title="Data & Metrics"
         description="Cards, tables, and responsive layouts grounded in the admin data model."
       />
       <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
         <StatCard
           title="Active Tickets"
           value="1,284"
           description="Across 14 teams"
           trend={{ value: 5.2, isPositive: false }}
           icon={<Sparkles className="h-5 w-5" />}
           color="blue"
         />
         <StatCard
           title="First response"
           value="11m"
           description="Median (last 24h)"
           trend={{ value: 12, isPositive: true }}
           icon={<ShieldCheck className="h-5 w-5" />}
           color="green"
         />
         <StatCard
           title="AI Automation"
           value="68%"
           description="Tickets resolved without human touch"
           trend={{ value: 3.4, isPositive: true }}
           icon={<Sparkles className="h-5 w-5" />}
           color="violet"
         />
         <StatCard
           title="SLA Risk"
           value="42"
           description="Tickets at risk within 1h"
           trend={{ value: 8, isPositive: false }}
           icon={<AlertTriangle className="h-5 w-5" />}
           color="orange"
         />
       </div>

       <DataTable
         columns={ticketColumns}
         data={TICKET_DATA}
         sorting={sorting}
         pagination={pagination}
         selection={selection}
         caption="AI-assisted ticket queue"
       />
     </div>
   )
 }

const SectionHeading = ({ title, description }: { title: string; description: string }) => (
  <div>
    <h2 className="text-xl font-semibold">{title}</h2>
    <p className="text-sm text-muted-foreground">{description}</p>
  </div>
)

