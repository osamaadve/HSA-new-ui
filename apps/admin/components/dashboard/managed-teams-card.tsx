"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { Users, Building2 } from "lucide-react"

interface ManagedTeam {
    id: string
    name: string
    agent_count?: number
}

interface ManagedTeamsCardProps {
    teams: ManagedTeam[]
    className?: string
}

export function ManagedTeamsCard({ teams, className }: ManagedTeamsCardProps) {
    if (!teams || teams.length === 0) {
        return (
            <Card className={cn("border-amber-200/50 bg-gradient-to-br from-amber-500/5 to-transparent", className)}>
                <CardContent className="p-4">
                    <div className="flex items-center gap-3 text-amber-600 dark:text-amber-400">
                        <Building2 className="h-5 w-5" />
                        <p className="text-sm font-medium">لا توجد فرق مُدارة</p>
                    </div>
                </CardContent>
            </Card>
        )
    }

    return (
        <Card className={cn("", className)}>
            <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-primary" />
                    الفرق المُدارة
                    <Badge variant="secondary" className="mr-auto">
                        {teams.length}
                    </Badge>
                </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
                <div className="flex flex-wrap gap-2">
                    {teams.map((team) => (
                        <div
                            key={team.id}
                            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted/50 border"
                        >
                            <span className="text-sm font-medium">{team.name}</span>
                            {team.agent_count !== undefined && team.agent_count > 0 && (
                                <Badge variant="outline" className="text-[10px] h-4 px-1.5 gap-0.5">
                                    <Users className="h-2.5 w-2.5" />
                                    {team.agent_count}
                                </Badge>
                            )}
                        </div>
                    ))}
                </div>
            </CardContent>
        </Card>
    )
}
