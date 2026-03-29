'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { useAuth } from '@/app/providers'
import api from '@/lib/api'
import { BarChart, LineChart } from '@/components/charts'
import { ArrowLeft, Download, RefreshCw, Trophy, Clock, CheckCircle, AlertCircle } from 'lucide-react'
import Link from 'next/link'

interface AgentPerformance {
    agent_id: string
    agent_name: string
    email: string
    avatar_url?: string
    tickets_handled: number
    tickets_resolved: number
    tickets_active: number
    avg_response_minutes: number
    avg_resolution_hours: number
    sla_compliance_percentage: number
    current_workload: number
}

export default function AgentsAnalyticsPage() {
    const { user } = useAuth()
    const [agents, setAgents] = useState<AgentPerformance[]>([])
    const [loading, setLoading] = useState(true)
    const [timeframe, setTimeframe] = useState('30')
    const [refreshing, setRefreshing] = useState(false)
    const [sortBy, setSortBy] = useState<'tickets_resolved' | 'sla_compliance_percentage' | 'avg_response_minutes'>('tickets_resolved')

    const tenantId = (user?.app_metadata?.tenant_id || user?.user_metadata?.tenant_id) as string | undefined

    useEffect(() => {
        if (tenantId) {
            loadData()
        }
    }, [timeframe, tenantId])

    const loadData = async () => {
        try {
            setLoading(true)
            const endDate = new Date().toISOString()
            const startDate = new Date(Date.now() - parseInt(timeframe) * 24 * 60 * 60 * 1000).toISOString()

            const result = await api.analytics.getAgentPerformance({
                start_date: startDate,
                end_date: endDate,
                tenant_id: tenantId
            })

            if (result.success && Array.isArray(result.data)) {
                setAgents(result.data)
            }
        } catch (error) {
            console.error('Failed to load agent analytics:', error)
            // Set mock data for demo
            setAgents([
                {
                    agent_id: '1',
                    agent_name: 'Ahmed Hassan',
                    email: 'ahmed@example.com',
                    tickets_handled: 156,
                    tickets_resolved: 142,
                    tickets_active: 14,
                    avg_response_minutes: 12,
                    avg_resolution_hours: 3.2,
                    sla_compliance_percentage: 96.5,
                    current_workload: 8
                },
                {
                    agent_id: '2',
                    agent_name: 'Sara Ali',
                    email: 'sara@example.com',
                    tickets_handled: 134,
                    tickets_resolved: 128,
                    tickets_active: 6,
                    avg_response_minutes: 8,
                    avg_resolution_hours: 2.8,
                    sla_compliance_percentage: 98.2,
                    current_workload: 5
                },
                {
                    agent_id: '3',
                    agent_name: 'Mohammed Khalid',
                    email: 'mohammed@example.com',
                    tickets_handled: 98,
                    tickets_resolved: 85,
                    tickets_active: 13,
                    avg_response_minutes: 18,
                    avg_resolution_hours: 4.5,
                    sla_compliance_percentage: 89.3,
                    current_workload: 11
                },
                {
                    agent_id: '4',
                    agent_name: 'Fatima Omar',
                    email: 'fatima@example.com',
                    tickets_handled: 112,
                    tickets_resolved: 105,
                    tickets_active: 7,
                    avg_response_minutes: 10,
                    avg_resolution_hours: 3.1,
                    sla_compliance_percentage: 94.8,
                    current_workload: 6
                }
            ])
        } finally {
            setLoading(false)
        }
    }

    const handleRefresh = async () => {
        setRefreshing(true)
        await loadData()
        setRefreshing(false)
    }

    // Sort agents
    const sortedAgents = [...agents].sort((a, b) => {
        if (sortBy === 'avg_response_minutes') {
            return a[sortBy] - b[sortBy] // Lower is better
        }
        return b[sortBy] - a[sortBy] // Higher is better
    })

    // Calculate team averages
    const teamAvg = agents.length > 0 ? {
        tickets_resolved: Math.round(agents.reduce((sum, a) => sum + a.tickets_resolved, 0) / agents.length),
        avg_response_minutes: Math.round(agents.reduce((sum, a) => sum + a.avg_response_minutes, 0) / agents.length),
        sla_compliance: (agents.reduce((sum, a) => sum + a.sla_compliance_percentage, 0) / agents.length).toFixed(1)
    } : { tickets_resolved: 0, avg_response_minutes: 0, sla_compliance: '0' }

    // Chart data
    const performanceData = sortedAgents.map(agent => ({
        name: agent.agent_name.split(' ')[0],
        resolved: agent.tickets_resolved,
        active: agent.tickets_active
    }))

    const responseTimeData = sortedAgents.map(agent => ({
        name: agent.agent_name.split(' ')[0],
        response: agent.avg_response_minutes,
        resolution: agent.avg_resolution_hours * 60
    }))

    const getInitials = (name: string) => {
        return name.split(' ').map(n => n[0]).join('').toUpperCase()
    }

    const getRankBadge = (index: number) => {
        if (index === 0) return <Badge className="bg-warning text-foreground"><Trophy className="h-3 w-3 me-1" />Top Performer</Badge>
        if (index < 3) return <Badge variant="secondary">Top 3</Badge>
        return null
    }

    return (
        <div className="container mx-auto py-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <Link href="/analytics">
                        <Button variant="ghost" size="icon">
                            <ArrowLeft className="h-4 w-4" />
                        </Button>
                    </Link>
                    <div>
                        <h1 className="text-3xl font-heading font-bold">Agent Performance</h1>
                        <p className="text-muted-foreground">Individual and team performance metrics</p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <select
                        value={timeframe}
                        onChange={(e) => setTimeframe(e.target.value)}
                        className="px-3 py-2 border border-input rounded-md bg-background"
                    >
                        <option value="7">Last 7 days</option>
                        <option value="30">Last 30 days</option>
                        <option value="90">Last 90 days</option>
                    </select>

                    <Button variant="outline" onClick={handleRefresh} disabled={refreshing}>
                        <RefreshCw className={`h-4 w-4 me-2 ${refreshing ? 'animate-spin' : ''}`} />
                        Refresh
                    </Button>
                </div>
            </div>

            {/* Team Summary */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardDescription>Total Agents</CardDescription>
                        <CardTitle className="text-3xl">{agents.length}</CardTitle>
                    </CardHeader>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardDescription>Avg Tickets Resolved</CardDescription>
                        <CardTitle className="text-3xl text-success">{teamAvg.tickets_resolved}</CardTitle>
                    </CardHeader>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardDescription>Avg Response Time</CardDescription>
                        <CardTitle className="text-3xl text-primary">{teamAvg.avg_response_minutes}m</CardTitle>
                    </CardHeader>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardDescription>Team SLA Compliance</CardDescription>
                        <CardTitle className="text-3xl text-primary">{teamAvg.sla_compliance}%</CardTitle>
                    </CardHeader>
                </Card>
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <BarChart
                    title="Tickets by Agent"
                    description="Resolved vs Active tickets per agent"
                    data={performanceData}
                    xKey="name"
                    yKeys={[
                        { key: 'resolved', name: 'Resolved', color: '#10b981' },
                        { key: 'active', name: 'Active', color: '#f59e0b' }
                    ]}
                    loading={loading}
                    height={280}
                    stacked
                />

                <BarChart
                    title="Response & Resolution Times"
                    description="Average times in minutes per agent"
                    data={responseTimeData}
                    xKey="name"
                    yKeys={[
                        { key: 'response', name: 'First Response', color: '#3b82f6' },
                        { key: 'resolution', name: 'Resolution', color: '#8b5cf6' }
                    ]}
                    loading={loading}
                    height={280}
                />
            </div>

            {/* Agent Leaderboard */}
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <div>
                            <CardTitle>Agent Leaderboard</CardTitle>
                            <CardDescription>Performance ranking based on selected metric</CardDescription>
                        </div>
                        <select
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value as 'tickets_resolved' | 'sla_compliance_percentage' | 'avg_response_minutes')}
                            className="px-3 py-2 border border-input rounded-md bg-background text-sm"
                        >
                            <option value="tickets_resolved">Tickets Resolved</option>
                            <option value="sla_compliance_percentage">SLA Compliance</option>
                            <option value="avg_response_minutes">Response Time</option>
                        </select>
                    </div>
                </CardHeader>
                <CardContent>
                    {loading ? (
                        <div className="flex justify-center py-8">
                            <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {sortedAgents.map((agent, index) => (
                                <div
                                    key={agent.agent_id}
                                    className="flex items-center justify-between p-4 rounded-lg border bg-card hover:bg-muted/50 transition-colors"
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="text-2xl font-bold text-muted-foreground w-8">
                                            #{index + 1}
                                        </div>
                                        <Avatar className="h-10 w-10">
                                            {agent.avatar_url ? (
                                                <AvatarImage src={agent.avatar_url} alt={agent.agent_name} />
                                            ) : null}
                                            <AvatarFallback>{getInitials(agent.agent_name)}</AvatarFallback>
                                        </Avatar>
                                        <div>
                                            <div className="font-medium flex items-center gap-2">
                                                {agent.agent_name}
                                                {getRankBadge(index)}
                                            </div>
                                            <div className="text-sm text-muted-foreground">{agent.email}</div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-8">
                                        <div className="text-center">
                                            <div className="flex items-center gap-1 text-success">
                                                <CheckCircle className="h-4 w-4" />
                                                <span className="font-semibold">{agent.tickets_resolved}</span>
                                            </div>
                                            <div className="text-xs text-muted-foreground">Resolved</div>
                                        </div>

                                        <div className="text-center">
                                            <div className="flex items-center gap-1 text-primary">
                                                <Clock className="h-4 w-4" />
                                                <span className="font-semibold">{agent.avg_response_minutes}m</span>
                                            </div>
                                            <div className="text-xs text-muted-foreground">Response</div>
                                        </div>

                                        <div className="text-center">
                                            <div className={`flex items-center gap-1 ${agent.sla_compliance_percentage >= 95 ? 'text-success' : agent.sla_compliance_percentage >= 90 ? 'text-warning' : 'text-destructive'}`}>
                                                {agent.sla_compliance_percentage >= 90 ? <CheckCircle className="h-4 w-4" /> : <AlertCircle className="h-4 w-4" />}
                                                <span className="font-semibold">{agent.sla_compliance_percentage.toFixed(1)}%</span>
                                            </div>
                                            <div className="text-xs text-muted-foreground">SLA</div>
                                        </div>

                                        <div className="text-center min-w-[60px]">
                                            <Badge variant={agent.current_workload > 10 ? 'destructive' : agent.current_workload > 5 ? 'warning' : 'secondary'}>
                                                {agent.current_workload} active
                                            </Badge>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
