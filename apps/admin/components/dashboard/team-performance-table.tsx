/**
 * Team Performance Table Component
 * 
 * Displays team members with their performance stats.
 */

'use client'

import { useRouter } from 'next/navigation'
import { MotionDiv } from '@/components/lazy'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

interface TeamMember {
    agent_id?: string
    id?: string
    agent_name?: string
    name?: string
    avatar_url?: string
    assigned: number
    resolved: number
    avg_response_time: string
    status?: 'online' | 'offline' | 'busy'
    csat?: number
}

interface TeamPerformanceTableProps {
    members: TeamMember[]
    loading?: boolean
    onViewAll?: () => void
}

const statusConfig = {
    online: { label: 'متصل', color: 'bg-success' },
    busy: { label: 'مشغول', color: 'bg-warning' },
    offline: { label: 'غير متصل', color: 'bg-muted-foreground/20' }
}

export function TeamPerformanceTable({ members, loading, onViewAll }: TeamPerformanceTableProps) {
    const router = useRouter()

    if (loading) {
        return (
            <Card>
                <CardHeader>
                    <CardTitle>أداء الفريق</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="flex items-center gap-4 animate-pulse">
                                <div className="h-10 w-10 rounded-full bg-muted" />
                                <div className="flex-1 space-y-2">
                                    <div className="h-4 w-32 bg-muted rounded" />
                                    <div className="h-3 w-24 bg-muted rounded" />
                                </div>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>
        )
    }

    return (
        <MotionDiv
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.4 }}
        >
            <Card>
                <CardHeader>
                    <div className="flex items-center justify-between">
                        <CardTitle>أداء الفريق</CardTitle>
                        {onViewAll && (
                            <Button variant="outline" size="sm" onClick={onViewAll}>
                                عرض الكل
                            </Button>
                        )}
                    </div>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                        {members.map((member, index) => {
                            const name = member.agent_name || member.name || 'Unknown'
                            const id = member.agent_id || member.id
                            const status = member.status || 'offline'
                            const statusCfg = statusConfig[status]

                            return (
                                <MotionDiv
                                    key={id}
                                    className="flex items-center justify-between rounded-lg border p-3 transition-colors hover:bg-muted/30"
                                    initial={{ opacity: 0, x: -20 }}
                                    animate={{ opacity: 1, x: 0 }}
                                    transition={{ duration: 0.3, delay: index * 0.1 }}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className="relative">
                                            <Avatar className="h-10 w-10">
                                                <AvatarImage src={member.avatar_url} />
                                                <AvatarFallback className="bg-primary/10 text-primary font-semibold">
                                                    {name.charAt(0)}
                                                </AvatarFallback>
                                            </Avatar>
                                            <span className={cn(
                                                'absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-background',
                                                statusCfg.color
                                            )} />
                                        </div>
                                        <div>
                                            <p className="font-medium">{name}</p>
                                            <p className="text-sm text-muted-foreground">
                                                {member.assigned} معين • {member.resolved} محلول
                                            </p>
                                        </div>
                                    </div>
                                    <div className="text-start">
                                        <p className="text-sm text-muted-foreground">متوسط الاستجابة</p>
                                        <p className="font-medium">{member.avg_response_time}</p>
                                    </div>
                                </MotionDiv>
                            )
                        })}

                        {members.length === 0 && (
                            <div className="py-8 text-center text-muted-foreground">
                                لا يوجد أعضاء في الفريق
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>
        </MotionDiv>
    )
}

export default TeamPerformanceTable
