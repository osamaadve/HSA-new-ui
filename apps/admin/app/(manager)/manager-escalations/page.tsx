/**
 * Enhanced Manager Escalations Page
 * 
 * Escalation management with breach radar:
 * - Stats cards for SLA breaches and escalations
 * - Type filtering (all, sla, escalated)
 * - Urgency level indicators
 * - Quick action dropdowns
 * - Real-time updates
 */

'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useRouter } from 'next/navigation'
import {
    AlertTriangle, Clock, TrendingUp, RefreshCw,
    Search, Loader2, MoreHorizontal, ArrowUpRight,
    UserPlus, Shield, Phone, Mail, CheckCircle2,
    XCircle, User, Filter, ChevronDown
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { useEscalationsRealtime } from '@/lib/hooks/use-ticket-realtime'

interface Escalation {
    id: string
    ticket_id: string
    ticket_number: string
    subject: string
    description?: string
    type: 'manual' | 'sla_breach' | 'auto'
    reason?: string
    status: 'pending' | 'in_progress' | 'resolved' | 'dismissed'
    priority_name?: string
    priority_level?: number
    created_at: string
    sla_deadline?: string
    sla_hours_remaining?: number
    assignee_id?: string
    assignee_name?: string
    requester_name?: string
    requester_email?: string
    category_name?: string
}

// Urgency levels based on time remaining
const getUrgencyLevel = (hoursRemaining?: number) => {
    if (hoursRemaining === undefined) return { level: 'normal', label: 'عادي', color: 'bg-slate-500', textColor: 'text-slate-600' }
    if (hoursRemaining < 0) return { level: 'breached', label: 'تم الخرق', color: 'bg-rose-600', textColor: 'text-rose-600' }
    if (hoursRemaining < 1) return { level: 'critical', label: 'حرج جداً', color: 'bg-rose-500', textColor: 'text-rose-600' }
    if (hoursRemaining < 4) return { level: 'high', label: 'حرج', color: 'bg-orange-500', textColor: 'text-orange-600' }
    if (hoursRemaining < 8) return { level: 'medium', label: 'متوسط', color: 'bg-amber-500', textColor: 'text-amber-600' }
    return { level: 'low', label: 'منخفض', color: 'bg-emerald-500', textColor: 'text-emerald-600' }
}

// Type configuration
const typeConfig = {
    manual: { label: 'يدوي', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300', icon: User },
    sla_breach: { label: 'خرق SLA', color: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300', icon: Clock },
    auto: { label: 'تلقائي', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300', icon: AlertTriangle }
}

// Status configuration
const statusConfig = {
    pending: { label: 'معلق', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' },
    in_progress: { label: 'قيد المعالجة', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' },
    resolved: { label: 'تم الحل', color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' },
    dismissed: { label: 'مرفوض', color: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' }
}

// Animation variants
const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.05 } }
}

const itemVariants = {
    hidden: { opacity: 0, x: -20 },
    visible: { opacity: 1, x: 0 }
}

export default function ManagerEscalationsPage() {
    const router = useRouter()
    const [escalations, setEscalations] = useState<Escalation[]>([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [searchQuery, setSearchQuery] = useState('')
    const [filterType, setFilterType] = useState<'all' | 'sla' | 'escalated'>('all')

    const loadEscalations = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true)
            else setLoading(true)

            const response = await fetch('/api/manager/escalations')
            if (!response.ok) throw new Error('Failed to load escalations')

            const result = await response.json()
            setEscalations(result.data || [])
        } catch (error) {
            console.error('Error loading escalations:', error)
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [])

    // Real-time updates for escalations
    useEscalationsRealtime(() => loadEscalations())

    useEffect(() => {
        loadEscalations()
    }, [loadEscalations])

    // Filter escalations
    const filteredEscalations = useMemo(() => {
        return escalations.filter(esc => {
            // Search filter
            const matchesSearch = !searchQuery ||
                esc.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
                esc.ticket_number.includes(searchQuery) ||
                esc.requester_name?.toLowerCase().includes(searchQuery.toLowerCase())

            // Type filter
            let matchesType = true
            if (filterType === 'sla') {
                matchesType = esc.type === 'sla_breach'
            } else if (filterType === 'escalated') {
                matchesType = esc.type === 'manual' || esc.type === 'auto'
            }

            return matchesSearch && matchesType
        })
    }, [escalations, searchQuery, filterType])

    // Stats
    const stats = useMemo(() => {
        const total = escalations.length
        const slaBreaches = escalations.filter(e => e.type === 'sla_breach').length
        const manualEscalations = escalations.filter(e => e.type === 'manual' || e.type === 'auto').length
        const critical = escalations.filter(e => {
            const urgency = getUrgencyLevel(e.sla_hours_remaining)
            return urgency.level === 'critical' || urgency.level === 'breached'
        }).length
        return { total, slaBreaches, manualEscalations, critical }
    }, [escalations])

    const handleOverride = async (escalationId: string) => {
        console.log('Override escalation', escalationId)
    }

    const handleReassign = async (escalationId: string) => {
        console.log('Force reassign', escalationId)
    }

    return (
        <motion.div
            className="space-y-6 p-1"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
        >
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">رادار التصعيد</h1>
                    <p className="text-muted-foreground">
                        إدارة التصعيدات وخروقات SLA
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => loadEscalations(true)}
                        disabled={refreshing}
                        className="gap-2"
                    >
                        <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
                        تحديث
                    </Button>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0 }}
                >
                    <Card className="bg-gradient-to-br from-slate-500/10 to-transparent border-slate-200/50">
                        <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-xs text-muted-foreground">الإجمالي</p>
                                    <p className="text-2xl font-bold">{stats.total}</p>
                                </div>
                                <AlertTriangle className="h-8 w-8 text-slate-500/50" />
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                >
                    <Card className="bg-gradient-to-br from-rose-500/10 to-transparent border-rose-200/50">
                        <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-xs text-muted-foreground">خروقات SLA</p>
                                    <p className="text-2xl font-bold text-rose-600">{stats.slaBreaches}</p>
                                </div>
                                <Clock className="h-8 w-8 text-rose-500/50" />
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                >
                    <Card className="bg-gradient-to-br from-orange-500/10 to-transparent border-orange-200/50">
                        <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-xs text-muted-foreground">تصعيدات</p>
                                    <p className="text-2xl font-bold text-orange-600">{stats.manualEscalations}</p>
                                </div>
                                <TrendingUp className="h-8 w-8 text-orange-500/50" />
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>

                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                >
                    <Card className="bg-gradient-to-br from-red-500/10 to-transparent border-red-200/50">
                        <CardContent className="p-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-xs text-muted-foreground">حرج</p>
                                    <p className="text-2xl font-bold text-red-600">{stats.critical}</p>
                                </div>
                                <Shield className="h-8 w-8 text-red-500/50" />
                            </div>
                        </CardContent>
                    </Card>
                </motion.div>
            </div>

            {/* Filters */}
            <Card>
                <CardContent className="p-4">
                    <div className="flex flex-wrap items-center gap-4">
                        {/* Search */}
                        <div className="relative flex-1 min-w-[200px]">
                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="بحث في التصعيدات..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pr-10"
                            />
                        </div>

                        {/* Type Filter */}
                        <div className="flex items-center gap-2">
                            <Button
                                variant={filterType === 'all' ? 'default' : 'outline'}
                                size="sm"
                                onClick={() => setFilterType('all')}
                            >
                                الكل
                            </Button>
                            <Button
                                variant={filterType === 'sla' ? 'default' : 'outline'}
                                size="sm"
                                onClick={() => setFilterType('sla')}
                                className="gap-2"
                            >
                                <Clock className="h-4 w-4" />
                                SLA
                            </Button>
                            <Button
                                variant={filterType === 'escalated' ? 'default' : 'outline'}
                                size="sm"
                                onClick={() => setFilterType('escalated')}
                                className="gap-2"
                            >
                                <TrendingUp className="h-4 w-4" />
                                تصعيدات
                            </Button>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Escalations List */}
            <Card>
                <CardHeader className="border-b">
                    <CardTitle>قائمة التصعيدات</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    {loading ? (
                        <div className="flex items-center justify-center py-12">
                            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                        </div>
                    ) : filteredEscalations.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <CheckCircle2 className="mb-4 h-12 w-12 text-emerald-500/50" />
                            <p className="font-medium text-emerald-600">لا توجد تصعيدات</p>
                            <p className="text-sm text-muted-foreground">
                                {searchQuery || filterType !== 'all' ? 'جرب تغيير الفلاتر' : 'كل شيء تحت السيطرة!'}
                            </p>
                        </div>
                    ) : (
                        <motion.div
                            className="divide-y"
                            variants={containerVariants}
                            initial="hidden"
                            animate="visible"
                        >
                            {filteredEscalations.map((escalation) => {
                                const urgency = getUrgencyLevel(escalation.sla_hours_remaining)
                                const typeCfg = typeConfig[escalation.type]
                                const statusCfg = statusConfig[escalation.status]
                                const TypeIcon = typeCfg.icon

                                return (
                                    <motion.div
                                        key={escalation.id}
                                        variants={itemVariants}
                                        className={cn(
                                            'group relative flex items-start gap-4 p-4 transition-colors hover:bg-muted/30',
                                            urgency.level === 'critical' || urgency.level === 'breached' ? 'bg-rose-50/50 dark:bg-rose-900/10' : ''
                                        )}
                                    >
                                        {/* Urgency Indicator */}
                                        <div className={cn(
                                            'absolute right-0 top-0 h-full w-1',
                                            urgency.color
                                        )} />

                                        {/* Icon */}
                                        <div className={cn(
                                            'flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full',
                                            typeCfg.color
                                        )}>
                                            <TypeIcon className="h-5 w-5" />
                                        </div>

                                        {/* Content */}
                                        <div className="flex-1 min-w-0">
                                            <div className="flex flex-wrap items-center gap-2 mb-1">
                                                <Badge variant="outline" className="text-xs font-mono">
                                                    {escalation.ticket_number}
                                                </Badge>
                                                <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', typeCfg.color)}>
                                                    {typeCfg.label}
                                                </span>
                                                <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', statusCfg.color)}>
                                                    {statusCfg.label}
                                                </span>
                                                {escalation.priority_name && (
                                                    <span className="text-xs text-muted-foreground">
                                                        الأولوية: {escalation.priority_name}
                                                    </span>
                                                )}
                                            </div>

                                            <h3
                                                className="font-semibold cursor-pointer hover:text-primary line-clamp-1"
                                                onClick={() => router.push(`/tickets/${escalation.ticket_id}`)}
                                            >
                                                {escalation.subject}
                                            </h3>

                                            {escalation.reason && (
                                                <p className="mt-1 text-sm text-muted-foreground line-clamp-1">
                                                    {escalation.reason}
                                                </p>
                                            )}

                                            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                                                {escalation.requester_name && (
                                                    <span>العميل: {escalation.requester_name}</span>
                                                )}
                                                <span>•</span>
                                                <span>{new Date(escalation.created_at).toLocaleDateString('ar-SA')}</span>
                                                {escalation.sla_hours_remaining !== undefined && (
                                                    <>
                                                        <span>•</span>
                                                        <span className={cn('font-medium', urgency.textColor)}>
                                                            {escalation.sla_hours_remaining < 0
                                                                ? `تأخر ${Math.abs(escalation.sla_hours_remaining).toFixed(1)} ساعة`
                                                                : `متبقي ${escalation.sla_hours_remaining.toFixed(1)} ساعة`
                                                            }
                                                        </span>
                                                    </>
                                                )}
                                            </div>
                                        </div>

                                        {/* Assignee */}
                                        <div className="flex items-center gap-2">
                                            {escalation.assignee_id ? (
                                                <div className="flex items-center gap-2">
                                                    <Avatar className="h-8 w-8">
                                                        <AvatarFallback className="bg-primary/10 text-primary text-sm">
                                                            {escalation.assignee_name?.charAt(0) || '?'}
                                                        </AvatarFallback>
                                                    </Avatar>
                                                    <span className="hidden text-sm lg:block">{escalation.assignee_name}</span>
                                                </div>
                                            ) : (
                                                <Badge variant="outline" className="border-orange-300 text-orange-600">
                                                    غير مسند
                                                </Badge>
                                            )}
                                        </div>

                                        {/* Actions */}
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100">
                                                    <MoreHorizontal className="h-4 w-4" />
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>إجراءات سريعة</DropdownMenuLabel>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem onClick={() => router.push(`/tickets/${escalation.ticket_id}`)}>
                                                    <ArrowUpRight className="ml-2 h-4 w-4" />
                                                    عرض التذكرة
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => handleOverride(escalation.id)}>
                                                    <Shield className="ml-2 h-4 w-4" />
                                                    تجاوز SLA
                                                </DropdownMenuItem>
                                                <DropdownMenuItem onClick={() => handleReassign(escalation.id)}>
                                                    <UserPlus className="ml-2 h-4 w-4" />
                                                    إعادة إسناد فوري
                                                </DropdownMenuItem>
                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem>
                                                    <Phone className="ml-2 h-4 w-4" />
                                                    اتصال بالعميل
                                                </DropdownMenuItem>
                                                <DropdownMenuItem>
                                                    <Mail className="ml-2 h-4 w-4" />
                                                    إرسال بريد
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    </motion.div>
                                )
                            })}
                        </motion.div>
                    )}
                </CardContent>
            </Card>
        </motion.div>
    )
}
