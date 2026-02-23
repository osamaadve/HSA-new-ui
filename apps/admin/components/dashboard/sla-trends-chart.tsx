/**
 * SLA Trends Chart Component
 * 
 * Displays SLA compliance trends over time using get_sla_trends RPC.
 * Supports day/week/month granularity.
 */

'use client'

import { useState, useEffect } from 'react'
import { MotionDiv } from '@/components/lazy'
import { TrendingUp, Calendar } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { createSupabaseClient } from '@/lib/supabase'
import { AreaChart } from '@/components/charts/area-chart'

interface TrendData {
    period: string
    total_tickets: number
    response_met: number
    response_breached: number
    resolution_met: number
    resolution_breached: number
}

interface SLATrendsChartProps {
    className?: string
    defaultDays?: number
    defaultGranularity?: 'day' | 'week' | 'month'
}

export function SLATrendsChart({
    className,
    defaultDays = 30,
    defaultGranularity = 'day'
}: SLATrendsChartProps) {
    const [trends, setTrends] = useState<TrendData[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)
    const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>(defaultGranularity)
    const [days, setDays] = useState(defaultDays)
    
    const supabase = createSupabaseClient()

    const loadTrends = async () => {
        setLoading(true)
        setError(null)
        
        try {
            const startDate = new Date()
            startDate.setDate(startDate.getDate() - days)
            
            const { data, error: rpcError } = await supabase.rpc('get_sla_trends', {
                p_start_date: startDate.toISOString().split('T')[0],
                p_end_date: new Date().toISOString().split('T')[0],
                p_granularity: granularity
            })
            
            if (rpcError) throw rpcError
            
            if (data?.success && Array.isArray(data.trends)) {
                setTrends(data.trends)
            } else {
                setTrends([])
            }
        } catch (err) {
            console.error('Failed to load SLA trends:', err)
            setError('فشل في تحميل بيانات الاتجاهات')
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        loadTrends()
    }, [granularity, days])

    // Transform data for chart
    const chartData = trends.map(t => {
        const responseTotal = t.response_met + t.response_breached
        const resolutionTotal = t.resolution_met + t.resolution_breached
        
        return {
            name: new Date(t.period).toLocaleDateString('ar-SA', { 
                month: 'short', 
                day: 'numeric' 
            }),
            'التزام الاستجابة': responseTotal > 0 
                ? Math.round((t.response_met / responseTotal) * 100) 
                : 100,
            'التزام الحل': resolutionTotal > 0 
                ? Math.round((t.resolution_met / resolutionTotal) * 100) 
                : 100,
            'إجمالي التذاكر': t.total_tickets
        }
    })

    if (loading) {
        return (
            <Card className={className}>
                <CardHeader>
                    <div className="h-6 w-40 rounded bg-muted animate-pulse" />
                </CardHeader>
                <CardContent>
                    <div className="h-64 rounded bg-muted/50 animate-pulse" />
                </CardContent>
            </Card>
        )
    }

    return (
        <MotionDiv
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
        >
            <Card className={className}>
                <CardHeader className="flex flex-row items-center justify-between">
                    <div className="flex items-center gap-2">
                        <div className="rounded-lg bg-primary/10 p-2">
                            <TrendingUp className="h-4 w-4 text-primary" />
                        </div>
                        <CardTitle className="text-base">اتجاهات التزام SLA</CardTitle>
                    </div>
                    
                    <div className="flex items-center gap-2">
                        {/* Granularity Toggle */}
                        <div className="flex rounded-lg border p-1">
                            {(['day', 'week', 'month'] as const).map((g) => (
                                <Button
                                    key={g}
                                    variant={granularity === g ? 'default' : 'ghost'}
                                    size="sm"
                                    className="h-7 px-2 text-xs"
                                    onClick={() => setGranularity(g)}
                                >
                                    {g === 'day' ? 'يومي' : g === 'week' ? 'أسبوعي' : 'شهري'}
                                </Button>
                            ))}
                        </div>
                        
                        {/* Days Toggle */}
                        <div className="flex items-center gap-1 text-sm text-muted-foreground">
                            <Calendar className="h-4 w-4" />
                            <select
                                value={days}
                                onChange={(e) => setDays(Number(e.target.value))}
                                className="bg-transparent text-sm"
                            >
                                <option value={7}>7 أيام</option>
                                <option value={30}>30 يوم</option>
                                <option value={90}>90 يوم</option>
                            </select>
                        </div>
                    </div>
                </CardHeader>
                
                <CardContent>
                    {error ? (
                        <div className="flex h-64 items-center justify-center text-muted-foreground">
                            {error}
                        </div>
                    ) : chartData.length === 0 ? (
                        <div className="flex h-64 items-center justify-center text-muted-foreground">
                            لا توجد بيانات لعرضها
                        </div>
                    ) : (
                        <AreaChart
                            data={chartData}
                            xKey="name"
                            yKeys={[
                                { key: 'التزام الاستجابة', name: 'التزام الاستجابة', color: '#3b82f6' },
                                { key: 'التزام الحل', name: 'التزام الحل', color: '#10b981' }
                            ]}
                            height={280}
                            showCard={false}
                            showLegend={true}
                        />
                    )}
                </CardContent>
            </Card>
        </MotionDiv>
    )
}

export default SLATrendsChart
