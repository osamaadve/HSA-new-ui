"use client"

import { useState, useEffect } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Calendar as CalendarIcon, Clock, Trash2, Plus, Save } from "lucide-react"
import { format } from "date-fns"

import { Button } from "@/components/ui/button"
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from "@/components/ui/card"
import {
    Form,
    FormControl,
    FormDescription,
    FormField,
    FormItem,
    FormLabel,
    FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { useToast } from "@/components/ui/use-toast"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { Tenant } from "@/lib/types/tenant"

// Types matching Backend API
interface WorkingDay {
    enabled: boolean
    start: string
    end: string
}

interface WorkingHours {
    monday: WorkingDay
    tuesday: WorkingDay
    wednesday: WorkingDay
    thursday: WorkingDay
    friday: WorkingDay
    saturday: WorkingDay
    sunday: WorkingDay
}

interface Holiday {
    date: string
    name: string
}

interface EscalationSettings {
    enabled: boolean
    response_threshold_hours: number
    resolution_threshold_hours: number
}

interface BusinessSettings {
    timezone: string
    working_hours: WorkingHours
    holidays: Holiday[]
    auto_escalation: EscalationSettings
}

const DAYS = [
    { key: "monday", label: "Monday" },
    { key: "tuesday", label: "Tuesday" },
    { key: "wednesday", label: "Wednesday" },
    { key: "thursday", label: "Thursday" },
    { key: "friday", label: "Friday" },
    { key: "saturday", label: "Saturday" },
    { key: "sunday", label: "Sunday" },
] as const

const businessSettingsSchema = z.object({
    timezone: z.string().min(1, "Timezone is required"),
    working_hours: z.record(z.object({
        enabled: z.boolean(),
        start: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Invalid time format (HH:MM)"),
        end: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, "Invalid time format (HH:MM)"),
    })),
    auto_escalation: z.object({
        enabled: z.boolean(),
        response_threshold_hours: z.coerce.number().min(1).max(168),
        resolution_threshold_hours: z.coerce.number().min(1).max(720),
    }),
})

type BusinessSettingsFormValues = z.infer<typeof businessSettingsSchema>

interface BusinessSettingsTabProps {
    tenant: Tenant
}

export function BusinessSettingsTab({ tenant }: BusinessSettingsTabProps) {
    const { toast } = useToast()
    const [isLoading, setIsLoading] = useState(false)
    const [holidays, setHolidays] = useState<Holiday[]>([])
    const [newHolidayDate, setNewHolidayDate] = useState<Date | undefined>(undefined)
    const [newHolidayName, setNewHolidayName] = useState("")

    const form = useForm<BusinessSettingsFormValues>({
        resolver: zodResolver(businessSettingsSchema),
        defaultValues: {
            timezone: "UTC",
            working_hours: DAYS.reduce((acc, day) => ({
                ...acc,
                [day.key]: { enabled: true, start: "09:00", end: "17:00" }
            }), {}),
            auto_escalation: {
                enabled: false,
                response_threshold_hours: 24,
                resolution_threshold_hours: 72,
            }
        },
    })

    // Fetch Settings
    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const res = await fetch(`/api/admin/tenants/${tenant.id}/business-settings`)
                if (res.ok) {
                    const data = await res.json()
                    if (data.data) {
                        form.reset({
                            timezone: data.data.timezone || "UTC",
                            working_hours: data.data.working_hours || form.getValues().working_hours,
                            auto_escalation: data.data.auto_escalation || {
                                enabled: false,
                                response_threshold_hours: 24,
                                resolution_threshold_hours: 72,
                            },
                        })
                        setHolidays(data.data.holidays || [])
                    }
                }
            } catch (e) {
                console.error("Failed to load business settings", e)
            }
        }
        fetchSettings()

    }, [tenant.id, form])

    const onSubmit = async (data: BusinessSettingsFormValues) => {
        try {
            setIsLoading(true)
            const payload = {
                ...data,
                holidays // Include current holidays state
            }

            const res = await fetch(`/api/admin/tenants/${tenant.id}/business-settings`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            })

            if (!res.ok) throw new Error("Failed to save settings")

            toast({
                title: "Success",
                description: "Business settings saved successfully",
            })
        } catch (e) {
            console.error("Error saving settings:", e)
            toast({
                title: "Error",
                description: "Failed to save settings",
                variant: "destructive",
            })
        } finally {
            setIsLoading(false)
        }
    }

    const addHoliday = () => {
        if (!newHolidayDate || !newHolidayName) return

        const dateStr = format(newHolidayDate, "yyyy-MM-dd")
        // Check duplicate
        if (holidays.some(h => h.date === dateStr)) {
            toast({ title: "Error", description: "Holiday for this date already exists", variant: "destructive" })
            return
        }

        const updated = [...holidays, { date: dateStr, name: newHolidayName }]
        setHolidays(updated)
        setNewHolidayDate(undefined)
        setNewHolidayName("")
    }

    const removeHoliday = (date: string) => {
        setHolidays(holidays.filter(h => h.date !== date))
    }

    return (
        <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                {/* Declarative Impact Alert */}
                <div className="p-4 rounded-lg bg-blue-50 border border-blue-200 dark:bg-blue-950 dark:border-blue-800 mb-6">
                    <h4 className="font-semibold text-blue-800 dark:text-blue-200 mb-2">How Business Settings Affect Tickets</h4>
                    <ul className="list-disc list-inside text-sm text-blue-700 dark:text-blue-300 space-y-1">
                        <li><strong>SLA Deadlines:</strong> Calculated using business hours only (non-working time is excluded)</li>
                        <li><strong>Holidays:</strong> Automatically skipped in SLA calculations</li>
                        <li><strong>Auto-Escalation:</strong> Triggers notifications when SLA thresholds are approached</li>
                        <li><strong>Timezone:</strong> All SLA times displayed in the configured timezone</li>
                    </ul>
                </div>

                <Card>
                    <CardHeader>
                        <CardTitle>General Settings</CardTitle>
                        <CardDescription>
                            Configure timezone for SLA calculations and deadline display
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <FormField
                            control={form.control}
                            name="timezone"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Timezone</FormLabel>
                                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                                        <FormControl>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Select timezone" />
                                            </SelectTrigger>
                                        </FormControl>
                                        <SelectContent>
                                            {/* Simplified Timezone List */}
                                            <SelectItem value="UTC">UTC</SelectItem>
                                            <SelectItem value="America/New_York">Eastern Time (ET)</SelectItem>
                                            <SelectItem value="America/Los_Angeles">Pacific Time (PT)</SelectItem>
                                            <SelectItem value="Europe/London">London (GMT)</SelectItem>
                                            <SelectItem value="Europe/Paris">Paris (CET)</SelectItem>
                                            <SelectItem value="Asia/Dubai">Dubai (GST)</SelectItem>
                                            <SelectItem value="Asia/Riyadh">Riyadh (AST)</SelectItem>
                                            <SelectItem value="Asia/Tokyo">Tokyo (JST)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Working Hours</CardTitle>
                        <CardDescription>
                            SLA countdown only runs during enabled working hours. Disabled days are skipped in deadline calculations.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-4">
                            {DAYS.map((day) => (
                                <div key={day.key} className="flex items-center justify-between p-3 border rounded-lg">
                                    <div className="flex items-center space-x-4">
                                        <FormField
                                            control={form.control}
                                            name={`working_hours.${day.key}.enabled` as any}
                                            render={({ field }) => (
                                                <FormItem className="flex flex-row items-center space-x-2 space-y-0">
                                                    <FormControl>
                                                        <Switch
                                                            checked={field.value}
                                                            onCheckedChange={field.onChange}
                                                        />
                                                    </FormControl>
                                                    <FormLabel className="font-medium w-24">
                                                        {day.label}
                                                    </FormLabel>
                                                </FormItem>
                                            )}
                                        />
                                    </div>

                                    {form.watch(`working_hours.${day.key}.enabled` as any) && (
                                        <div className="flex items-center space-x-2">
                                            <FormField
                                                control={form.control}
                                                name={`working_hours.${day.key}.start` as any}
                                                render={({ field }) => (
                                                    <FormItem className="space-y-0">
                                                        <FormControl>
                                                            <Input type="time" className="w-32" {...field} />
                                                        </FormControl>
                                                    </FormItem>
                                                )}
                                            />
                                            <span className="text-muted-foreground">-</span>
                                            <FormField
                                                control={form.control}
                                                name={`working_hours.${day.key}.end` as any}
                                                render={({ field }) => (
                                                    <FormItem className="space-y-0">
                                                        <FormControl>
                                                            <Input type="time" className="w-32" {...field} />
                                                        </FormControl>
                                                    </FormItem>
                                                )}
                                            />
                                        </div>
                                    )}
                                    {!form.watch(`working_hours.${day.key}.enabled` as any) && (
                                        <span className="text-sm text-muted-foreground italic pr-4">Closed</span>
                                    )}
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Holidays</CardTitle>
                        <CardDescription>
                            Holiday dates are excluded from SLA calculations. Deadlines automatically extend past holidays.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="flex gap-4 items-end">
                            <div className="grid gap-2">
                                <FormLabel>Holiday Name</FormLabel>
                                <Input
                                    placeholder="e.g. New Year"
                                    value={newHolidayName}
                                    onChange={(e) => setNewHolidayName(e.target.value)}
                                />
                            </div>
                            <div className="grid gap-2">
                                <FormLabel>Date</FormLabel>
                                <Popover>
                                    <PopoverTrigger asChild>
                                        <Button
                                            variant={"outline"}
                                            className={cn(
                                                "w-[240px] justify-start text-left font-normal",
                                                !newHolidayDate && "text-muted-foreground"
                                            )}
                                        >
                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                            {newHolidayDate ? format(newHolidayDate, "PPP") : <span>Pick a date</span>}
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-auto p-0" align="start">
                                        <Calendar
                                            mode="single"
                                            selected={newHolidayDate}
                                            onSelect={setNewHolidayDate}
                                            initialFocus
                                        />
                                    </PopoverContent>
                                </Popover>
                            </div>
                            <Button type="button" onClick={addHoliday} disabled={!newHolidayDate || !newHolidayName}>
                                <Plus className="w-4 h-4 mr-2" /> Add
                            </Button>
                        </div>

                        <div className="rounded-md border">
                            {holidays.length === 0 ? (
                                <div className="p-4 text-center text-sm text-muted-foreground">
                                    No holidays added
                                </div>
                            ) : (
                                <div className="divide-y">
                                    {holidays.map((holiday) => (
                                        <div key={holiday.date} className="flex items-center justify-between p-3">
                                            <div className="flex items-center gap-3">
                                                <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                                                <span className="font-medium">{holiday.name}</span>
                                                <span className="text-sm text-muted-foreground">
                                                    {format(new Date(holiday.date), "PPP")}
                                                </span>
                                            </div>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                className="text-destructive hover:text-destructive"
                                                onClick={() => removeHoliday(holiday.date)}
                                            >
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Auto Escalation</CardTitle>
                        <CardDescription>
                            When enabled, tickets approaching SLA breach will be automatically escalated to managers with notifications.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <FormField
                            control={form.control}
                            name="auto_escalation.enabled"
                            render={({ field }) => (
                                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-3">
                                    <div className="space-y-0.5">
                                        <FormLabel>Enable Auto Escalation</FormLabel>
                                        <FormDescription>
                                            Escalate tickets to managers when thresholds are met
                                        </FormDescription>
                                    </div>
                                    <FormControl>
                                        <Switch
                                            checked={field.value}
                                            onCheckedChange={field.onChange}
                                        />
                                    </FormControl>
                                </FormItem>
                            )}
                        />

                        {form.watch("auto_escalation.enabled") && (
                            <div className="grid gap-4 md:grid-cols-2">
                                <FormField
                                    control={form.control}
                                    name="auto_escalation.response_threshold_hours"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Response Threshold (Hours)</FormLabel>
                                            <FormControl>
                                                <Input type="number" {...field} />
                                            </FormControl>
                                            <FormDescription>Max time before escalation for no response</FormDescription>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={form.control}
                                    name="auto_escalation.resolution_threshold_hours"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Resolution Threshold (Hours)</FormLabel>
                                            <FormControl>
                                                <Input type="number" {...field} />
                                            </FormControl>
                                            <FormDescription>Max time before escalation for unresolved tickets</FormDescription>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                        )}
                    </CardContent>
                </Card>

                <div className="flex justify-end">
                    <Button type="submit" disabled={isLoading}>
                        {isLoading ? (
                            <>Saving...</>
                        ) : (
                            <>
                                <Save className="mr-2 h-4 w-4" /> Save Settings
                            </>
                        )}
                    </Button>
                </div>
            </form>
        </Form>
    )
}
