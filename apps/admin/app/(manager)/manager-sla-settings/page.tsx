/**
 * Manager SLA Settings Page
 * 
 * Manage SLA and escalation settings:
 * - View/edit business hours
 * - Configure escalation thresholds
 * - View pending extension requests
 * - Priority-specific SLA settings
 */

'use client'

import { useState, useEffect, useMemo } from 'react'
import { useAuth } from '@/app/providers'
import { motion } from 'framer-motion'
import {
    Clock, Settings, AlertTriangle, Calendar, RefreshCw,
    Save, Loader2, Building2, Timer, Bell, ChevronRight,
    CheckCircle2, XCircle, Search, Filter, ChevronDown, X, AlertCircle, User, Users, Copy
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { useToast } from '@/components/ui/use-toast'
import { createSupabaseClient } from '@/lib/supabase'
import { SLAExtensionList, PendingExtensionsBadge } from '@/components/sla'
import { SLAExtensionReviewDialog } from '@/components/sla/sla-extension-review-dialog'
import { SLAExtensionRequest } from '@/lib/types/ticket'
import { cn } from '@/lib/utils'
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select'
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible'

// Enhanced per-day working hours configuration
interface WorkingDayConfig {
    enabled: boolean
    start: string
    end: string
}

interface WorkingHours {
    sunday: WorkingDayConfig
    monday: WorkingDayConfig
    tuesday: WorkingDayConfig
    wednesday: WorkingDayConfig
    thursday: WorkingDayConfig
    friday: WorkingDayConfig
    saturday: WorkingDayConfig
}

interface Holiday {
    date: string
    name: string
}

interface BusinessSettings {
    timezone: string
    working_hours?: WorkingHours
    holidays?: Holiday[]
    // Legacy fields (for backward compatibility during migration)
    working_days?: number[]
    working_hours_start?: string
    working_hours_end?: string
    holiday_dates?: string[]
}

interface EscalationSettings {
    auto_escalation_enabled: boolean
    auto_escalation_thresholds: {
        warning_percent: number
        critical_percent: number
        response_threshold_hours: number
        resolution_threshold_hours: number
    }
}

interface Priority {
    id: string
    name: string
    level: number
    color: string
    response_time_hours: number
    resolution_time_hours: number
    is_default: boolean
}

const DAYS_OF_WEEK = [
    { key: 'sunday' as keyof WorkingHours, value: 0, label: 'الأحد' },
    { key: 'monday' as keyof WorkingHours, value: 1, label: 'الاثنين' },
    { key: 'tuesday' as keyof WorkingHours, value: 2, label: 'الثلاثاء' },
    { key: 'wednesday' as keyof WorkingHours, value: 3, label: 'الأربعاء' },
    { key: 'thursday' as keyof WorkingHours, value: 4, label: 'الخميس' },
    { key: 'friday' as keyof WorkingHours, value: 5, label: 'الجمعة' },
    { key: 'saturday' as keyof WorkingHours, value: 6, label: 'السبت' },
]

// Default working hours for new tenants
const DEFAULT_WORKING_HOURS: WorkingHours = {
    sunday: { enabled: true, start: '08:00', end: '15:00' },
    monday: { enabled: true, start: '09:00', end: '17:00' },
    tuesday: { enabled: true, start: '09:00', end: '17:00' },
    wednesday: { enabled: true, start: '09:00', end: '17:00' },
    thursday: { enabled: true, start: '09:00', end: '17:00' },
    friday: { enabled: false, start: '09:00', end: '17:00' },
    saturday: { enabled: false, start: '09:00', end: '17:00' },
}

export default function ManagerSLASettingsPage() {
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [businessSettings, setBusinessSettings] = useState<BusinessSettings | null>(null)
    const [escalationSettings, setEscalationSettings] = useState<EscalationSettings | null>(null)
    const [priorities, setPriorities] = useState<Priority[]>([])
    const [pendingCount, setPendingCount] = useState(0)

    // Extension requests states
    const [extensionRequests, setExtensionRequests] = useState<SLAExtensionRequest[]>([])
    const [extensionsLoading, setExtensionsLoading] = useState(true)
    const [filtersOpen, setFiltersOpen] = useState(false)
    const [extSearchQuery, setExtSearchQuery] = useState('')
    const [extStatusFilter, setExtStatusFilter] = useState<string>('all')
    const [extTypeFilter, setExtTypeFilter] = useState<string>('all')
    const [extDatePreset, setExtDatePreset] = useState<string>('month')
    const [extDateFrom, setExtDateFrom] = useState<string>('')
    const [extDateTo, setExtDateTo] = useState<string>('')
    const [selectedRequest, setSelectedRequest] = useState<SLAExtensionRequest | null>(null)
    const [reviewDialogOpen, setReviewDialogOpen] = useState(false)

    // Holiday management state
    const [newHolidayDate, setNewHolidayDate] = useState('')
    const [newHolidayName, setNewHolidayName] = useState('')
    const [addingHoliday, setAddingHoliday] = useState(false)

    // Team SLA settings state
    interface TeamWithSLA {
        id: string
        name: string
        use_team_sla_settings: boolean
        working_hours?: WorkingHours
        holidays?: Holiday[]
        timezone?: string
    }
    const [managerTeams, setManagerTeams] = useState<TeamWithSLA[]>([])
    const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null)
    const [teamsLoading, setTeamsLoading] = useState(false)
    const [savingTeamSLA, setSavingTeamSLA] = useState(false)
    const [teamHolidayDate, setTeamHolidayDate] = useState('')
    const [teamHolidayName, setTeamHolidayName] = useState('')
    const [copyingFromTenant, setCopyingFromTenant] = useState(false)

    const { toast } = useToast()
    const { user } = useAuth()
    const supabase = createSupabaseClient()
    const tenantId = user?.tenant_id

    // Date filter presets
    const DATE_PRESETS = [
        { value: 'today', label: 'اليوم' },
        { value: 'week', label: 'آخر 7 أيام' },
        { value: 'month', label: 'آخر 30 يوم' },
        { value: 'quarter', label: 'آخر 3 أشهر' },
        { value: 'year', label: 'آخر سنة' },
        { value: 'custom', label: 'تاريخ مخصص' },
    ]

    const loadSettings = async () => {
        if (!tenantId) {
            console.error('No tenant ID available')
            setLoading(false)
            return
        }

        try {
            setLoading(true)

            // Load business settings using admin function with tenant_id
            const { data: settingsData, error: settingsError } = await supabase
                .rpc('admin_get_tenant_business_settings', { p_tenant_id: tenantId })

            if (settingsError) throw settingsError

            if (settingsData?.success) {
                const data = settingsData.data
                // Convert legacy format to enhanced if needed
                if (!data.working_hours && data.working_days) {
                    // Convert legacy working_days array to enhanced working_hours JSONB
                    const legacyDays = data.working_days || [0, 1, 2, 3, 4]
                    const legacyStart = data.working_hours_start || '08:00'
                    const legacyEnd = data.working_hours_end || '17:00'
                    
                    data.working_hours = {
                        sunday: { enabled: legacyDays.includes(0), start: legacyStart, end: legacyEnd },
                        monday: { enabled: legacyDays.includes(1), start: legacyStart, end: legacyEnd },
                        tuesday: { enabled: legacyDays.includes(2), start: legacyStart, end: legacyEnd },
                        wednesday: { enabled: legacyDays.includes(3), start: legacyStart, end: legacyEnd },
                        thursday: { enabled: legacyDays.includes(4), start: legacyStart, end: legacyEnd },
                        friday: { enabled: legacyDays.includes(5), start: legacyStart, end: legacyEnd },
                        saturday: { enabled: legacyDays.includes(6), start: legacyStart, end: legacyEnd },
                    }
                }
                // Ensure working_hours exists with defaults (deep clone to prevent shared reference)
                if (!data.working_hours) {
                    data.working_hours = JSON.parse(JSON.stringify(DEFAULT_WORKING_HOURS))
                }
                setBusinessSettings(data)
            }

            // Load escalation settings (thresholds moved here from business_settings)
            const { data: escalationData, error: escalationError } = await supabase
                .rpc('admin_get_tenant_escalation_settings', { tenant_id_param: tenantId })

            if (escalationError) {
                console.error('Failed to load escalation settings:', escalationError)
            } else if (escalationData?.success) {
                setEscalationSettings({
                    auto_escalation_enabled: escalationData.settings.auto_escalation_enabled || false,
                    auto_escalation_thresholds: escalationData.settings.auto_escalation_thresholds || {
                        warning_percent: 50,
                        critical_percent: 80,
                        response_threshold_hours: 24,
                        resolution_threshold_hours: 72
                    }
                })
            }

            // Load priorities using API route
            const prioritiesResponse = await fetch(`/api/admin/tenants/${tenantId}/priorities`)
            if (prioritiesResponse.ok) {
                const prioritiesData = await prioritiesResponse.json()
                setPriorities(prioritiesData.data || [])
            }

            // Load pending extension count
            const { data: countData } = await supabase.rpc('get_pending_extension_count')
            if (countData?.success) {
                setPendingCount(countData.count || 0)
            }

        } catch (error: any) {
            console.error('Failed to load settings:', error)
            toast({
                title: 'خطأ',
                description: 'فشل في تحميل الإعدادات',
                variant: 'destructive'
            })
        } finally {
            setLoading(false)
        }
    }

    const loadExtensionRequests = async () => {
        try {
            setExtensionsLoading(true)

            const { data, error } = await supabase.rpc('get_extension_requests', {
                p_ticket_id: null,
                p_status: null,
                p_limit: 500,
                p_offset: 0
            })

            if (error) throw error

            if (data?.success) {
                setExtensionRequests(data.requests || [])
            }
        } catch (error) {
            console.error('Failed to load extension requests:', error)
        } finally {
            setExtensionsLoading(false)
        }
    }

    // Calculate date range from preset
    const getExtDateRange = () => {
        const now = new Date()
        let from: Date | null = null
        let to: Date = now

        switch (extDatePreset) {
            case 'today':
                from = new Date(new Date().setHours(0, 0, 0, 0))
                break
            case 'week':
                from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
                break
            case 'month':
                from = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
                break
            case 'quarter':
                from = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
                break
            case 'year':
                from = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000)
                break
            case 'custom':
                from = extDateFrom ? new Date(extDateFrom) : null
                to = extDateTo ? new Date(extDateTo) : now
                break
        }

        return { from, to }
    }

    // Filter extension requests
    const filteredExtRequests = useMemo(() => {
        const { from, to } = getExtDateRange()

        return extensionRequests.filter(request => {
            // Status filter
            if (extStatusFilter !== 'all' && request.status !== extStatusFilter) {
                return false
            }

            // Date filter
            const requestDate = new Date(request.created_at)
            if (from && requestDate < from) return false
            if (to && requestDate > to) return false

            // Extension type filter
            if (extTypeFilter !== 'all' && request.extension_type !== extTypeFilter) {
                return false
            }

            // Search query
            if (extSearchQuery.trim()) {
                const query = extSearchQuery.toLowerCase()
                const ticketNumber = (request as any).ticket_number?.toLowerCase() || ''
                const ticketId = request.ticket_id.toLowerCase()
                const reason = request.reason.toLowerCase()
                const requesterName = request.requester?.full_name?.toLowerCase() || ''

                if (!ticketNumber.includes(query) &&
                    !ticketId.includes(query) &&
                    !reason.includes(query) &&
                    !requesterName.includes(query)) {
                    return false
                }
            }

            return true
        })
    }, [extensionRequests, extSearchQuery, extStatusFilter, extTypeFilter, extDatePreset, extDateFrom, extDateTo])

    const extPendingCount = filteredExtRequests.filter(r => r.status === 'pending').length
    const extApprovedCount = filteredExtRequests.filter(r => r.status === 'approved').length
    const extRejectedCount = filteredExtRequests.filter(r => r.status === 'rejected').length
    const hasActiveExtFilters = extSearchQuery || extStatusFilter !== 'all' || extTypeFilter !== 'all' || extDatePreset !== 'month'

    const clearExtFilters = () => {
        setExtSearchQuery('')
        setExtStatusFilter('all')
        setExtTypeFilter('all')
        setExtDatePreset('month')
        setExtDateFrom('')
        setExtDateTo('')
    }

    const formatExtDate = (dateStr: string) => {
        return new Date(dateStr).toLocaleString('ar-SA', {
            dateStyle: 'short',
            timeStyle: 'short'
        })
    }

    const handleRequestClick = (request: SLAExtensionRequest) => {
        if (request.status === 'pending') {
            setSelectedRequest(request)
            setReviewDialogOpen(true)
        }
    }

    // Load manager's teams with SLA settings
    const loadManagerTeams = async () => {
        setTeamsLoading(true)
        try {
            // Fetch manager's teams via API route
            const response = await fetch('/api/manager/my-teams')
            
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`)
            }

            const data = await response.json()

            console.log('🔍 Manager Teams API Response:', data)

            if (data?.success && data?.teams) {
                console.log('✅ Teams found:', data.teams.length)
                // Transform teams to include SLA settings
                const teamsWithSLA = data.teams.map((team: any) => ({
                    id: team.id,
                    name: team.name,
                    use_team_sla_settings: team.settings?.use_team_sla_settings || false,
                    working_hours: team.settings?.working_hours || null,
                    holidays: team.settings?.holidays || [],
                    timezone: team.settings?.timezone || 'Asia/Riyadh'
                }))
                console.log('📋 Transformed teams:', teamsWithSLA)
                setManagerTeams(teamsWithSLA)
            } else {
                console.log('⚠️ No teams or unsuccessful response:', data)
            }
        } catch (error: any) {
            console.error('❌ Error loading manager teams:', error)
        } finally {
            setTeamsLoading(false)
        }
    }

    useEffect(() => {
        if (tenantId) {
            loadSettings()
            loadExtensionRequests()
            loadManagerTeams()
        }
    }, [tenantId])

    const handleSaveBusinessSettings = async () => {
        if (!businessSettings || !tenantId) return

        try {
            setSaving(true)

            const { data, error } = await supabase.rpc('admin_update_tenant_business_settings', {
                p_tenant_id: tenantId,
                p_settings: {
                    timezone: businessSettings.timezone,
                    working_hours: businessSettings.working_hours,
                    holidays: businessSettings.holidays || []
                }
            })

            if (error) throw error

            toast({
                title: 'تم الحفظ',
                description: 'تم حفظ إعدادات العمل بنجاح'
            })
        } catch (error: any) {
            toast({
                title: 'خطأ',
                description: error.message || 'فشل في حفظ الإعدادات',
                variant: 'destructive'
            })
        } finally {
            setSaving(false)
        }
    }

    // Toggle a specific day's enabled status
    const toggleWorkingDay = (dayKey: keyof WorkingHours) => {
        if (!businessSettings?.working_hours) return

        setBusinessSettings({
            ...businessSettings,
            working_hours: {
                ...businessSettings.working_hours,
                [dayKey]: {
                    ...businessSettings.working_hours[dayKey],
                    enabled: !businessSettings.working_hours[dayKey].enabled
                }
            }
        })
    }

    // Update working hours for a specific day
    const updateDayHours = (dayKey: keyof WorkingHours, field: 'start' | 'end', value: string) => {
        if (!businessSettings?.working_hours) return

        setBusinessSettings({
            ...businessSettings,
            working_hours: {
                ...businessSettings.working_hours,
                [dayKey]: {
                    ...businessSettings.working_hours[dayKey],
                    [field]: value
                }
            }
        })
    }

    // Add a new holiday
    const addHoliday = () => {
        if (!businessSettings || !newHolidayDate || !newHolidayName.trim()) {
            toast({
                title: 'خطأ',
                description: 'يرجى إدخال التاريخ والاسم',
                variant: 'destructive'
            })
            return
        }

        const currentHolidays = businessSettings.holidays || []
        
        // Check for duplicate
        if (currentHolidays.some(h => h.date === newHolidayDate)) {
            toast({
                title: 'خطأ',
                description: 'هذا التاريخ موجود بالفعل',
                variant: 'destructive'
            })
            return
        }

        setBusinessSettings({
            ...businessSettings,
            holidays: [...currentHolidays, { date: newHolidayDate, name: newHolidayName.trim() }]
        })

        // Clear inputs
        setNewHolidayDate('')
        setNewHolidayName('')

        toast({
            title: 'تمت الإضافة',
            description: 'تمت إضافة العطلة (لا تنسى حفظ التغييرات)',
        })
    }

    // Remove a holiday
    const removeHoliday = (dateToRemove: string) => {
        if (!businessSettings) return

        const currentHolidays = businessSettings.holidays || []
        setBusinessSettings({
            ...businessSettings,
            holidays: currentHolidays.filter(h => h.date !== dateToRemove)
        })

        toast({
            title: 'تمت الإزالة',
            description: 'تمت إزالة العطلة (لا تنسى حفظ التغييرات)',
        })
    }

    // === TEAM SLA FUNCTIONS ===

    // Get selected team object
    const selectedTeam = managerTeams.find(t => t.id === selectedTeamId) || null

    // Toggle team SLA override
    const toggleTeamSLA = (teamId: string, enabled: boolean) => {
        setManagerTeams(prev => prev.map(team => 
            team.id === teamId 
                ? { 
                    ...team, 
                    use_team_sla_settings: enabled,
                    working_hours: enabled && !team.working_hours ? JSON.parse(JSON.stringify(DEFAULT_WORKING_HOURS)) : team.working_hours
                  }
                : team
        ))
    }

    // Update team working day
    const updateTeamWorkingDay = (teamId: string, dayKey: keyof WorkingHours, field: 'enabled' | 'start' | 'end', value: boolean | string) => {
        setManagerTeams(prev => prev.map(team => {
            if (team.id !== teamId || !team.working_hours) return team
            return {
                ...team,
                working_hours: {
                    ...team.working_hours,
                    [dayKey]: {
                        ...team.working_hours[dayKey],
                        [field]: value
                    }
                }
            }
        }))
    }

    // Add team holiday
    const addTeamHoliday = (teamId: string) => {
        if (!teamHolidayDate || !teamHolidayName.trim()) {
            toast({ title: 'خطأ', description: 'يرجى إدخال التاريخ والاسم', variant: 'destructive' })
            return
        }

        setManagerTeams(prev => prev.map(team => {
            if (team.id !== teamId) return team
            const currentHolidays = team.holidays || []
            if (currentHolidays.some(h => h.date === teamHolidayDate)) {
                toast({ title: 'خطأ', description: 'هذا التاريخ موجود بالفعل', variant: 'destructive' })
                return team
            }
            return {
                ...team,
                holidays: [...currentHolidays, { date: teamHolidayDate, name: teamHolidayName.trim() }]
            }
        }))

        setTeamHolidayDate('')
        setTeamHolidayName('')
    }

    // Remove team holiday
    const removeTeamHoliday = (teamId: string, dateToRemove: string) => {
        setManagerTeams(prev => prev.map(team => {
            if (team.id !== teamId) return team
            return {
                ...team,
                holidays: (team.holidays || []).filter(h => h.date !== dateToRemove)
            }
        }))
    }

    // Save team SLA settings
    const saveTeamSLASettings = async (teamId: string) => {
        const team = managerTeams.find(t => t.id === teamId)
        if (!team) return

        setSavingTeamSLA(true)
        try {
            const response = await fetch(`/api/teams/${teamId}/sla-settings`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    use_team_sla_settings: team.use_team_sla_settings,
                    working_hours: team.working_hours,
                    holidays: team.holidays,
                    timezone: team.timezone
                })
            })

            if (!response.ok) throw new Error('Failed to save')

            toast({ title: 'تم الحفظ', description: 'تم حفظ إعدادات SLA للفريق بنجاح' })
        } catch (error: any) {
            toast({ title: 'خطأ', description: 'فشل في حفظ إعدادات الفريق', variant: 'destructive' })
        } finally {
            setSavingTeamSLA(false)
        }
    }

    // Copy tenant settings to team
    const copyTenantToTeam = async (teamId: string) => {
        setCopyingFromTenant(true)
        try {
            const response = await fetch(`/api/teams/${teamId}/sla-settings`, {
                method: 'POST'
            })

            if (!response.ok) throw new Error('Failed to copy')

            const data = await response.json()

            if (data.settings) {
                setManagerTeams(prev => prev.map(team => 
                    team.id === teamId 
                        ? {
                            ...team,
                            use_team_sla_settings: true,
                            working_hours: data.settings.working_hours,
                            holidays: data.settings.holidays || [],
                            timezone: data.settings.timezone
                          }
                        : team
                ))
            }

            toast({ title: 'تم النسخ', description: 'تم نسخ إعدادات المستأجر إلى الفريق' })
        } catch (error: any) {
            toast({ title: 'خطأ', description: 'فشل نسخ الإعدادات', variant: 'destructive' })
        } finally {
            setCopyingFromTenant(false)
        }
    }

    const updateEscalationThreshold = (key: keyof EscalationSettings['auto_escalation_thresholds'], value: number) => {
        if (!escalationSettings) return

        setEscalationSettings({
            ...escalationSettings,
            auto_escalation_thresholds: {
                ...escalationSettings.auto_escalation_thresholds,
                [key]: value
            }
        })
    }

    const handleSaveEscalationSettings = async () => {
        if (!escalationSettings || !tenantId) return

        try {
            setSaving(true)

            const { data, error } = await supabase.rpc('admin_update_tenant_escalation_settings', {
                tenant_id_param: tenantId,
                p_settings: {
                    auto_escalation_enabled: escalationSettings.auto_escalation_enabled,
                    auto_escalation_thresholds: escalationSettings.auto_escalation_thresholds
                }
            })

            if (error) throw error

            toast({
                title: 'تم الحفظ',
                description: 'تم حفظ إعدادات التصعيد بنجاح'
            })
        } catch (error: any) {
            toast({
                title: 'خطأ',
                description: error.message || 'فشل في حفظ الإعدادات',
                variant: 'destructive'
            })
        } finally {
            setSaving(false)
        }
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
        )
    }

    return (
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="container mx-auto py-6 space-y-6"
        >
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-2xl font-bold flex items-center gap-2">
                        <Clock className="h-6 w-6" />
                        إعدادات SLA والتصعيد
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        إدارة إعدادات اتفاقية مستوى الخدمة وعتبات التصعيد
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    {pendingCount > 0 && (
                        <Badge variant="destructive" className="gap-1">
                            <Bell className="h-3 w-3" />
                            {pendingCount} طلب تمديد معلق
                        </Badge>
                    )}
                    <Button variant="outline" size="sm" onClick={loadSettings}>
                        <RefreshCw className="h-4 w-4 ml-2" />
                        تحديث
                    </Button>
                </div>
            </div>

            <Tabs defaultValue="thresholds" className="space-y-6">
                <TabsList className="grid w-full grid-cols-5">
                    <TabsTrigger value="thresholds" className="gap-2">
                        <AlertTriangle className="h-4 w-4" />
                        عتبات التصعيد
                    </TabsTrigger>
                    <TabsTrigger value="business-hours" className="gap-2">
                        <Building2 className="h-4 w-4" />
                        ساعات العمل
                    </TabsTrigger>
                    <TabsTrigger value="teams" className="gap-2">
                        <Users className="h-4 w-4" />
                        فرق SLA
                        {managerTeams.filter(t => t.use_team_sla_settings).length > 0 && (
                            <Badge variant="secondary" className="h-5 min-w-5 px-1 text-[10px]">
                                {managerTeams.filter(t => t.use_team_sla_settings).length}
                            </Badge>
                        )}
                    </TabsTrigger>
                    <TabsTrigger value="priorities" className="gap-2">
                        <Timer className="h-4 w-4" />
                        أولويات SLA
                    </TabsTrigger>
                    <TabsTrigger value="extensions" className="gap-2">
                        <Clock className="h-4 w-4" />
                        طلبات التمديد
                        {pendingCount > 0 && (
                            <Badge variant="destructive" className="h-5 min-w-5 px-1 text-[10px]">
                                {pendingCount}
                            </Badge>
                        )}
                    </TabsTrigger>
                </TabsList>

                {/* Escalation Thresholds Tab */}
                <TabsContent value="thresholds" className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <AlertTriangle className="h-5 w-5 text-amber-500" />
                                عتبات التصعيد
                            </CardTitle>
                            <CardDescription>
                                تحديد متى يتم إظهار تحذيرات SLA والتصعيد التلقائي
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-8">
                            {escalationSettings && (
                                <>
                                    {/* Auto-escalation toggle */}
                                    <div className="flex items-center justify-between rounded-lg border p-4">
                                        <div className="space-y-0.5">
                                            <Label className="text-base">تفعيل التصعيد التلقائي</Label>
                                            <p className="text-sm text-muted-foreground">
                                                تصعيد التذاكر تلقائياً عند تجاوز الحدود الزمنية
                                            </p>
                                        </div>
                                        <Switch
                                            checked={escalationSettings.auto_escalation_enabled}
                                            onCheckedChange={(checked) =>
                                                setEscalationSettings({
                                                    ...escalationSettings,
                                                    auto_escalation_enabled: checked,
                                                })
                                            }
                                        />
                                    </div>

                                    {/* Warning Threshold */}
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label className="text-base">عتبة التحذير</Label>
                                                <p className="text-sm text-muted-foreground">
                                                    عرض تحذير عند استهلاك هذه النسبة من الوقت
                                                </p>
                                            </div>
                                            <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                                                {escalationSettings.auto_escalation_thresholds.warning_percent}%
                                            </Badge>
                                        </div>
                                        <Slider
                                            value={[escalationSettings.auto_escalation_thresholds.warning_percent]}
                                            onValueChange={([v]) => updateEscalationThreshold('warning_percent', v)}
                                            min={10}
                                            max={90}
                                            step={5}
                                            className="py-2"
                                        />
                                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-amber-500 transition-all"
                                                style={{ width: `${escalationSettings.auto_escalation_thresholds.warning_percent}%` }}
                                            />
                                        </div>
                                    </div>

                                    <Separator />

                                    {/* Critical Threshold */}
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <Label className="text-base">عتبة الحرجة</Label>
                                                <p className="text-sm text-muted-foreground">
                                                    عرض تنبيه حرج عند استهلاك هذه النسبة
                                                </p>
                                            </div>
                                            <Badge variant="outline" className="bg-orange-50 text-orange-700 border-orange-200">
                                                {escalationSettings.auto_escalation_thresholds.critical_percent}%
                                            </Badge>
                                        </div>
                                        <Slider
                                            value={[escalationSettings.auto_escalation_thresholds.critical_percent]}
                                            onValueChange={([v]) => updateEscalationThreshold('critical_percent', v)}
                                            min={50}
                                            max={99}
                                            step={5}
                                            className="py-2"
                                        />
                                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-orange-500 transition-all"
                                                style={{ width: `${escalationSettings.auto_escalation_thresholds.critical_percent}%` }}
                                            />
                                        </div>
                                    </div>

                                    <div className="flex justify-end pt-4">
                                        <Button onClick={handleSaveEscalationSettings} disabled={saving}>
                                            {saving && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                                            <Save className="ml-2 h-4 w-4" />
                                            حفظ التغييرات
                                        </Button>
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Business Hours Tab */}
                <TabsContent value="business-hours" className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Building2 className="h-5 w-5 text-blue-500" />
                                ساعات العمل
                            </CardTitle>
                            <CardDescription>
                                تحديد أيام وساعات العمل لحساب SLA
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            {businessSettings && (
                                <>
                                    {/* Enhanced Per-Day Working Hours Configuration */}
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-base">ساعات العمل لكل يوم</Label>
                                            <p className="text-xs text-muted-foreground">
                                                يمكن تعيين ساعات مختلفة لكل يوم
                                            </p>
                                        </div>
                                        
                                        <div className="border rounded-lg divide-y">
                                            {DAYS_OF_WEEK.map((day) => {
                                                const dayConfig = businessSettings.working_hours?.[day.key]
                                                const isEnabled = dayConfig?.enabled ?? false
                                                
                                                return (
                                                    <div 
                                                        key={day.key} 
                                                        className={cn(
                                                            "flex items-center gap-4 p-3 transition-colors",
                                                            !isEnabled && "bg-muted/30"
                                                        )}
                                                    >
                                                        {/* Day Toggle */}
                                                        <div className="flex items-center gap-2 min-w-[120px]">
                                                            <Switch
                                                                checked={isEnabled}
                                                                onCheckedChange={() => toggleWorkingDay(day.key)}
                                                            />
                                                            <span className={cn(
                                                                "font-medium text-sm",
                                                                !isEnabled && "text-muted-foreground"
                                                            )}>
                                                                {day.label}
                                                            </span>
                                                        </div>
                                                        
                                                        {/* Time Inputs (only shown when enabled) */}
                                                        {isEnabled && dayConfig && (
                                                            <div className="flex items-center gap-3 flex-1">
                                                                <div className="flex items-center gap-2">
                                                                    <Label className="text-xs text-muted-foreground whitespace-nowrap">من</Label>
                                                                    <Input
                                                                        type="time"
                                                                        value={dayConfig.start}
                                                                        onChange={(e) => updateDayHours(day.key, 'start', e.target.value)}
                                                                        className="w-[120px] h-8 text-sm"
                                                                    />
                                                                </div>
                                                                <div className="flex items-center gap-2">
                                                                    <Label className="text-xs text-muted-foreground whitespace-nowrap">إلى</Label>
                                                                    <Input
                                                                        type="time"
                                                                        value={dayConfig.end}
                                                                        onChange={(e) => updateDayHours(day.key, 'end', e.target.value)}
                                                                        className="w-[120px] h-8 text-sm"
                                                                    />
                                                                </div>
                                                            </div>
                                                        )}
                                                        
                                                        {!isEnabled && (
                                                            <span className="text-sm text-muted-foreground">
                                                                يوم عطلة
                                                            </span>
                                                        )}
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    </div>

                                    <Separator />

                                    {/* Timezone */}
                                    <div className="space-y-2">
                                        <Label>المنطقة الزمنية</Label>
                                        <Input
                                            value={businessSettings.timezone}
                                            onChange={(e) => setBusinessSettings({
                                                ...businessSettings,
                                                timezone: e.target.value
                                            })}
                                            placeholder="UTC"
                                        />
                                    </div>

                                    <Separator />

                                    {/* Holidays Section */}
                                    <div className="space-y-4">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-base">العطلات الرسمية</Label>
                                            <Badge variant="outline">
                                                {businessSettings.holidays?.length || 0} عطلة
                                            </Badge>
                                        </div>

                                        {/* Add Holiday Form */}
                                        <div className="flex flex-wrap gap-3 p-4 bg-muted/30 rounded-lg">
                                            <div className="flex-1 min-w-[150px]">
                                                <Label className="text-xs text-muted-foreground">التاريخ</Label>
                                                <Input
                                                    type="date"
                                                    value={newHolidayDate}
                                                    onChange={(e) => setNewHolidayDate(e.target.value)}
                                                    className="h-9"
                                                />
                                            </div>
                                            <div className="flex-[2] min-w-[200px]">
                                                <Label className="text-xs text-muted-foreground">اسم العطلة</Label>
                                                <Input
                                                    value={newHolidayName}
                                                    onChange={(e) => setNewHolidayName(e.target.value)}
                                                    placeholder="مثال: عيد الفطر"
                                                    className="h-9"
                                                />
                                            </div>
                                            <div className="flex items-end">
                                                <Button
                                                    type="button"
                                                    variant="secondary"
                                                    size="sm"
                                                    onClick={addHoliday}
                                                    className="h-9"
                                                >
                                                    <Calendar className="ml-1 h-4 w-4" />
                                                    إضافة
                                                </Button>
                                            </div>
                                        </div>

                                        {/* Holidays List */}
                                        {businessSettings.holidays && businessSettings.holidays.length > 0 ? (
                                            <div className="border rounded-lg divide-y max-h-[250px] overflow-y-auto">
                                                {businessSettings.holidays
                                                    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
                                                    .map((holiday) => (
                                                        <div
                                                            key={holiday.date}
                                                            className="flex items-center justify-between p-3 hover:bg-muted/50"
                                                        >
                                                            <div className="flex items-center gap-3">
                                                                <Calendar className="h-4 w-4 text-muted-foreground" />
                                                                <div>
                                                                    <div className="font-medium text-sm">{holiday.name}</div>
                                                                    <div className="text-xs text-muted-foreground">
                                                                        {new Date(holiday.date).toLocaleDateString('ar-SA', {
                                                                            weekday: 'long',
                                                                            year: 'numeric',
                                                                            month: 'long',
                                                                            day: 'numeric'
                                                                        })}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <Button
                                                                variant="ghost"
                                                                size="sm"
                                                                onClick={() => removeHoliday(holiday.date)}
                                                                className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                                                            >
                                                                <X className="h-4 w-4" />
                                                            </Button>
                                                        </div>
                                                    ))}
                                            </div>
                                        ) : (
                                            <div className="text-center py-6 text-muted-foreground text-sm border rounded-lg">
                                                لا توجد عطلات مضافة
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex justify-end pt-4">
                                        <Button onClick={handleSaveBusinessSettings} disabled={saving}>
                                            {saving && <Loader2 className="ml-2 h-4 w-4 animate-spin" />}
                                            <Save className="ml-2 h-4 w-4" />
                                            حفظ التغييرات
                                        </Button>
                                    </div>
                                </>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Priorities Tab */}
                <TabsContent value="priorities" className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Timer className="h-5 w-5 text-purple-500" />
                                إعدادات SLA حسب الأولوية
                            </CardTitle>
                            <CardDescription>
                                عرض مهل الاستجابة والحل لكل مستوى أولوية
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="space-y-4">
                                {priorities.map((priority) => (
                                    <div
                                        key={priority.id}
                                        className="flex items-center justify-between p-4 border rounded-lg hover:bg-muted/50 transition-colors"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div
                                                className="w-3 h-3 rounded-full"
                                                style={{ backgroundColor: priority.color || '#6b7280' }}
                                            />
                                            <div>
                                                <div className="font-medium flex items-center gap-2">
                                                    {priority.name}
                                                    {priority.is_default && (
                                                        <Badge variant="secondary" className="text-xs">افتراضي</Badge>
                                                    )}
                                                </div>
                                                <div className="text-sm text-muted-foreground">
                                                    المستوى {priority.level}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-6 text-sm">
                                            <div className="text-center">
                                                <div className="text-muted-foreground">الاستجابة</div>
                                                <div className="font-medium text-blue-600">
                                                    {priority.response_time_hours} ساعة
                                                </div>
                                            </div>
                                            <div className="text-center">
                                                <div className="text-muted-foreground">الحل</div>
                                                <div className="font-medium text-green-600">
                                                    {priority.resolution_time_hours} ساعة
                                                </div>
                                            </div>
                                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                                        </div>
                                    </div>
                                ))}

                                {priorities.length === 0 && (
                                    <div className="text-center py-8 text-muted-foreground">
                                        <Timer className="h-8 w-8 mx-auto mb-2 opacity-50" />
                                        <p>لم يتم تحديد أولويات</p>
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Teams SLA Tab */}
                <TabsContent value="teams" className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Users className="h-5 w-5 text-blue-500" />
                                إعدادات SLA للفرق
                            </CardTitle>
                            <CardDescription>
                                تجاوز إعدادات SLA على مستوى الفريق - سيتم دمج العطلات مع عطلات المستأجر
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                            {teamsLoading ? (
                                <div className="flex items-center justify-center py-8">
                                    <Loader2 className="h-6 w-6 animate-spin" />
                                </div>
                            ) : managerTeams.length === 0 ? (
                                <div className="text-center py-8 text-muted-foreground">
                                    <Users className="h-8 w-8 mx-auto mb-2 opacity-50" />
                                    <p>لا توجد فرق تحت إدارتك</p>
                                </div>
                            ) : (
                                <div className="space-y-6">
                                    {/* Team Selection */}
                                    <div className="space-y-2">
                                        <Label>اختر الفريق</Label>
                                        <Select value={selectedTeamId || ''} onValueChange={setSelectedTeamId}>
                                            <SelectTrigger>
                                                <SelectValue placeholder="اختر فريق لتعديل إعداداته" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {managerTeams.map(team => (
                                                    <SelectItem key={team.id} value={team.id}>
                                                        <div className="flex items-center gap-2">
                                                            {team.name}
                                                            {team.use_team_sla_settings && (
                                                                <Badge variant="secondary" className="text-xs">مخصص</Badge>
                                                            )}
                                                        </div>
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    {/* Team Settings Panel */}
                                    {selectedTeam && (
                                        <div className="border rounded-lg p-4 space-y-6">
                                            {/* SLA Override Toggle */}
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <Label className="text-base font-medium">تفعيل إعدادات SLA مخصصة</Label>
                                                    <p className="text-sm text-muted-foreground">
                                                        عند التفعيل، سيستخدم هذا الفريق ساعات عمل خاصة به
                                                    </p>
                                                </div>
                                                <Switch
                                                    checked={selectedTeam.use_team_sla_settings}
                                                    onCheckedChange={(checked) => toggleTeamSLA(selectedTeam.id, checked)}
                                                />
                                            </div>

                                            {/* Copy from Tenant Button */}
                                            {selectedTeam.use_team_sla_settings && (
                                                <div className="flex items-center gap-2">
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={() => copyTenantToTeam(selectedTeam.id)}
                                                        disabled={copyingFromTenant}
                                                    >
                                                        {copyingFromTenant ? (
                                                            <Loader2 className="h-4 w-4 animate-spin ml-2" />
                                                        ) : (
                                                            <Copy className="h-4 w-4 ml-2" />
                                                        )}
                                                        نسخ من إعدادات المستأجر
                                                    </Button>
                                                </div>
                                            )}

                                            {/* Working Hours Section */}
                                            {selectedTeam.use_team_sla_settings && selectedTeam.working_hours && (
                                                <>
                                                    <Separator />
                                                    <div className="space-y-4">
                                                        <Label className="text-base font-medium">ساعات العمل للفريق</Label>
                                                        <div className="grid gap-3">
                                                            {DAYS_OF_WEEK.map(day => {
                                                                const dayConfig = selectedTeam.working_hours?.[day.key] || { enabled: false, start: '09:00', end: '17:00' }
                                                                return (
                                                                    <div key={day.key} className="flex items-center gap-4 p-3 rounded-lg bg-muted/30">
                                                                        <Switch
                                                                            checked={dayConfig.enabled}
                                                                            onCheckedChange={(v) => updateTeamWorkingDay(selectedTeam.id, day.key, 'enabled', v)}
                                                                        />
                                                                        <span className="w-20 font-medium">{day.label}</span>
                                                                        {dayConfig.enabled ? (
                                                                            <div className="flex items-center gap-2 flex-1">
                                                                                <Input
                                                                                    type="time"
                                                                                    value={dayConfig.start}
                                                                                    onChange={(e) => updateTeamWorkingDay(selectedTeam.id, day.key, 'start', e.target.value)}
                                                                                    className="w-32"
                                                                                />
                                                                                <span>إلى</span>
                                                                                <Input
                                                                                    type="time"
                                                                                    value={dayConfig.end}
                                                                                    onChange={(e) => updateTeamWorkingDay(selectedTeam.id, day.key, 'end', e.target.value)}
                                                                                    className="w-32"
                                                                                />
                                                                            </div>
                                                                        ) : (
                                                                            <span className="text-muted-foreground text-sm">يوم عطلة</span>
                                                                        )}
                                                                    </div>
                                                                )
                                                            })}
                                                        </div>
                                                    </div>

                                                    {/* Team Holidays Section */}
                                                    <Separator />
                                                    <div className="space-y-4">
                                                        <Label className="text-base font-medium">عطلات الفريق</Label>
                                                        <p className="text-sm text-muted-foreground">
                                                            سيتم دمج هذه العطلات مع عطلات المستأجر
                                                        </p>
                                                        
                                                        {/* Add Holiday Form */}
                                                        <div className="flex gap-2">
                                                            <Input
                                                                type="date"
                                                                value={teamHolidayDate}
                                                                onChange={(e) => setTeamHolidayDate(e.target.value)}
                                                                className="w-40"
                                                            />
                                                            <Input
                                                                placeholder="اسم العطلة"
                                                                value={teamHolidayName}
                                                                onChange={(e) => setTeamHolidayName(e.target.value)}
                                                                className="flex-1"
                                                            />
                                                            <Button
                                                                variant="outline"
                                                                onClick={() => addTeamHoliday(selectedTeam.id)}
                                                            >
                                                                إضافة
                                                            </Button>
                                                        </div>

                                                        {/* Holiday List */}
                                                        {selectedTeam.holidays && selectedTeam.holidays.length > 0 && (
                                                            <div className="space-y-2">
                                                                {selectedTeam.holidays.map(holiday => (
                                                                    <div key={holiday.date} className="flex items-center justify-between p-2 rounded-lg bg-muted/30">
                                                                        <div className="flex items-center gap-3">
                                                                            <Calendar className="h-4 w-4 text-muted-foreground" />
                                                                            <span className="font-medium">{holiday.name}</span>
                                                                            <span className="text-muted-foreground text-sm">({holiday.date})</span>
                                                                        </div>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            onClick={() => removeTeamHoliday(selectedTeam.id, holiday.date)}
                                                                        >
                                                                            <X className="h-4 w-4" />
                                                                        </Button>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                </>
                                            )}

                                            {/* Save Button */}
                                            <div className="flex justify-end pt-4 border-t">
                                                <Button
                                                    onClick={() => saveTeamSLASettings(selectedTeam.id)}
                                                    disabled={savingTeamSLA}
                                                >
                                                    {savingTeamSLA ? (
                                                        <Loader2 className="h-4 w-4 animate-spin ml-2" />
                                                    ) : (
                                                        <Save className="h-4 w-4 ml-2" />
                                                    )}
                                                    حفظ إعدادات الفريق
                                                </Button>
                                            </div>
                                        </div>
                                    )}

                                    {!selectedTeamId && (
                                        <div className="text-center py-8 text-muted-foreground border rounded-lg border-dashed">
                                            <Users className="h-8 w-8 mx-auto mb-2 opacity-50" />
                                            <p>اختر فريقًا من القائمة أعلاه لتعديل إعداداته</p>
                                        </div>
                                    )}
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                {/* Extension Requests Tab */}
                <TabsContent value="extensions" className="space-y-6">
                    {/* Advanced Filters */}
                    <Card>
                        <CardHeader
                            className="cursor-pointer hover:bg-muted/50 transition-colors"
                            onClick={() => setFiltersOpen(!filtersOpen)}
                        >
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Filter className="h-4 w-4" />
                                    <CardTitle className="text-base">فلاتر البحث المتقدم</CardTitle>
                                    {hasActiveExtFilters && (
                                        <Badge variant="secondary" className="text-xs">
                                            فلاتر نشطة
                                        </Badge>
                                    )}
                                </div>
                                <ChevronDown className={cn(
                                    "h-4 w-4 transition-transform",
                                    filtersOpen && "rotate-180"
                                )} />
                            </div>
                        </CardHeader>
                        {filtersOpen && (
                            <CardContent className="pt-0 space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                                    <div className="space-y-2">
                                        <Label>بحث</Label>
                                        <div className="relative">
                                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                            <Input
                                                placeholder="رقم التذكرة، السبب، اسم الموظف..."
                                                value={extSearchQuery}
                                                onChange={(e) => setExtSearchQuery(e.target.value)}
                                                className="pr-9"
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>الحالة</Label>
                                        <select
                                            value={extStatusFilter}
                                            onChange={(e) => setExtStatusFilter(e.target.value)}
                                            className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                                        >
                                            <option value="all">الكل</option>
                                            <option value="pending">قيد الانتظار</option>
                                            <option value="approved">موافق عليه</option>
                                            <option value="rejected">مرفوض</option>
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>نوع التمديد</Label>
                                        <select
                                            value={extTypeFilter}
                                            onChange={(e) => setExtTypeFilter(e.target.value)}
                                            className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                                        >
                                            <option value="all">الكل</option>
                                            <option value="response">تمديد الرد</option>
                                            <option value="resolution">تمديد الحل</option>
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label>الفترة الزمنية</Label>
                                        <select
                                            value={extDatePreset}
                                            onChange={(e) => setExtDatePreset(e.target.value)}
                                            className="w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
                                        >
                                            {DATE_PRESETS.map(preset => (
                                                <option key={preset.value} value={preset.value}>
                                                    {preset.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <Label className="invisible">إجراءات</Label>
                                        <Button
                                            variant="outline"
                                            onClick={clearExtFilters}
                                            disabled={!hasActiveExtFilters}
                                            className="w-full"
                                        >
                                            <X className="h-4 w-4 ml-2" />
                                            مسح الفلاتر
                                        </Button>
                                    </div>
                                </div>
                                {extDatePreset === 'custom' && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t">
                                        <div className="space-y-2">
                                            <Label>من تاريخ</Label>
                                            <Input type="date" value={extDateFrom} onChange={(e) => setExtDateFrom(e.target.value)} />
                                        </div>
                                        <div className="space-y-2">
                                            <Label>إلى تاريخ</Label>
                                            <Input type="date" value={extDateTo} onChange={(e) => setExtDateTo(e.target.value)} />
                                        </div>
                                    </div>
                                )}
                                <div className="flex items-center gap-2 text-sm text-muted-foreground pt-2 border-t">
                                    <span>النتائج:</span>
                                    <Badge variant="outline">{filteredExtRequests.length} طلب</Badge>
                                    <span>من أصل</span>
                                    <Badge variant="outline">{extensionRequests.length} طلب</Badge>
                                </div>
                            </CardContent>
                        )}
                    </Card>

                    {/* Stats Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <Card>
                            <CardContent className="p-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-full bg-primary/10">
                                        <Clock className="h-5 w-5 text-primary" />
                                    </div>
                                    <div>
                                        <p className="text-2xl font-bold">{filteredExtRequests.length}</p>
                                        <p className="text-sm text-muted-foreground">إجمالي الطلبات</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-full bg-amber-100">
                                        <AlertCircle className="h-5 w-5 text-amber-600" />
                                    </div>
                                    <div>
                                        <p className="text-2xl font-bold">{extPendingCount}</p>
                                        <p className="text-sm text-muted-foreground">قيد الانتظار</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-full bg-emerald-100">
                                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                                    </div>
                                    <div>
                                        <p className="text-2xl font-bold">{extApprovedCount}</p>
                                        <p className="text-sm text-muted-foreground">موافق عليها</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardContent className="p-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-full bg-red-100">
                                        <XCircle className="h-5 w-5 text-red-600" />
                                    </div>
                                    <div>
                                        <p className="text-2xl font-bold">{extRejectedCount}</p>
                                        <p className="text-sm text-muted-foreground">مرفوضة</p>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Extension Requests List */}
                    <Card>
                        <CardHeader>
                            <div className="flex items-center justify-between">
                                <div>
                                    <CardTitle className="flex items-center gap-2">
                                        <Clock className="h-5 w-5 text-amber-500" />
                                        طلبات تمديد SLA
                                    </CardTitle>
                                    <CardDescription>مراجعة والموافقة على طلبات التمديد من الموظفين</CardDescription>
                                </div>
                                <Button variant="outline" size="sm" onClick={loadExtensionRequests}>
                                    <RefreshCw className="h-4 w-4 ml-2" />
                                    تحديث
                                </Button>
                            </div>
                        </CardHeader>
                        <CardContent>
                            {extensionsLoading ? (
                                <div className="flex justify-center py-12">
                                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                                </div>
                            ) : filteredExtRequests.length === 0 ? (
                                <div className="text-center py-12 text-muted-foreground">
                                    <Clock className="h-12 w-12 mx-auto mb-3 opacity-50" />
                                    <p className="text-lg">لا توجد طلبات تمديد</p>
                                    {hasActiveExtFilters && (
                                        <Button variant="outline" onClick={clearExtFilters} className="mt-4">
                                            <X className="h-4 w-4 ml-2" />
                                            مسح الفلاتر
                                        </Button>
                                    )}
                                </div>
                            ) : (
                                <div className="space-y-3 max-h-[600px] overflow-y-auto">
                                    {filteredExtRequests.map((request) => (
                                        <div
                                            key={request.id}
                                            className={cn(
                                                "flex items-start gap-4 p-4 border rounded-lg transition-colors",
                                                request.status === 'pending'
                                                    ? "cursor-pointer hover:bg-amber-50/50 border-amber-200 bg-amber-50/30"
                                                    : "bg-muted/20"
                                            )}
                                            onClick={() => handleRequestClick(request)}
                                        >
                                            <div className="mt-1">
                                                {request.status === 'pending' && <AlertCircle className="h-5 w-5 text-amber-500" />}
                                                {request.status === 'approved' && <CheckCircle2 className="h-5 w-5 text-emerald-500" />}
                                                {request.status === 'rejected' && <XCircle className="h-5 w-5 text-red-500" />}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-3 mb-2 flex-wrap">
                                                    <span className="font-medium">التذكرة #{(request as any).ticket_number || request.ticket_id.slice(0, 8)}</span>
                                                    <Badge variant="secondary">{request.extension_type === 'response' ? 'تمديد الرد' : 'تمديد الحل'}</Badge>
                                                    <span className="text-sm font-medium text-primary">+{request.extension_hours} ساعة</span>
                                                    {request.status === 'pending' && <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">قيد الانتظار</Badge>}
                                                    {request.status === 'approved' && <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200">موافق عليه</Badge>}
                                                    {request.status === 'rejected' && <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">مرفوض</Badge>}
                                                </div>
                                                <p className="text-sm text-muted-foreground mb-2"><strong>السبب:</strong> {request.reason}</p>
                                                <div className="flex items-center gap-4 text-xs text-muted-foreground flex-wrap">
                                                    <span className="flex items-center gap-1"><User className="h-3 w-3" />{request.requester?.full_name}</span>
                                                    <span className="flex items-center gap-1"><Calendar className="h-3 w-3" />{formatExtDate(request.created_at)}</span>
                                                </div>
                                                {request.status !== 'pending' && request.reviewer && (
                                                    <div className="mt-3 pt-3 border-t text-sm">
                                                        <span className="text-muted-foreground">{request.status === 'approved' ? 'وافق عليه:' : 'رفضه:'} </span>
                                                        <span className="font-medium">{request.reviewer.full_name}</span>
                                                    </div>
                                                )}
                                            </div>
                                            {request.status === 'pending' && <ChevronRight className="h-5 w-5 text-muted-foreground" />}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    <SLAExtensionReviewDialog
                        open={reviewDialogOpen}
                        onOpenChange={setReviewDialogOpen}
                        request={selectedRequest}
                        onSuccess={loadExtensionRequests}
                    />
                </TabsContent>
            </Tabs>
        </motion.div>
    )
}
