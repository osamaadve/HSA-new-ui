/**
 * Enhanced Manager Team Page
 * 
 * Team management with workload visualization:
 * - Team member cards with performance stats
 * - Workload progress bars
 * - Agent details modal
 * - Status and workload filtering
 * - Group by team functionality
 * - Real-time updates
 */

'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { MotionDiv, AnimatePresence, staggerContainerVariants, slideUpVariants } from '@/components/lazy'
import {
    Users2, Search, RefreshCw, Monitor, Coffee, Clock,
    Filter, ChevronDown, Star, MessageSquare, CheckCircle2,
    XCircle, TrendingUp, Award, MoreHorizontal, Phone, Mail,
    Loader2, AlertTriangle
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Progress } from '@/components/ui/progress'
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog'
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { useTicketListRealtime } from '@/lib/hooks/use-ticket-realtime'

interface TeamMember {
    id: string
    name: string
    email: string
    avatar_url?: string
    role: string
    status: 'online' | 'offline' | 'busy' | 'break'
    team_id?: string
    team_name?: string
    stats: {
        assigned: number
        resolved_today: number
        resolved_week: number
        avg_response_time: string
        avg_resolution_time: string
        csat_score: number
        rating: number
        current_load: number
        max_load: number
    }
    achievements?: string[]
    recent_activity?: Array<{
        type: string
        description: string
        time: string
    }>
}

// Status configuration
const statusConfig = {
    online: { label: 'متصل', color: 'bg-success', icon: Monitor, textColor: 'text-success' },
    busy: { label: 'مشغول', color: 'bg-warning', icon: AlertTriangle, textColor: 'text-warning dark:text-warning' },
    break: { label: 'استراحة', color: 'bg-secondary', icon: Coffee, textColor: 'text-secondary-foreground' },
    offline: { label: 'غير متصل', color: 'bg-muted-foreground', icon: XCircle, textColor: 'text-muted-foreground' }
}

// Workload levels
const workloadLevels = {
    low: { label: 'منخفض', color: 'bg-success', range: [0, 40] },
    medium: { label: 'متوسط', color: 'bg-warning', range: [41, 70] },
    high: { label: 'مرتفع', color: 'bg-warning', range: [71, 90] },
    overloaded: { label: 'مُحمّل', color: 'bg-destructive', range: [91, 100] }
}

function getWorkloadLevel(percentage: number) {
    if (percentage <= 40) return workloadLevels.low
    if (percentage <= 70) return workloadLevels.medium
    if (percentage <= 90) return workloadLevels.high
    return workloadLevels.overloaded
}

// Animation variants
const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.05 } }
}

const cardVariants = {
    hidden: { opacity: 0, y: 20, scale: 0.95 },
    visible: { opacity: 1, y: 0, scale: 1 }
}

export default function ManagerTeamPage() {
    const [members, setMembers] = useState<TeamMember[]>([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [searchQuery, setSearchQuery] = useState('')
    const [selectedStatus, setSelectedStatus] = useState<string>('')
    const [selectedWorkload, setSelectedWorkload] = useState<string>('')
    const [selectedTeam, setSelectedTeam] = useState<string>('')
    const [groupByTeam, setGroupByTeam] = useState(false)
    const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null)

    const loadMembers = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true)
            else setLoading(true)

            const response = await fetch('/api/manager/team')
            if (!response.ok) throw new Error('Failed to load team')

            const result = await response.json()
            setMembers(result.data || [])
        } catch (error) {
            console.error('Error loading team:', error)
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }, [])

    // Real-time updates
    useTicketListRealtime(() => loadMembers())

    useEffect(() => {
        loadMembers()
    }, [loadMembers])

    // Filter members
    const filteredMembers = useMemo(() => {
        return members.filter(member => {
            // Search filter
            const matchesSearch = !searchQuery ||
                member.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                member.email.toLowerCase().includes(searchQuery.toLowerCase())

            // Status filter
            const matchesStatus = !selectedStatus || member.status === selectedStatus

            // Team filter
            const matchesTeam = !selectedTeam || member.team_id === selectedTeam

            // Workload filter
            let matchesWorkload = true
            if (selectedWorkload && member.stats) {
                const workloadPercent = ((member.stats.current_load || 0) / (member.stats.max_load || 1)) * 100
                const level = getWorkloadLevel(workloadPercent)
                matchesWorkload = Object.entries(workloadLevels).find(([key]) =>
                    level === workloadLevels[key as keyof typeof workloadLevels]
                )?.[0] === selectedWorkload
            }

            return matchesSearch && matchesStatus && matchesTeam && matchesWorkload
        })
    }, [members, searchQuery, selectedStatus, selectedTeam, selectedWorkload])

    // Group members by team
    const groupedMembers = useMemo(() => {
        if (!groupByTeam) return { 'الكل': filteredMembers }

        return filteredMembers.reduce((acc, member) => {
            const team = member.team_name || 'بدون فريق'
            if (!acc[team]) acc[team] = []
            acc[team].push(member)
            return acc
        }, {} as Record<string, TeamMember[]>)
    }, [filteredMembers, groupByTeam])

    // Stats summary
    const stats = useMemo(() => {
        const online = members.filter(m => m.status === 'online').length
        const busy = members.filter(m => m.status === 'busy').length
        const avgCsat = members.length > 0
            ? members.reduce((sum, m) => sum + (m.stats?.csat_score || 0), 0) / members.length
            : 0
        const totalResolved = members.reduce((sum, m) => sum + (m.stats?.resolved_today || 0), 0)
        return { online, busy, avgCsat: avgCsat.toFixed(1), totalResolved }
    }, [members])

    // Unique teams
    const teams = useMemo(() => {
        const teamSet = new Set<string>()
        members.forEach(m => {
            if (m.team_id && m.team_name) {
                teamSet.add(JSON.stringify({ id: m.team_id, name: m.team_name }))
            }
        })
        return Array.from(teamSet).map(t => JSON.parse(t))
    }, [members])

    const clearFilters = () => {
        setSearchQuery('')
        setSelectedStatus('')
        setSelectedWorkload('')
        setSelectedTeam('')
    }

    const hasActiveFilters = searchQuery || selectedStatus || selectedWorkload || selectedTeam

    return (
        <MotionDiv
            className="space-y-6 p-1"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
        >
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">إدارة الفريق</h1>
                    <p className="text-muted-foreground">
                        {members.length} عضو • {stats.online} متصل • {stats.totalResolved} تذكرة محلولة اليوم
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        variant={groupByTeam ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setGroupByTeam(!groupByTeam)}
                        className="gap-2"
                    >
                        <Users2 className="h-4 w-4" />
                        تجميع حسب الفريق
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => loadMembers(true)}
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
                <Card className="bg-gradient-to-br from-success/10 to-transparent border-success/20">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-muted-foreground">متصلين</p>
                                <p className="text-2xl font-bold text-success">{stats.online}</p>
                            </div>
                            <Monitor className="h-8 w-8 text-success/50" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-warning/10 to-transparent border-warning/20">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-muted-foreground">مشغولين</p>
                                <p className="text-2xl font-bold text-warning dark:text-warning">{stats.busy}</p>
                            </div>
                            <AlertTriangle className="h-8 w-8 text-warning/50" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-primary/10 to-transparent border-primary/20">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-muted-foreground">رضا العملاء</p>
                                <p className="text-2xl font-bold text-primary">{stats.avgCsat}</p>
                            </div>
                            <Star className="h-8 w-8 text-primary/50" />
                        </div>
                    </CardContent>
                </Card>
                <Card className="bg-gradient-to-br from-secondary/10 to-transparent border-secondary/20">
                    <CardContent className="p-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="text-xs text-muted-foreground">محلولة اليوم</p>
                                <p className="text-2xl font-bold text-secondary-foreground">{stats.totalResolved}</p>
                            </div>
                            <CheckCircle2 className="h-8 w-8 text-secondary/50" />
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Filters */}
            <Card>
                <CardContent className="p-4">
                    <div className="flex flex-wrap items-center gap-4">
                        <div className="relative flex-1 min-w-[200px]">
                            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="بحث عن عضو..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pr-10"
                            />
                        </div>

                        {/* Team filter */}
                        {teams.length > 0 && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="outline" className="gap-2">
                                        <Users2 className="h-4 w-4" />
                                        {selectedTeam ? teams.find(t => t.id === selectedTeam)?.name : 'الفريق'}
                                        <ChevronDown className="h-4 w-4" />
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem onClick={() => setSelectedTeam('')}>
                                        كل الفرق
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    {teams.map((team) => (
                                        <DropdownMenuItem
                                            key={team.id}
                                            onClick={() => setSelectedTeam(team.id)}
                                        >
                                            {team.name}
                                        </DropdownMenuItem>
                                    ))}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        )}

                        {/* Status filter */}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" className="gap-2">
                                    <Monitor className="h-4 w-4" />
                                    {selectedStatus ? statusConfig[selectedStatus as keyof typeof statusConfig]?.label : 'الحالة'}
                                    <ChevronDown className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => setSelectedStatus('')}>
                                    كل الحالات
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                {Object.entries(statusConfig).map(([key, config]) => (
                                    <DropdownMenuItem
                                        key={key}
                                        onClick={() => setSelectedStatus(key)}
                                    >
                                        <span className={cn('mr-2 h-2 w-2 rounded-full', config.color)} />
                                        {config.label}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>

                        {/* Workload filter */}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button variant="outline" className="gap-2">
                                    <TrendingUp className="h-4 w-4" />
                                    {selectedWorkload ? workloadLevels[selectedWorkload as keyof typeof workloadLevels]?.label : 'عبء العمل'}
                                    <ChevronDown className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => setSelectedWorkload('')}>
                                    كل المستويات
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                {Object.entries(workloadLevels).map(([key, level]) => (
                                    <DropdownMenuItem
                                        key={key}
                                        onClick={() => setSelectedWorkload(key)}
                                    >
                                        <span className={cn('mr-2 h-2 w-2 rounded-full', level.color)} />
                                        {level.label}
                                    </DropdownMenuItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>

                        {hasActiveFilters && (
                            <Button
                                variant="ghost"
                                size="sm"
                                onClick={clearFilters}
                                className="text-muted-foreground"
                            >
                                مسح الفلاتر
                            </Button>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Members Grid */}
            {loading ? (
                <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
            ) : filteredMembers.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                    <Users2 className="mb-4 h-12 w-12 text-muted-foreground/50" />
                    <p className="font-medium">لا يوجد أعضاء</p>
                    <p className="text-sm text-muted-foreground">
                        {hasActiveFilters ? 'جرب تغيير الفلاتر' : 'ستظهر بيانات الفريق هنا'}
                    </p>
                </div>
            ) : (
                Object.entries(groupedMembers).map(([teamName, teamMembers]) => (
                    <div key={teamName} className="space-y-4">
                        {groupByTeam && (
                            <h2 className="flex items-center gap-2 text-lg font-semibold">
                                <Users2 className="h-5 w-5 text-primary" />
                                {teamName} ({teamMembers.length})
                            </h2>
                        )}

                        <MotionDiv
                            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                            variants={containerVariants}
                            initial="hidden"
                            animate="visible"
                        >
                            {teamMembers.map((member) => {
                                const workloadPercent = (member.stats?.max_load || 0) > 0
                                    ? ((member.stats?.current_load || 0) / (member.stats?.max_load || 1)) * 100
                                    : 0
                                const workloadLevel = getWorkloadLevel(workloadPercent)
                                const statusCfg = statusConfig[member.status]
                                const StatusIcon = statusCfg.icon

                                return (
                                    <MotionDiv
                                        key={member.id}
                                        variants={cardVariants}
                                        layout
                                    >
                                        <Card className="group relative overflow-hidden transition-all hover:shadow-card-soft">
                                            <CardContent className="p-5">
                                                {/* Status indicator */}
                                                <div className={cn(
                                                    'absolute left-0 top-0 h-full w-1',
                                                    statusCfg.color
                                                )} />

                                                {/* Header */}
                                                <div className="flex items-start justify-between">
                                                    <div className="flex items-center gap-3">
                                                        <div className="relative">
                                                            <Avatar className="h-12 w-12">
                                                                <AvatarImage src={member.avatar_url} />
                                                                <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                                                                    {member.name.charAt(0)}
                                                                </AvatarFallback>
                                                            </Avatar>
                                                            <span className={cn(
                                                                'absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full border-2 border-background flex items-center justify-center',
                                                                statusCfg.color
                                                            )}>
                                                                <StatusIcon className="h-2.5 w-2.5 text-primary-foreground" />
                                                            </span>
                                                        </div>
                                                        <div>
                                                            <p className="font-semibold">{member.name}</p>
                                                            <p className="text-xs text-muted-foreground">
                                                                {member.team_name || 'بدون فريق'}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" size="icon" className="h-8 w-8 opacity-0 group-hover:opacity-100">
                                                                <MoreHorizontal className="h-4 w-4" />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end">
                                                            <DropdownMenuLabel>إجراءات</DropdownMenuLabel>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem onClick={() => setSelectedMember(member)}>
                                                                <Users2 className="ml-2 h-4 w-4" />
                                                                عرض التفاصيل
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem>
                                                                <Mail className="ml-2 h-4 w-4" />
                                                                إرسال رسالة
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem>
                                                                <Phone className="ml-2 h-4 w-4" />
                                                                اتصال
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                </div>

                                                {/* Workload */}
                                                <div className="mt-4">
                                                    <div className="flex items-center justify-between text-xs mb-1.5">
                                                        <span className="text-muted-foreground">عبء العمل</span>
                                                        <span className={cn('font-medium', workloadLevel.color.replace('bg-', 'text-'))}>
                                                            {workloadLevel.label} ({member.stats?.current_load ?? 0}/{member.stats?.max_load ?? 0})
                                                        </span>
                                                    </div>
                                                    <Progress
                                                        value={workloadPercent}
                                                        className="h-2"
                                                    />
                                                </div>

                                                {/* Stats */}
                                                <div className="mt-4 grid grid-cols-3 gap-2">
                                                    <div className="rounded-lg bg-muted/50 p-2 text-center">
                                                        <p className="text-lg font-bold text-primary">{member.stats?.assigned ?? 0}</p>
                                                        <p className="text-[10px] text-muted-foreground">معينة</p>
                                                    </div>
                                                    <div className="rounded-lg bg-muted/50 p-2 text-center">
                                                        <p className="text-lg font-bold text-success">{member.stats?.resolved_today ?? 0}</p>
                                                        <p className="text-[10px] text-muted-foreground">محلولة اليوم</p>
                                                    </div>
                                                    <div className="rounded-lg bg-muted/50 p-2 text-center">
                                                        <p className="flex items-center justify-center gap-0.5 text-lg font-bold text-warning dark:text-warning">
                                                            <Star className="h-3 w-3 fill-current" />
                                                            {(member.stats?.csat_score ?? 0).toFixed(1)}
                                                        </p>
                                                        <p className="text-[10px] text-muted-foreground">رضا</p>
                                                    </div>
                                                </div>

                                                {/* Response time */}
                                                <div className="mt-3 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                                                    <Clock className="h-3 w-3" />
                                                    <span>متوسط الاستجابة: {member.stats?.avg_response_time ?? '-'}</span>
                                                </div>
                                            </CardContent>
                                        </Card>
                                    </MotionDiv>
                                )
                            })}
                        </MotionDiv>
                    </div>
                ))
            )}

            {/* Agent Details Modal */}
            <Dialog open={!!selectedMember} onOpenChange={() => setSelectedMember(null)}>
                <DialogContent className="sm:max-w-[500px]">
                    {selectedMember && (
                        <>
                            <DialogHeader>
                                <div className="flex items-center gap-3">
                                    <Avatar className="h-14 w-14">
                                        <AvatarImage src={selectedMember.avatar_url} />
                                        <AvatarFallback className="bg-primary/10 text-primary text-lg font-semibold">
                                            {selectedMember.name.charAt(0)}
                                        </AvatarFallback>
                                    </Avatar>
                                    <div>
                                        <DialogTitle>{selectedMember.name}</DialogTitle>
                                        <p className="text-sm text-muted-foreground mt-1">
                                            {selectedMember.email}
                                        </p>
                                    </div>
                                </div>
                            </DialogHeader>

                            <Tabs defaultValue="overview" className="mt-4">
                                <TabsList className="grid w-full grid-cols-2">
                                    <TabsTrigger value="overview">نظرة عامة</TabsTrigger>
                                    <TabsTrigger value="stats">الإحصائيات</TabsTrigger>
                                </TabsList>

                                <TabsContent value="overview" className="mt-4 space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="rounded-lg border p-3">
                                            <p className="text-xs text-muted-foreground">الفريق</p>
                                            <p className="font-medium">{selectedMember.team_name || 'بدون فريق'}</p>
                                        </div>
                                        <div className="rounded-lg border p-3">
                                            <p className="text-xs text-muted-foreground">الحالة</p>
                                            <Badge className={statusConfig[selectedMember.status].color}>
                                                {statusConfig[selectedMember.status].label}
                                            </Badge>
                                        </div>
                                    </div>

                                    {selectedMember.achievements && selectedMember.achievements.length > 0 && (
                                        <div>
                                            <h4 className="flex items-center gap-2 text-sm font-medium mb-2">
                                                <Award className="h-4 w-4 text-warning" />
                                                الإنجازات
                                            </h4>
                                            <div className="flex flex-wrap gap-2">
                                                {selectedMember.achievements.map((achievement, i) => (
                                                    <Badge key={i} variant="outline">{achievement}</Badge>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </TabsContent>

                                <TabsContent value="stats" className="mt-4">
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between rounded-lg border p-3">
                                            <span className="text-muted-foreground">تذاكر معينة</span>
                                            <span className="font-bold">{selectedMember.stats?.assigned ?? 0}</span>
                                        </div>
                                        <div className="flex items-center justify-between rounded-lg border p-3">
                                            <span className="text-muted-foreground">محلولة اليوم</span>
                                            <span className="font-bold text-success">{selectedMember.stats?.resolved_today ?? 0}</span>
                                        </div>
                                        <div className="flex items-center justify-between rounded-lg border p-3">
                                            <span className="text-muted-foreground">محلولة هذا الأسبوع</span>
                                            <span className="font-bold">{selectedMember.stats?.resolved_week ?? 0}</span>
                                        </div>
                                        <div className="flex items-center justify-between rounded-lg border p-3">
                                            <span className="text-muted-foreground">متوسط وقت الاستجابة</span>
                                            <span className="font-bold">{selectedMember.stats?.avg_response_time ?? '-'}</span>
                                        </div>
                                        <div className="flex items-center justify-between rounded-lg border p-3">
                                            <span className="text-muted-foreground">رضا العملاء</span>
                                            <span className="flex items-center gap-1 font-bold text-warning dark:text-warning">
                                                <Star className="h-4 w-4 fill-current" />
                                                {(selectedMember.stats?.csat_score ?? 0).toFixed(1)}
                                            </span>
                                        </div>
                                    </div>
                                </TabsContent>
                            </Tabs>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </MotionDiv>
    )
}
