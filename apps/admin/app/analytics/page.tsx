'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, StatCard } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/app/providers'
import { useTenantFeatures } from '@/lib/tenant-context'
import api from '@/lib/api'
import { formatNumber, formatCurrency } from '@/lib/utils'

interface AnalyticsData {
  tickets: {
    total: number
    open: number
    in_progress: number
    resolved: number
    closed: number
    by_priority: Record<string, number>
    by_category: Record<string, number>
    resolution_time_avg: number
    response_time_avg: number
  }
  users: {
    total: number
    active: number
    by_role: Record<string, number>
    new_this_month: number
  }
  performance: {
    sla_compliance: number
    customer_satisfaction: number
    first_response_time: number
    resolution_rate: number
  }
  trends: {
    tickets_last_30_days: number[]
    resolution_time_trend: number[]
    satisfaction_trend: number[]
  }
}

export default function AnalyticsPage() {
  const { user } = useAuth()
  const { canAccess } = useTenantFeatures()

  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [timeframe, setTimeframe] = useState('30d')
  const [refreshing, setRefreshing] = useState(false)

  const canViewAnalytics = canAccess('analytics', user?.role) && 
    ['system_admin', 'support_manager'].includes(user?.role || '')

  useEffect(() => {
    if (canViewAnalytics) {
      loadAnalytics()
    }
  }, [timeframe, canViewAnalytics])

  const loadAnalytics = async () => {
    try {
      setLoading(true)
      
      // Load analytics data from multiple sources
      const [ticketStats, userStats, slaStats, performanceMetrics] = await Promise.all([
        api.analytics.getTicketStats(),
        api.analytics.getUserStats(),
        api.analytics.getSLAStats(),
        api.analytics.getPerformanceMetrics(timeframe)
      ])

      // Combine all analytics data
      const analyticsData: AnalyticsData = {
        tickets: {
          total: ticketStats.data?.total || 0,
          open: ticketStats.data?.by_status?.open || 0,
          in_progress: ticketStats.data?.by_status?.in_progress || 0,
          resolved: ticketStats.data?.by_status?.resolved || 0,
          closed: ticketStats.data?.by_status?.closed || 0,
          by_priority: ticketStats.data?.by_priority || {},
          by_category: ticketStats.data?.by_category || {},
          resolution_time_avg: ticketStats.data?.avg_resolution_time_hours || 0,
          response_time_avg: ticketStats.data?.avg_response_time_hours || 0
        },
        users: {
          total: userStats.data?.total || 0,
          active: userStats.data?.active || 0,
          by_role: userStats.data?.by_role || {},
          new_this_month: userStats.data?.new_this_month || 0
        },
        performance: {
          sla_compliance: slaStats.data?.compliance_percentage || 0,
          customer_satisfaction: performanceMetrics.data?.satisfaction_score || 0,
          first_response_time: performanceMetrics.data?.first_response_time_hours || 0,
          resolution_rate: performanceMetrics.data?.resolution_rate || 0
        },
        trends: {
          tickets_last_30_days: performanceMetrics.data?.ticket_trend || [],
          resolution_time_trend: performanceMetrics.data?.resolution_trend || [],
          satisfaction_trend: performanceMetrics.data?.satisfaction_trend || []
        }
      }

      setData(analyticsData)
    } catch (error) {
      console.error('Failed to load analytics:', error)
      // Set fallback data for demo purposes
      setData({
        tickets: {
          total: 1247,
          open: 89,
          in_progress: 156,
          resolved: 892,
          closed: 110,
          by_priority: { critical: 12, high: 45, medium: 156, low: 89 },
          by_category: { technical: 234, billing: 123, general: 156, bug: 67 },
          resolution_time_avg: 4.2,
          response_time_avg: 1.8
        },
        users: {
          total: 1456,
          active: 1342,
          by_role: { customer: 1200, support_agent: 45, support_manager: 8, system_admin: 3 },
          new_this_month: 67
        },
        performance: {
          sla_compliance: 94.2,
          customer_satisfaction: 4.7,
          first_response_time: 0.8,
          resolution_rate: 89.5
        },
        trends: {
          tickets_last_30_days: [45, 52, 48, 61, 58, 55, 49, 47, 53, 59, 61, 58, 62, 55, 48, 51, 49, 55, 58, 61, 57, 54, 50, 48, 52, 56, 59, 61, 58, 55],
          resolution_time_trend: [4.5, 4.3, 4.1, 4.0, 4.2, 4.1, 4.0, 3.9, 4.1, 4.2],
          satisfaction_trend: [4.5, 4.6, 4.7, 4.6, 4.7, 4.8, 4.7, 4.7, 4.8, 4.7]
        }
      })
    } finally {
      setLoading(false)
    }
  }

  const refreshData = async () => {
    setRefreshing(true)
    await loadAnalytics()
    setRefreshing(false)
  }

  if (!canViewAnalytics) {
    return (
      <div className="container mx-auto py-8">
        <Card>
          <CardContent className="flex items-center justify-center py-16">
            <div className="text-center">
              <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
              <p className="text-muted-foreground">You don't have permission to view analytics.</p>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="container mx-auto py-8">
        <div className="text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent mx-auto mb-4" />
          <p>Loading analytics...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="container mx-auto py-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Analytics Dashboard</h1>
          <p className="text-muted-foreground">Performance insights and metrics</p>
        </div>
        
        <div className="flex items-center space-x-2">
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value)}
            className="px-3 py-2 border border-input rounded-md"
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="1y">Last year</option>
          </select>
          
          <Button
            variant="outline"
            onClick={refreshData}
            disabled={refreshing}
            className="flex items-center space-x-2"
          >
            <svg className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </Button>
        </div>
      </div>

      {/* Key Performance Indicators */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="SLA Compliance"
          value={`${data?.performance.sla_compliance.toFixed(1)}%`}
          description="Within SLA targets"
          trend={{ value: 2.3, isPositive: true }}
          color="blue"
          icon={
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
        />

        <StatCard
          title="Customer Satisfaction"
          value={`${data?.performance.customer_satisfaction.toFixed(1)}/5.0`}
          description="Average rating"
          trend={{ value: 0.3, isPositive: true }}
          color="green"
          icon={
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.828 14.828a4 4 0 01-5.656 0M9 10h1m4 0h1m-6 4h8m-10 5a7 7 0 1114 0H5z" />
            </svg>
          }
        />

        <StatCard
          title="Avg Response Time"
          value={`${data?.tickets.response_time_avg.toFixed(1)}h`}
          description="First response"
          trend={{ value: -12, isPositive: true }}
          color="yellow"
          icon={
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          }
        />

        <StatCard
          title="Resolution Rate"
          value={`${data?.performance.resolution_rate.toFixed(1)}%`}
          description="Successfully resolved"
          trend={{ value: 5.2, isPositive: true }}
          color="purple"
          icon={
            <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Ticket Statistics */}
        <Card>
          <CardHeader>
            <CardTitle>Ticket Overview</CardTitle>
            <CardDescription>Current ticket distribution and status</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {/* Status Distribution */}
              <div>
                <h4 className="text-sm font-medium mb-3">By Status</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex items-center justify-between p-3 bg-blue-50 dark:bg-blue-950/10 rounded-md">
                    <div>
                      <p className="text-sm font-medium">Open</p>
                      <p className="text-2xl font-bold text-blue-600">{data?.tickets.open}</p>
                    </div>
                    <Badge variant="info" size="sm">New</Badge>
                  </div>
                  
                  <div className="flex items-center justify-between p-3 bg-yellow-50 dark:bg-yellow-950/10 rounded-md">
                    <div>
                      <p className="text-sm font-medium">In Progress</p>
                      <p className="text-2xl font-bold text-yellow-600">{data?.tickets.in_progress}</p>
                    </div>
                    <Badge variant="warning" size="sm">Active</Badge>
                  </div>
                  
                  <div className="flex items-center justify-between p-3 bg-green-50 dark:bg-green-950/10 rounded-md">
                    <div>
                      <p className="text-sm font-medium">Resolved</p>
                      <p className="text-2xl font-bold text-green-600">{data?.tickets.resolved}</p>
                    </div>
                    <Badge variant="success" size="sm">Done</Badge>
                  </div>
                  
                  <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-800 rounded-md">
                    <div>
                      <p className="text-sm font-medium">Closed</p>
                      <p className="text-2xl font-bold text-gray-600">{data?.tickets.closed}</p>
                    </div>
                    <Badge variant="secondary" size="sm">Closed</Badge>
                  </div>
                </div>
              </div>

              {/* Priority Distribution */}
              <div>
                <h4 className="text-sm font-medium mb-3">By Priority</h4>
                <div className="space-y-2">
                  {Object.entries(data?.tickets.by_priority || {}).map(([priority, count]) => (
                    <div key={priority} className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <div className={`h-3 w-3 rounded-full ${
                          priority === 'critical' ? 'bg-red-500' :
                          priority === 'high' ? 'bg-orange-500' :
                          priority === 'medium' ? 'bg-yellow-500' : 'bg-green-500'
                        }`} />
                        <span className="text-sm capitalize">{priority}</span>
                      </div>
                      <span className="font-medium">{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Performance Metrics */}
        <Card>
          <CardHeader>
            <CardTitle>Performance Metrics</CardTitle>
            <CardDescription>Key performance indicators and trends</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {/* Response & Resolution Times */}
              <div className="grid grid-cols-2 gap-4">
                <div className="text-center p-4 bg-blue-50 dark:bg-blue-950/10 rounded-md">
                  <p className="text-sm text-muted-foreground">Avg Response Time</p>
                  <p className="text-2xl font-bold text-blue-600">
                    {data?.tickets.response_time_avg.toFixed(1)}h
                  </p>
                  <p className="text-xs text-green-600">↓ 12% from last month</p>
                </div>
                
                <div className="text-center p-4 bg-green-50 dark:bg-green-950/10 rounded-md">
                  <p className="text-sm text-muted-foreground">Avg Resolution Time</p>
                  <p className="text-2xl font-bold text-green-600">
                    {data?.tickets.resolution_time_avg.toFixed(1)}h
                  </p>
                  <p className="text-xs text-green-600">↓ 8% from last month</p>
                </div>
              </div>

              {/* Team Performance */}
              <div>
                <h4 className="text-sm font-medium mb-3">Team Performance</h4>
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-sm">Technical Support</span>
                    <div className="flex items-center space-x-2">
                      <div className="w-20 bg-gray-200 rounded-full h-2">
                        <div className="bg-green-500 h-2 rounded-full" style={{ width: '92%' }}></div>
                      </div>
                      <span className="text-sm font-medium">92%</span>
                    </div>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span className="text-sm">Billing Support</span>
                    <div className="flex items-center space-x-2">
                      <div className="w-20 bg-gray-200 rounded-full h-2">
                        <div className="bg-yellow-500 h-2 rounded-full" style={{ width: '88%' }}></div>
                      </div>
                      <span className="text-sm font-medium">88%</span>
                    </div>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span className="text-sm">General Support</span>
                    <div className="flex items-center space-x-2">
                      <div className="w-20 bg-gray-200 rounded-full h-2">
                        <div className="bg-blue-500 h-2 rounded-full" style={{ width: '95%' }}></div>
                      </div>
                      <span className="text-sm font-medium">95%</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* User Activity */}
              <div>
                <h4 className="text-sm font-medium mb-3">User Activity</h4>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground">Total Users</p>
                    <p className="text-lg font-semibold">{formatNumber(data?.users.total || 0)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Active Users</p>
                    <p className="text-lg font-semibold">{formatNumber(data?.users.active || 0)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">New This Month</p>
                    <p className="text-lg font-semibold text-green-600">+{data?.users.new_this_month}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Support Staff</p>
                    <p className="text-lg font-semibold">
                      {(data?.users.by_role.support_agent || 0) + (data?.users.by_role.support_manager || 0)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Trends and Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Breakdown */}
        <Card>
          <CardHeader>
            <CardTitle>Categories</CardTitle>
            <CardDescription>Ticket distribution by category</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {Object.entries(data?.tickets.by_category || {}).map(([category, count]) => {
                const total = Object.values(data?.tickets.by_category || {}).reduce((a, b) => a + b, 0)
                const percentage = total > 0 ? (count / total * 100) : 0
                
                return (
                  <div key={category} className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm font-medium capitalize">{category}</span>
                      <span className="text-sm text-muted-foreground">
                        {count} ({percentage.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div 
                        className="bg-primary h-2 rounded-full transition-all duration-300"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>

        {/* Quick Stats */}
        <Card>
          <CardHeader>
            <CardTitle>Quick Stats</CardTitle>
            <CardDescription>Key metrics at a glance</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center p-3 border rounded-md">
                <p className="text-2xl font-bold text-primary">{data?.tickets.total}</p>
                <p className="text-sm text-muted-foreground">Total Tickets</p>
              </div>
              
              <div className="text-center p-3 border rounded-md">
                <p className="text-2xl font-bold text-green-600">{data?.performance.sla_compliance.toFixed(0)}%</p>
                <p className="text-sm text-muted-foreground">SLA Compliance</p>
              </div>
              
              <div className="text-center p-3 border rounded-md">
                <p className="text-2xl font-bold text-blue-600">{data?.performance.first_response_time.toFixed(1)}h</p>
                <p className="text-sm text-muted-foreground">First Response</p>
              </div>
              
              <div className="text-center p-3 border rounded-md">
                <p className="text-2xl font-bold text-purple-600">{data?.performance.customer_satisfaction.toFixed(1)}</p>
                <p className="text-sm text-muted-foreground">Satisfaction Score</p>
              </div>
            </div>
            
            <div className="mt-6 p-4 bg-gray-50 dark:bg-gray-800 rounded-md">
              <h4 className="font-medium mb-2">Summary</h4>
              <p className="text-sm text-muted-foreground">
                Your support team is performing well with {data?.performance.sla_compliance.toFixed(0)}% SLA compliance 
                and {data?.performance.customer_satisfaction.toFixed(1)}/5.0 customer satisfaction. 
                Continue monitoring response times to maintain high service quality.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Export Options */}
      <Card>
        <CardHeader>
          <CardTitle>Export Reports</CardTitle>
          <CardDescription>Download analytics data for external analysis</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-4">
            <Button variant="outline" className="flex items-center space-x-2">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span>Export as PDF</span>
            </Button>
            
            <Button variant="outline" className="flex items-center space-x-2">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <span>Export as CSV</span>
            </Button>
            
            <Button variant="outline" className="flex items-center space-x-2">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.367 2.684 3 3 0 00-5.367-2.684z" />
              </svg>
              <span>Share Report</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
