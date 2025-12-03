/**
 * Team Management Page
 * 
 * View and manage support team members:
 * - Active agents list with stats
 * - Workload distribution
 * - Performance metrics
 * - Assign/reassign tickets
 */

'use client'

import { useState, useEffect } from 'react'
import { User2, Mail, BarChart3 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'

interface TeamMember {
    id: string
    name: string
    email: string
    avatar_url?: string
    stats: {
        assigned: number
        in_progress: number
        resolved_today: number
        avg_response_time: string
    }
    status: 'online' | 'offline' | 'busy'
}

export default function TeamManagementPage() {
    const [team, setTeam] = useState<TeamMember[]>([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        loadTeam()
    }, [])

    const loadTeam = async () => {
        try {
            const response = await fetch('/api/manager/team')
            if (!response.ok) throw new Error('Failed to load team')

            const data = await response.json()
            setTeam(data.data || [])
        } catch (error) {
            console.error('Error loading team:', error)
        } finally {
            setLoading(false)
        }
    }

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold">إدارة الفريق</h1>
                    <p className="text-muted-foreground">عرض ومراقبة أداء فريق الدعم</p>
                </div>
                <div className="text-center">
                    <div className="text-2xl font-bold">{team.length}</div>
                    <p className="text-sm text-muted-foreground">عضو نشط</p>
                </div>
            </div>

            {/* Team Grid */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {team.map((member) => (
                    <Card key={member.id}>
                        <CardHeader>
                            <div className="flex items-center gap-3">
                                <Avatar className="h-12 w-12">
                                    <AvatarImage src={member.avatar_url} />
                                    <AvatarFallback>
                                        <User2 className="h-6 w-6" />
                                    </AvatarFallback>
                                </Avatar>
                                <div className="flex-1">
                                    <p className="font-semibold">{member.name}</p>
                                    <div className="flex items-center gap-1 text-sm text-muted-foreground">
                                        <Mail className="h-3 w-3" />
                                        <span>{member.email}</span>
                                    </div>
                                </div>
                                <div
                                    className={`h-3 w-3 rounded-full ${member.status === 'online'
                                            ? 'bg-green-500'
                                            : member.status === 'busy'
                                                ? 'bg-yellow-500'
                                                : 'bg-gray-300'
                                        }`}
                                />
                            </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {/* Stats */}
                            <div className="grid grid-cols-3 gap-2 text-center">
                                <div>
                                    <p className="text-2xl font-bold">{member.stats.assigned}</p>
                                    <p className="text-xs text-muted-foreground">معين</p>
                                </div>
                                <div>
                                    <p className="text-2xl font-bold">{member.stats.in_progress}</p>
                                    <p className="text-xs text-muted-foreground">قيد العمل</p>
                                </div>
                                <div>
                                    <p className="text-2xl font-bold text-green-600">
                                        {member.stats.resolved_today}
                                    </p>
                                    <p className="text-xs text-muted-foreground">محلول اليوم</p>
                                </div>
                            </div>

                            {/* Response Time */}
                            <div className="rounded-lg bg-muted p-3 text-center">
                                <p className="text-sm text-muted-foreground">متوسط وقت الاستجابة</p>
                                <p className="text-lg font-bold">{member.stats.avg_response_time}</p>
                            </div>

                            {/* Actions */}
                            <Button variant="outline" size="sm" className="w-full">
                                <BarChart3 className="ml-2 h-4 w-4" />
                                عرض التفاصيل
                            </Button>
                        </CardContent>
                    </Card>
                ))}
            </div>
        </div>
    )
}
