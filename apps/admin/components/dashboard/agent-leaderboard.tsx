"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Progress } from "@/components/ui/progress"
import { cn } from "@/lib/utils"
import { Trophy, Clock, Star, Briefcase, TrendingUp } from "lucide-react"

interface Agent {
    agent_id: string
    agent_name: string
    email?: string
    avatar_url?: string | null
    role: string
    team_id?: string | null
    team_name?: string | null
    current_workload: number
    tickets_handled: number
    tickets_resolved: number
    resolved_today: number
    resolved_this_week: number
    avg_response_minutes: number
    avg_resolution_hours: number
    max_capacity: number
}

interface AgentLeaderboardProps {
    agents: Agent[]
    topPerformers?: Agent[]
    className?: string
}

function getInitials(name: string): string {
    return name
        .split(' ')
        .map(n => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
}

function formatTime(minutes: number): string {
    if (minutes < 60) return `${Math.round(minutes)} د`
    const hours = Math.floor(minutes / 60)
    const mins = Math.round(minutes % 60)
    return mins > 0 ? `${hours}س ${mins}د` : `${hours} ساعة`
}

export function AgentLeaderboard({ agents, topPerformers, className }: AgentLeaderboardProps) {
    const performers = topPerformers || agents.filter(a => a.tickets_resolved > 0)
        .sort((a, b) => b.tickets_resolved - a.tickets_resolved)
        .slice(0, 5)

    const medals = ['🥇', '🥈', '🥉']

    return (
        <Card className={cn("", className)}>
            <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-amber-500" />
                    أفضل الموظفين أداءً
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
                {performers.length === 0 ? (
                    <div className="text-center py-6 text-muted-foreground">
                        <Trophy className="h-8 w-8 mx-auto mb-2 opacity-20" />
                        <p className="text-sm">لا توجد بيانات أداء بعد</p>
                    </div>
                ) : (
                    performers.map((agent, index) => {
                        const workloadPercent = (agent.current_workload / agent.max_capacity) * 100
                        const isOverloaded = workloadPercent >= 80

                        return (
                            <div
                                key={agent.agent_id}
                                className={cn(
                                    "flex items-center gap-3 p-3 rounded-lg transition-colors",
                                    index === 0 ? "bg-amber-500/10 border border-amber-200/50 dark:border-amber-800/50" :
                                        "bg-muted/30 hover:bg-muted/50"
                                )}
                            >
                                {/* Rank */}
                                <div className="w-6 text-center">
                                    {index < 3 ? (
                                        <span className="text-lg">{medals[index]}</span>
                                    ) : (
                                        <span className="text-sm text-muted-foreground font-medium">{index + 1}</span>
                                    )}
                                </div>

                                {/* Avatar */}
                                <Avatar className="h-9 w-9">
                                    <AvatarImage src={agent.avatar_url || undefined} />
                                    <AvatarFallback className={cn(
                                        "text-xs font-medium",
                                        index === 0 ? "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300" : ""
                                    )}>
                                        {getInitials(agent.agent_name)}
                                    </AvatarFallback>
                                </Avatar>

                                {/* Info */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <p className="font-medium text-sm truncate">{agent.agent_name}</p>
                                        {agent.team_name && (
                                            <Badge variant="outline" className="text-[10px] px-1.5 h-4 font-normal hidden sm:inline-flex">
                                                {agent.team_name}
                                            </Badge>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-3 text-xs text-muted-foreground mt-0.5">
                                        <span className="flex items-center gap-1">
                                            <Clock className="h-3 w-3" />
                                            {formatTime(agent.avg_response_minutes)}
                                        </span>
                                        <span className="flex items-center gap-1">
                                            <Briefcase className="h-3 w-3" />
                                            {agent.current_workload}/{agent.max_capacity}
                                        </span>
                                    </div>
                                </div>

                                {/* Stats */}
                                <div className="text-left">
                                    <div className={cn(
                                        "text-lg font-bold",
                                        index === 0 ? "text-amber-600 dark:text-amber-400" : "text-foreground"
                                    )}>
                                        {agent.tickets_resolved}
                                    </div>
                                    <div className="text-[10px] text-muted-foreground">تذكرة محلولة</div>
                                </div>
                            </div>
                        )
                    })
                )}
            </CardContent>
        </Card>
    )
}
