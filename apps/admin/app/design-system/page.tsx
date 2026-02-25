'use client'

import { useState } from 'react'
import {
    Bell,
    Check,
    ChevronRight,
    CreditCard,
    Globe,
    Home,
    Keyboard,
    Settings,
    User,
    Mail,
    Search,
    Plus,
    Trash,
    Edit,
    MoreHorizontal,
    Terminal,
    AlertCircle
} from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table-primitives'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger
} from '@/components/ui/dialog'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { ScrollArea } from '@/components/ui/scroll-area'
import { BarChart } from '@/components/charts/bar-chart'
import { TicketStatusBadge, PriorityBadge } from '@/components/shared/ticket-badges'
import { ConversationPanel } from '@/components/shared/conversation'
import { DataTable } from '@/components/ui/data-table'
import { ColumnDef } from "@tanstack/react-table"
import { Filter } from 'lucide-react'
import { MultiSelect } from '@/components/ui/multi-select'

// Types for Mock Data
type Payment = {
    id: string
    amount: number
    status: "pending" | "processing" | "success" | "failed"
    email: string
}

const mockChartData = [
    { name: 'Jan', created: 40, resolved: 24 },
    { name: 'Feb', created: 30, resolved: 13 },
    { name: 'Mar', created: 20, resolved: 58 },
    { name: 'Apr', created: 27, resolved: 39 },
    { name: 'May', created: 18, resolved: 48 },
    { name: 'Jun', created: 23, resolved: 38 },
]

const mockMessages: Array<{ id: string; content: string; sender: { id: string; name: string; role: string }; created_at: string; is_internal: boolean; type?: string }> = [
    {
        id: "1",
        content: "Hello, I have an issue with my recent order.",
        sender: { id: "user", name: "Ahmed Ali", role: "customer" },
        created_at: new Date(Date.now() - 1000 * 60 * 60).toISOString(),
        is_internal: false
    },
    {
        id: "2",
        content: "Hi Ahmed, I'd be happy to help. Can you provide the order number?",
        sender: { id: "agent", name: "Support Agent", role: "support_agent" },
        created_at: new Date(Date.now() - 1000 * 60 * 55).toISOString(),
        is_internal: false
    },
    {
        id: "3",
        content: "Customer seems frustrated. Priority updated.",
        sender: { id: "manager", name: "Sarah Manager", role: "support_manager" },
        created_at: new Date(Date.now() - 1000 * 60 * 50).toISOString(),
        is_internal: true,
        type: "note"
    }
]

const mockPayments: Payment[] = [
    {
        id: "728ed52f",
        amount: 100,
        status: "pending",
        email: "m@example.com",
    },
    {
        id: "489e1d42",
        amount: 125,
        status: "processing",
        email: "example@gmail.com",
    },
    {
        id: "629e1d42",
        amount: 550,
        status: "success",
        email: "user@yahoo.com",
    },
]

const columns: ColumnDef<Payment>[] = [
    {
        accessorKey: "status",
        header: "Status",
    },
    {
        accessorKey: "email",
        header: "Email",
    },
    {
        accessorKey: "amount",
        header: "Amount",
        cell: ({ row }) => {
            const amount = parseFloat(row.getValue("amount"))
            const formatted = new Intl.NumberFormat("en-US", {
                style: "currency",
                currency: "USD",
            }).format(amount)
            return <div className="text-right font-medium">{formatted}</div>
        },
    },
]

const mockFrameworks = [
    { value: "next.js", label: "Next.js" },
    { value: "react", label: "React" },
    { value: "sveltekit", label: "SvelteKit" },
    { value: "nuxt.js", label: "Nuxt.js" },
    { value: "remix", label: "Remix" },
    { value: "astro", label: "Astro" },
]

export default function DesignSystemPage() {
    const [selectedFrameworks, setSelectedFrameworks] = useState<string[]>(["next.js", "react"])
    return (
        <div className="min-h-screen bg-background p-8 font-sans antialiased">
            <div className="mx-auto max-w-6xl space-y-12">

                {/* Header */}
                <div className="space-y-4">
                    <h1 className="text-4xl font-bold tracking-tight lg:text-5xl">HSA Design System</h1>
                    <p className="text-xl text-muted-foreground">
                        A collection of reusable components and styles used across the HSA application.
                    </p>
                </div>

                <Separator />

                {/* Colors */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Colors</h2>
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                        <div className="space-y-2">
                            <div className="h-20 w-full rounded-lg bg-background shadow-sm border border-border"></div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="font-medium">Background</span>
                                <span className="text-muted-foreground">--background</span>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <div className="h-20 w-full rounded-lg bg-foreground shadow-sm"></div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="font-medium">Foreground</span>
                                <span className="text-muted-foreground">--foreground</span>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <div className="h-20 w-full rounded-lg bg-card shadow-sm border border-border"></div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="font-medium">Card</span>
                                <span className="text-muted-foreground">--card</span>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <div className="h-20 w-full rounded-lg bg-popover shadow-sm border border-border"></div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="font-medium">Popover</span>
                                <span className="text-muted-foreground">--popover</span>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <div className="h-20 w-full rounded-lg bg-primary shadow-sm"></div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="font-medium">Primary</span>
                                <span className="text-muted-foreground">--primary</span>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <div className="h-20 w-full rounded-lg bg-secondary shadow-sm"></div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="font-medium">Secondary</span>
                                <span className="text-muted-foreground">--secondary</span>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <div className="h-20 w-full rounded-lg bg-muted shadow-sm"></div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="font-medium">Muted</span>
                                <span className="text-muted-foreground">--muted</span>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <div className="h-20 w-full rounded-lg bg-accent shadow-sm"></div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="font-medium">Accent</span>
                                <span className="text-muted-foreground">--accent</span>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <div className="h-20 w-full rounded-lg bg-destructive shadow-sm"></div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="font-medium">Destructive</span>
                                <span className="text-muted-foreground">--destructive</span>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <div className="h-20 w-full rounded-lg bg-border shadow-sm"></div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="font-medium">Border</span>
                                <span className="text-muted-foreground">--border</span>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <div className="h-20 w-full rounded-lg bg-input shadow-sm"></div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="font-medium">Input</span>
                                <span className="text-muted-foreground">--input</span>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <div className="h-20 w-full rounded-lg bg-ring shadow-sm"></div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="font-medium">Ring</span>
                                <span className="text-muted-foreground">--ring</span>
                            </div>
                        </div>
                    </div>
                </section>

                <Separator />

                {/* Typography */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Typography</h2>
                    <div className="space-y-8">
                        <div className="space-y-2">
                            <h4 className="font-medium leading-none">Headings</h4>
                            <div className="grid gap-4 p-4 border rounded-lg">
                                <h1 className="text-4xl font-extrabold tracking-tight lg:text-5xl">Heading 1</h1>
                                <h2 className="text-3xl font-semibold tracking-tight">Heading 2</h2>
                                <h3 className="text-2xl font-semibold tracking-tight">Heading 3</h3>
                                <h4 className="text-xl font-semibold tracking-tight">Heading 4</h4>
                            </div>
                        </div>
                        <div className="space-y-2">
                            <h4 className="font-medium leading-none">Body</h4>
                            <div className="grid gap-4 p-4 border rounded-lg">
                                <p className="leading-7 [&:not(:first-child)]:mt-6">
                                    The king, seeing how much happier his subjects were, realized the error of his ways and repealed the joke tax.
                                </p>
                                <p className="text-sm text-muted-foreground">Muted text for secondary information.</p>
                                <p className="text-xs font-medium leading-none">Extra small helper text.</p>
                                <code className="relative rounded bg-muted px-[0.3rem] py-[0.2rem] font-mono text-sm font-semibold">
                                    font-mono code style
                                </code>
                                <p className="hsa-gradient-text text-xl font-bold">HSA Gradient Text</p>
                            </div>
                        </div>
                    </div>
                </section>

                <Separator />

                {/* Buttons Section */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Buttons</h2>
                    <div className="space-y-4">
                        <div className="flex flex-wrap gap-4">
                            <Button>Default</Button>
                            <Button variant="secondary">Secondary</Button>
                            <Button variant="destructive">Destructive</Button>
                            <Button variant="outline">Outline</Button>
                            <Button variant="ghost">Ghost</Button>
                            <Button variant="link">Link</Button>
                        </div>
                        <div className="flex flex-wrap items-center gap-4">
                            <Button size="lg">Large</Button>
                            <Button>Default</Button>
                            <Button size="sm">Small</Button>
                            <Button size="icon"><Plus className="h-4 w-4" /></Button>
                        </div>
                        <div className="flex flex-wrap gap-4">
                            <Button>
                                <Mail className="mr-2 h-4 w-4" /> Login with Email
                            </Button>
                            <Button disabled>Disabled</Button>
                            <Button variant="outline" className="loading">Loading...</Button>
                        </div>
                    </div>
                </section>

                <Separator />

                {/* Form Elements */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Form Elements</h2>
                    <div className="grid gap-8 md:grid-cols-2">
                        <div className="space-y-4">
                            <div className="grid w-full max-w-sm items-center gap-1.5">
                                <Label htmlFor="email">Email</Label>
                                <Input type="email" id="email" placeholder="Email" />
                            </div>
                            <div className="grid w-full max-w-sm items-center gap-1.5">
                                <Label htmlFor="password">Password</Label>
                                <Input type="password" id="password" placeholder="Password" />
                            </div>
                            <div className="grid w-full gap-1.5">
                                <Label htmlFor="message">Message</Label>
                                <Textarea placeholder="Type your message here." id="message" />
                            </div>
                        </div>
                        <div className="space-y-4">
                            <div className="flex items-center space-x-2">
                                <Checkbox id="terms" />
                                <Label htmlFor="terms">Accept terms and conditions</Label>
                            </div>
                            <div className="flex items-center space-x-2">
                                <Switch id="airplane-mode" />
                                <Label htmlFor="airplane-mode">Airplane Mode</Label>
                            </div>
                            <div className="w-[280px]">
                                <Label className="mb-2 block">Theme</Label>
                                <Select>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select a theme" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="light">Light</SelectItem>
                                        <SelectItem value="dark">Dark</SelectItem>
                                        <SelectItem value="system">System</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </div>
                </section>

                <Separator />

                {/* Cards & Data Display */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Cards & Data Display</h2>
                    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                        {/* Simple Card */}
                        <Card>
                            <CardHeader>
                                <CardTitle>Create project</CardTitle>
                                <CardDescription>Deploy your new project in one-click.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center space-x-4">
                                    <Avatar>
                                        <AvatarImage src="https://github.com/shadcn.png" />
                                        <AvatarFallback>CN</AvatarFallback>
                                    </Avatar>
                                    <div>
                                        <p className="text-sm font-medium leading-none">Shadcn</p>
                                        <p className="text-sm text-muted-foreground">m@example.com</p>
                                    </div>
                                </div>
                            </CardContent>
                            <CardFooter className="flex justify-between">
                                <Button variant="outline">Cancel</Button>
                                <Button>Deploy</Button>
                            </CardFooter>
                        </Card>

                        {/* Badges */}
                        <Card>
                            <CardHeader>
                                <CardTitle>Badges & Tags</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex flex-wrap gap-2">
                                    <Badge>Default</Badge>
                                    <Badge variant="secondary">Secondary</Badge>
                                    <Badge variant="outline">Outline</Badge>
                                    <Badge variant="destructive">Destructive</Badge>
                                </div>
                                <div className="space-y-2">
                                    <Label>Progress</Label>
                                    <Progress value={33} />
                                </div>
                            </CardContent>
                        </Card>

                        {/* Dropdown & Dialog */}
                        <Card>
                            <CardHeader>
                                <CardTitle>Interactive</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <Label>Dropdown</Label>
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="outline" size="icon">
                                                <MoreHorizontal className="h-4 w-4" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                            <DropdownMenuItem>Edit</DropdownMenuItem>
                                            <DropdownMenuItem>Delete</DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>

                                <div className="flex items-center justify-between">
                                    <Label>Dialog</Label>
                                    <Dialog>
                                        <DialogTrigger asChild>
                                            <Button variant="outline">Open Dialog</Button>
                                        </DialogTrigger>
                                        <DialogContent>
                                            <DialogHeader>
                                                <DialogTitle>Edit profile</DialogTitle>
                                                <DialogDescription>
                                                    Make changes to your profile here. Click save when you're done.
                                                </DialogDescription>
                                            </DialogHeader>
                                            <DialogFooter>
                                                <Button type="submit">Save changes</Button>
                                            </DialogFooter>
                                        </DialogContent>
                                    </Dialog>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </section>

                <Separator />

                {/* Data Table Mockup */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Data Table</h2>
                    <Card>
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-[100px]">Invoice</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Method</TableHead>
                                    <TableHead className="text-right">Amount</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                <TableRow>
                                    <TableCell className="font-medium">INV001</TableCell>
                                    <TableCell>Paid</TableCell>
                                    <TableCell>Credit Card</TableCell>
                                    <TableCell className="text-right">$250.00</TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell className="font-medium">INV002</TableCell>
                                    <TableCell>Pending</TableCell>
                                    <TableCell>PayPal</TableCell>
                                    <TableCell className="text-right">$150.00</TableCell>
                                </TableRow>
                                <TableRow>
                                    <TableCell className="font-medium">INV003</TableCell>
                                    <TableCell>Unpaid</TableCell>
                                    <TableCell>Bank Transfer</TableCell>
                                    <TableCell className="text-right">$350.00</TableCell>
                                </TableRow>
                            </TableBody>
                        </Table>
                    </Card>
                </section>

                <Separator />

                {/* Skeleton Loading */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Loading States</h2>
                    <div className="flex items-center space-x-4">
                        <Skeleton className="h-12 w-12 rounded-full" />
                        <div className="space-y-2">
                            <Skeleton className="h-4 w-[250px]" />
                            <Button disabled>Disabled</Button>
                            <Button variant="outline" className="loading">Loading...</Button>
                        </div>
                    </div>
                </section>

                <Separator />

                {/* Form Elements */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Form Elements</h2>
                    <div className="grid gap-8 md:grid-cols-2">
                        <div className="space-y-4">
                            <div className="grid w-full max-w-sm items-center gap-1.5">
                                <Label htmlFor="email">Email</Label>
                                <Input type="email" id="email" placeholder="Email" />
                            </div>
                            <div className="grid w-full max-w-sm items-center gap-1.5">
                                <Label htmlFor="password">Password</Label>
                                <Input type="password" id="password" placeholder="Password" />
                            </div>
                            <div className="grid w-full gap-1.5">
                                <Label htmlFor="message">Message</Label>
                                <Textarea placeholder="Type your message here." id="message" />
                            </div>
                        </div>
                        <div className="space-y-4">
                            <div className="flex items-center space-x-2">
                                <Checkbox id="terms" />
                                <Label htmlFor="terms">Accept terms and conditions</Label>
                            </div>
                            <div className="flex items-center space-x-2">
                                <Switch id="airplane-mode" />
                                <Label htmlFor="airplane-mode">Airplane Mode</Label>
                            </div>
                            <div className="w-[280px]">
                                <Label className="mb-2 block">Theme</Label>
                                <Select>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select a theme" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="light">Light</SelectItem>
                                        <SelectItem value="dark">Dark</SelectItem>
                                        <SelectItem value="system">System</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="w-full max-w-[280px]">
                                <Label className="mb-2 block">Frameworks (Multi-Select)</Label>
                                <MultiSelect
                                    options={mockFrameworks}
                                    selected={selectedFrameworks}
                                    onChange={setSelectedFrameworks}
                                    placeholder="Select frameworks..."
                                />
                            </div>
                        </div>
                    </div>
                </section>

                <Separator />

                {/* Cards & Data Display */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Cards & Data Display</h2>
                    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                        {/* Simple Card */}
                        <Card>
                            <CardHeader>
                                <CardTitle>Create project</CardTitle>
                                <CardDescription>Deploy your new project in one-click.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <div className="flex items-center space-x-4">
                                    <Avatar>
                                        <AvatarImage src="https://github.com/shadcn.png" />
                                        <AvatarFallback>CN</AvatarFallback>
                                    </Avatar>
                                    <div>
                                        <p className="text-sm font-medium leading-none">Shadcn</p>
                                        <p className="text-sm text-muted-foreground">m@example.com</p>
                                    </div>
                                </div>
                            </CardContent>
                            <CardFooter className="flex justify-between">
                                <Button variant="outline">Cancel</Button>
                                <Button>Deploy</Button>
                            </CardFooter>
                        </Card>

                        {/* Badges */}
                        <Card>
                            <CardHeader>
                                <CardTitle>Badges & Tags</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex flex-wrap gap-2">
                                    <Badge>Default</Badge>
                                    <Badge variant="secondary">Secondary</Badge>
                                    <Badge variant="outline">Outline</Badge>
                                    <Badge variant="destructive">Destructive</Badge>
                                </div>
                                <div className="space-y-2">
                                    <Label>Progress</Label>
                                    <Progress value={33} />
                                </div>
                            </CardContent>
                        </Card>

                        {/* Dropdown & Dialog */}
                        <Card>
                            <CardHeader>
                                <CardTitle>Interactive</CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <Label>Dropdown</Label>
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button variant="outline" size="icon">
                                                <MoreHorizontal className="h-4 w-4" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                                            <DropdownMenuItem>Edit</DropdownMenuItem>
                                            <DropdownMenuItem>Delete</DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>

                                <div className="flex items-center justify-between">
                                    <Label>Dialog</Label>
                                    <Dialog>
                                        <DialogTrigger asChild>
                                            <Button variant="outline">Open Dialog</Button>
                                        </DialogTrigger>
                                        <DialogContent>
                                            <DialogHeader>
                                                <DialogTitle>Edit profile</DialogTitle>
                                                <DialogDescription>
                                                    Make changes to your profile here. Click save when you're done.
                                                </DialogDescription>
                                            </DialogHeader>
                                            <DialogFooter>
                                                <Button type="submit">Save changes</Button>
                                            </DialogFooter>
                                        </DialogContent>
                                    </Dialog>
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </section>

                <Separator />

                {/* Advanced Data Table */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Advanced Data Table</h2>
                    <Card>
                        <CardHeader>
                            <CardTitle>Payments</CardTitle>
                            <CardDescription>A complex data table with sorting, filtering, and pagination support.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <DataTable columns={columns} data={mockPayments} searchKey="email" />
                        </CardContent>
                    </Card>
                </section>

                <Separator />

                {/* Conversation Interface */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Conversation Interface</h2>
                    <div className="h-[600px] border rounded-lg overflow-hidden shadow-sm">
                        <ConversationPanel
                            messages={mockMessages as unknown as Parameters<typeof ConversationPanel>[0]['messages']}
                            currentUserId="agent"
                            onSendMessage={async () => { }}
                            title="Ticket #1234: Order Issue"
                            showInternalToggle={true}
                            showCannedResponses={true}
                            cannedResponses={[
                                { id: '1', title: 'Greeting', content: 'Hello, how can I help you today?' },
                                { id: '2', title: 'Closing', content: 'Thank you for contacting support.' }
                            ]}
                        />
                    </div>
                </section>

                <Separator />

                {/* Advanced Filters */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Advanced Filters</h2>
                    <Card>
                        <CardHeader>
                            <CardTitle>Filter Panel</CardTitle>
                            <CardDescription>Complex filtering UI patterns used in lists.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-4">
                                <div className="flex flex-wrap gap-4">
                                    <div className="w-[200px]">
                                        <Label className="mb-2 block text-xs">Status</Label>
                                        <Select>
                                            <SelectTrigger><SelectValue placeholder="All Statuses" /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="all">All Statuses</SelectItem>
                                                <SelectItem value="open">Open</SelectItem>
                                                <SelectItem value="closed">Closed</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="w-[200px]">
                                        <Label className="mb-2 block text-xs">Priority</Label>
                                        <Select>
                                            <SelectTrigger><SelectValue placeholder="Any Priority" /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="all">Any Priority</SelectItem>
                                                <SelectItem value="high">High</SelectItem>
                                                <SelectItem value="low">Low</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="w-[200px]">
                                        <Label className="mb-2 block text-xs">Date Range</Label>
                                        <Button variant="outline" className="w-full justify-start text-left font-normal text-muted-foreground">
                                            <span>Pick a date</span>
                                        </Button>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 pt-2">
                                    <Button size="sm"><Filter className="mr-2 h-4 w-4" /> Apply Filters</Button>
                                    <Button size="sm" variant="ghost">Reset</Button>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </section>

                <Separator />

                {/* Skeleton Loading */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Loading States</h2>
                    <div className="flex items-center space-x-4">
                        <Skeleton className="h-12 w-12 rounded-full" />
                        <div className="space-y-2">
                            <Skeleton className="h-4 w-[250px]" />
                            <Skeleton className="h-4 w-[200px]" />
                        </div>
                    </div>
                </section>


                <Separator />

                {/* Business Components */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Business Components</h2>
                    <div className="grid gap-6 md:grid-cols-2">
                        <Card>
                            <CardHeader>
                                <CardTitle>Status Badges</CardTitle>
                                <CardDescription>Used to indicate ticket lifecycle state.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex flex-wrap gap-2">
                                    <TicketStatusBadge status="open" />
                                    <TicketStatusBadge status="in_progress" />
                                    <TicketStatusBadge status="resolved" />
                                    <TicketStatusBadge status="closed" />
                                </div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader>
                                <CardTitle>Priority Badges</CardTitle>
                                <CardDescription>Used to indicate urgency.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <div className="flex flex-wrap gap-2">
                                    <PriorityBadge priority={{ name: "Critical", level: 4, color: "#ef4444" }} />
                                    <PriorityBadge priority={{ name: "High", level: 3, color: "#f97316" }} />
                                    <PriorityBadge priority={{ name: "Medium", level: 2, color: "#eab308" }} />
                                    <PriorityBadge priority={{ name: "Low", level: 1, color: "#6b7280" }} />
                                </div>
                            </CardContent>
                        </Card>
                    </div>
                </section>

                <Separator />

                {/* Charts */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Charts</h2>
                    <div className="grid gap-6">
                        <BarChart
                            title="Monthly Ticket Volume"
                            description="Number of tickets created vs resolved over the last 6 months"
                            data={mockChartData}
                            xKey="name"
                            yKeys={[
                                { key: "created", name: "Created", color: "hsl(var(--primary))" },
                                { key: "resolved", name: "Resolved", color: "hsl(var(--muted-foreground))" },
                            ]}
                        />
                    </div>
                </section>

                <Separator />

                {/* Alerts */}
                <section className="space-y-6">
                    <h2 className="text-2xl font-semibold tracking-tight">Alerts</h2>
                    <div className="space-y-4">
                        <Alert>
                            <Terminal className="h-4 w-4" />
                            <AlertTitle>Heads up!</AlertTitle>
                            <AlertDescription>
                                You can add components and dependencies to your app using the cli.
                            </AlertDescription>
                        </Alert>
                        <Alert variant="destructive">
                            <AlertCircle className="h-4 w-4" />
                            <AlertTitle>Error</AlertTitle>
                            <AlertDescription>
                                Your session has expired. Please log in again.
                            </AlertDescription>
                        </Alert>
                    </div>
                </section>

            </div>
        </div >
    )
}
