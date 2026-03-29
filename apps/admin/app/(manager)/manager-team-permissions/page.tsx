/**
 * Manager Team Status Permissions Settings Page
 * 
 * Allows managers to configure status change permissions for agents in their teams:
 * - Allow/disallow agents to set tickets to "pending"
 * - Allow/disallow agents to close tickets directly
 */

'use client'

import { useState, useEffect } from 'react'
import { MotionDiv } from '@/components/lazy'
import { Settings, RefreshCw, Users2, Loader2, AlertCircle, ShieldCheck } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { TeamStatusPermissionsPanel } from '@/components/manager/team-status-permissions-panel'
import { cn } from '@/lib/utils'

interface Team {
    id: string
    name: string
    description?: string
    is_active: boolean
    status_permissions?: {
        allow_agent_pending: boolean
        allow_agent_close: boolean
    }
}

export default function ManagerTeamPermissionsPage() {
    const [teams, setTeams] = useState<Team[]>([])
    const [loading, setLoading] = useState(true)
    const [refreshing, setRefreshing] = useState(false)
    const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null)

    const loadTeams = async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true)
            else setLoading(true)

            const response = await fetch('/api/manager/my-teams')
            if (!response.ok) throw new Error('Failed to load teams')

            const result = await response.json()
            const loadedTeams = result.teams || []
            setTeams(loadedTeams)

            // Select first team by default
            if (loadedTeams.length > 0 && !selectedTeamId) {
                setSelectedTeamId(loadedTeams[0].id)
            }
        } catch (error) {
            console.error('Error loading teams:', error)
        } finally {
            setLoading(false)
            setRefreshing(false)
        }
    }

    useEffect(() => {
        loadTeams()
    }, [])

    const selectedTeam = teams.find(t => t.id === selectedTeamId)

    const getPermissionsBadge = (team: Team) => {
        const perms = team.status_permissions || { allow_agent_pending: true, allow_agent_close: false }
        if (perms.allow_agent_close) {
            return <Badge variant="destructive" className="text-xs">إغلاق مفعل</Badge>
        }
        if (!perms.allow_agent_pending) {
            return <Badge variant="outline" className="text-xs">تعليق معطل</Badge>
        }
        return null
    }

    return (
        <MotionDiv
            className="space-y-6 p-1"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
        >
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-heading font-bold tracking-tight flex items-center gap-3">
                        <ShieldCheck className="h-8 w-8 text-primary" />
                        إعدادات صلاحيات الفريق
                    </h1>
                    <p className="text-muted-foreground mt-1">
                        التحكم في صلاحيات الوكلاء لتغيير حالات التذاكر
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => loadTeams(true)}
                        disabled={refreshing}
                        className="gap-2"
                    >
                        <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
                        تحديث
                    </Button>
                </div>
            </div>

            {loading ? (
                <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
            ) : teams.length === 0 ? (
                <Card>
                    <CardContent className="flex flex-col items-center justify-center py-12">
                        <AlertCircle className="mb-4 h-12 w-12 text-muted-foreground/50" />
                        <p className="font-medium text-lg">لا توجد فرق</p>
                        <p className="text-sm text-muted-foreground">
                            لم يتم تعيينك كمدير لأي فريق بعد
                        </p>
                    </CardContent>
                </Card>
            ) : teams.length === 1 ? (
                // Single team - show settings directly
                <div className="space-y-6">
                    <TeamStatusPermissionsPanel
                        teamId={teams[0].id}
                        teamName={teams[0].name}
                        onSaved={() => loadTeams(true)}
                    />
                </div>
            ) : (
                // Multiple teams - show selection + settings
                <div className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Users2 className="h-5 w-5" />
                                اختر الفريق
                            </CardTitle>
                            <CardDescription>
                                اختر الفريق لتعديل صلاحيات تغيير الحالة للوكلاء
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <div className="flex flex-wrap gap-2">
                                {teams.map((team) => (
                                    <Button
                                        key={team.id}
                                        variant={selectedTeamId === team.id ? 'default' : 'outline'}
                                        onClick={() => setSelectedTeamId(team.id)}
                                        className="gap-2"
                                    >
                                        {team.name}
                                        {getPermissionsBadge(team)}
                                    </Button>
                                ))}
                            </div>
                        </CardContent>
                    </Card>

                    {selectedTeam && (
                        <TeamStatusPermissionsPanel
                            teamId={selectedTeam.id}
                            teamName={selectedTeam.name}
                            onSaved={() => loadTeams(true)}
                        />
                    )}
                </div>
            )}

            {/* Info Card */}
            <Card className="border-primary/30 dark:border-primary bg-primary/10 dark:bg-primary/30">
                <CardContent className="p-4">
                    <div className="flex items-start gap-3">
                        <Settings className="h-5 w-5 text-primary mt-0.5" />
                        <div className="text-sm space-y-2">
                            <p className="font-medium text-primary dark:text-primary">
                                كيف تعمل هذه الإعدادات؟
                            </p>
                            <ul className="text-primary dark:text-primary space-y-1 list-disc list-inside">
                                <li>
                                    <strong>السماح بالتعليق:</strong> عند التفعيل، يستطيع الوكيل تعليق التذكرة مع سبب، وستتلقى إشعاراً للمراجعة
                                </li>
                                <li>
                                    <strong>السماح بالإغلاق:</strong> عند التفعيل، يستطيع الوكيل إغلاق التذاكر مباشرة دون موافقتك (غير مُستحسن)
                                </li>
                                <li>
                                    الإعدادات تُطبّق على جميع وكلاء الفريق المحدد فوراً
                                </li>
                            </ul>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </MotionDiv>
    )
}
