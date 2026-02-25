/**
 * Manager Escalation Settings Page
 * 
 * Allows managers to configure escalation settings for teams they manage
 */

'use client'

import { useState, useEffect } from 'react'
import { MotionDiv } from '@/components/lazy'
import { Settings, RefreshCw, Users2, Loader2, AlertCircle } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { ManagerEscalationSettingsPanel } from '@/components/manager/manager-escalation-settings-panel'
import { PendingEscalationRequests } from '@/components/manager/pending-escalation-requests'
import { cn } from '@/lib/utils'

interface Team {
    id: string
    name: string
    description?: string
    is_active: boolean
    escalation_settings?: Record<string, unknown>
}

export default function ManagerEscalationSettingsPage() {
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

    return (
        <MotionDiv
            className="space-y-6 p-1"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
        >
            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight">إعدادات التصعيد</h1>
                    <p className="text-muted-foreground">
                        إدارة إعدادات التصعيد للفرق التي تديرها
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
                    {/* Pending Escalation Requests */}
                    <PendingEscalationRequests />
                    
                    {/* Team Settings */}
                    <ManagerEscalationSettingsPanel 
                        teamId={teams[0].id}
                        teamName={teams[0].name}
                    />
                </div>
            ) : (
                // Multiple teams - show tabs
                <div className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2">
                                <Users2 className="h-5 w-5" />
                                اختر الفريق
                            </CardTitle>
                            <CardDescription>
                                اختر الفريق لتعديل إعدادات التصعيد الخاصة به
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
                                        {Boolean(team.escalation_settings?.allow_agent_escalation) && (
                                            <Badge variant="secondary" className="text-xs">
                                                تصعيد مفعل
                                            </Badge>
                                        )}
                                    </Button>
                                ))}
                            </div>
                        </CardContent>
                    </Card>

                    {/* Pending Escalation Requests - Show for any selected team */}
                    <PendingEscalationRequests />

                    {selectedTeam && (
                        <ManagerEscalationSettingsPanel 
                            teamId={selectedTeam.id}
                            teamName={selectedTeam.name}
                        />
                    )}
                </div>
            )}
        </MotionDiv>
    )
}
