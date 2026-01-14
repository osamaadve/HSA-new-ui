'use client'

import { useState, useEffect } from 'react'
import {
  Users,
  Search,
  Filter,
  MoreHorizontal,
  Shield,
  Calendar,
  Activity,
  CheckCircle,
  XCircle,
  Download,
  Bell,
  Ticket,
  TrendingUp,
  Eye,
  Building
} from 'lucide-react'
import { UserWithDetails, UsersDetailsResponse } from '@/types/user-management'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { formatDistanceToNow } from 'date-fns'

interface UserStatistics {
  totalUsers: number
  activeUsers: number
  inactiveUsers: number
  usersByRole: Record<string, number>
}

export default function UserManagementDashboard() {
  const [users, setUsers] = useState<UserWithDetails[]>([])
  const [tenants, setTenants] = useState<{ id: string, name: string }[]>([])
  const [selectedTenant, setSelectedTenant] = useState<string>('')
  const [statistics, setStatistics] = useState<UserStatistics | null>(null)
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set())
  const [showBulkActions, setShowBulkActions] = useState(false)
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null)

  const roles = [
    { value: 'system_admin', label: 'مدير النظام', color: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' },
    { value: 'support_manager', label: 'مدير الدعم', color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' },
    { value: 'support_agent', label: 'وكيل الدعم', color: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300' },
    { value: 'customer', label: 'عميل', color: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300' }
  ]

  const statuses = [
    { value: 'active', label: 'نشط', icon: CheckCircle, color: 'text-green-500 dark:text-green-400' },
    { value: 'inactive', label: 'غير نشط', icon: XCircle, color: 'text-red-500 dark:text-red-400' }
  ]

  useEffect(() => {
    loadTenants()
    loadUsersWithDetails()
  }, [])

  useEffect(() => {
    // Reload users when tenant changes
    loadUsersWithDetails()
  }, [selectedTenant])

  const loadTenants = async () => {
    try {
      const response = await fetch('/api/admin/tenants?limit=100')
      if (response.ok) {
        const data = await response.json()
        setTenants(data.tenants || [])
      }
    } catch (error) {
      console.error('Failed to load tenants:', error)
    }
  }

  // Client-side filtering
  const filteredUsers = users.filter(user => {
    const matchesSearch = !searchTerm ||
      user.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesRole = !roleFilter || user.role === roleFilter
    const matchesStatus = !statusFilter ||
      (statusFilter === 'active' && user.is_active) ||
      (statusFilter === 'inactive' && !user.is_active)

    return matchesSearch && matchesRole && matchesStatus
  })

  const loadUsersWithDetails = async () => {
    try {
      setLoading(true)
      const url = selectedTenant
        ? `/api/admin/users/details?tenantId=${selectedTenant}`
        : '/api/admin/users/details'

      const response = await fetch(url)
      const data: UsersDetailsResponse = await response.json()

      if (response.ok) {
        setUsers(data.data)
        setStatistics({
          totalUsers: data.metadata.totalCount,
          activeUsers: data.metadata.activeCount,
          inactiveUsers: data.metadata.inactiveCount,
          usersByRole: data.metadata.roleDistribution
        })
      } else {
        console.error('Failed to load users:', data)
        setUsers([]) // Clear users on error
      }
    } catch (error) {
      console.error('Failed to load users:', error)
      setUsers([])
    } finally {
      setLoading(false)
    }
  }

  const toggleUserSelection = (userId: string) => {
    const newSelection = new Set(selectedUsers)
    if (newSelection.has(userId)) {
      newSelection.delete(userId)
    } else {
      newSelection.add(userId)
    }
    setSelectedUsers(newSelection)
    setShowBulkActions(newSelection.size > 0)
  }

  const getRoleInfo = (role: string) => {
    return roles.find(r => r.value === role) || roles[3]
  }

  const getWorkloadBadge = (activeTickets: number) => {
    if (activeTickets === 0) return { label: 'خامل', color: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300' }
    if (activeTickets <= 5) return { label: 'منخفض', color: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300' }
    if (activeTickets <= 10) return { label: 'طبيعي', color: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300' }
    if (activeTickets <= 15) return { label: 'مرتفع', color: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300' }
    return { label: 'مفرط', color: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300' }
  }

  if (loading && !users.length) {
    return <div className="flex items-center justify-center h-64 text-muted-foreground">جاري تحميل بيانات المستخدمين...</div>
  }

  return (
    <div className="space-y-6" dir="rtl">
      {/* Statistics Cards */}
      {statistics && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-card text-card-foreground rounded-lg shadow-sm border border-border p-6">
            <div className="flex items-center">
              <Users className="h-8 w-8 text-blue-600 dark:text-blue-400" />
              <div className="mr-4">
                <p className="text-sm font-medium text-muted-foreground">إجمالي المستخدمين</p>
                <p className="text-2xl font-bold">{statistics.totalUsers}</p>
              </div>
            </div>
          </div>

          <div className="bg-card text-card-foreground rounded-lg shadow-sm border border-border p-6">
            <div className="flex items-center">
              <Activity className="h-8 w-8 text-green-600 dark:text-green-400" />
              <div className="mr-4">
                <p className="text-sm font-medium text-muted-foreground">المستخدمين النشطين</p>
                <p className="text-2xl font-bold">{statistics.activeUsers}</p>
              </div>
            </div>
          </div>

          <div className="bg-card text-card-foreground rounded-lg shadow-sm border border-border p-6">
            <div className="flex items-center">
              <XCircle className="h-8 w-8 text-red-600 dark:text-red-400" />
              <div className="mr-4">
                <p className="text-sm font-medium text-muted-foreground">غير النشطين</p>
                <p className="text-2xl font-bold">{statistics.inactiveUsers}</p>
              </div>
            </div>
          </div>

          <div className="bg-card text-card-foreground rounded-lg shadow-sm border border-border p-6">
            <div className="flex items-center">
              <Ticket className="h-8 w-8 text-purple-600 dark:text-purple-400" />
              <div className="mr-4">
                <p className="text-sm font-medium text-muted-foreground">وكلاء الدعم</p>
                <p className="text-2xl font-bold">
                  {(statistics.usersByRole?.support_agent || 0) + (statistics.usersByRole?.support_manager || 0)}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Search and Filters */}
      <div className="bg-card text-card-foreground shadow-sm rounded-lg border border-border">
        <div className="px-6 py-4 border-b border-border">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-medium">إدارة المستخدمين المتقدمة</h3>
            <div className="flex space-x-3 space-x-reverse">
              <button
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-700 dark:hover:bg-blue-600"
                onClick={() => loadUsersWithDetails()}
              >
                <Download className="h-4 w-4 ml-2" />
                تحديث
              </button>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-b border-border">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* Tenant Filter */}
            <div className="relative">
              <select
                className="w-full bg-background border border-border rounded-md px-3 py-2 text-foreground focus:ring-2 focus:ring-blue-500 focus:outline-none appearance-none"
                value={selectedTenant}
                onChange={(e) => setSelectedTenant(e.target.value)}
              >
                <option value="">كل المستأجرين</option>
                {tenants.map(tenant => (
                  <option key={tenant.id} value={tenant.id}>{tenant.name}</option>
                ))}
              </select>
              <Building className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4 pointer-events-none" />
            </div>

            <div className="relative">
              <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <input
                type="text"
                placeholder="بحث عن المستخدمين..."
                className="pr-10 w-full bg-background border border-border rounded-md px-3 py-2 text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-blue-500 focus:outline-none"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>

            <div className="relative">
              <select
                className="w-full bg-background border border-border rounded-md px-3 py-2 text-foreground focus:ring-2 focus:ring-blue-500 focus:outline-none appearance-none"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
              >
                <option value="">جميع الأدوار</option>
                {roles.map(role => (
                  <option key={role.value} value={role.value}>{role.label}</option>
                ))}
              </select>
              <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4 pointer-events-none" />
            </div>

            <div className="relative">
              <select
                className="w-full bg-background border border-border rounded-md px-3 py-2 text-foreground focus:ring-2 focus:ring-blue-500 focus:outline-none appearance-none"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="">جميع الحالات</option>
                {statuses.map(status => (
                  <option key={status.value} value={status.value}>{status.label}</option>
                ))}
              </select>
              <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* Enhanced Users Table */}
        <div className="overflow-x-auto">
          <table className="min-w-[1200px] w-full divide-y divide-border">
            <thead className="bg-muted/50">
              <tr>
                <th className="px-6 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">المستخدم</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">الدور</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">الفريق</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">الحالة</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">التذاكر النشطة</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">إجمالي التذاكر</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">المسجلة</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">إجراءات</th>
              </tr>
            </thead>
            <tbody className="bg-card divide-y divide-border">
              {filteredUsers.map((user) => {
                const roleInfo = getRoleInfo(user.role)
                const workloadInfo = getWorkloadBadge(Number(user.active_tickets_count))
                const isExpanded = expandedUserId === user.id

                return (
                  <>
                    <tr key={user.id} className="hover:bg-accent/50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <Avatar className="h-10 w-10">
                            <AvatarImage src={user.avatar_url || undefined} />
                            <AvatarFallback>
                              {user.full_name?.charAt(0)?.toUpperCase() || user.email.charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="mr-4">
                            <div className="text-sm font-medium text-foreground">{user.full_name || user.email}</div>
                            <div className="text-sm text-muted-foreground">{user.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${roleInfo.color}`}>
                          <Shield className="h-3 w-3 ml-1" />
                          {roleInfo.label}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="text-sm text-foreground">{user.team_name || '-'}</div>
                        {user.manager_name && (
                          <div className="text-xs text-muted-foreground">المدير: {user.manager_name}</div>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <Badge variant={user.is_active ? "default" : "secondary"}>
                          {user.is_active ? 'نشط' : 'غير نشط'}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${workloadInfo.color}`}>
                          <Ticket className="h-3 w-3 ml-1" />
                          {user.active_tickets_count} ({workloadInfo.label})
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                        <div className="flex flex-col">
                          <span>المعيّنة: {user.total_tickets_assigned}</span>
                          <span className="text-xs">المُنشأة: {user.total_tickets_created}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                        {formatDistanceToNow(new Date(user.created_at), { addSuffix: true })}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-left text-sm font-medium">
                        <button
                          className="text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 ml-3"
                          onClick={() => setExpandedUserId(isExpanded ? null : user.id)}
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          className="text-muted-foreground hover:text-foreground"
                          onClick={() => {/* Open edit modal */ }}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>

                    {/* Expanded Details Row */}
                    {isExpanded && (
                      <tr>
                        <td colSpan={8} className="px-6 py-4 bg-muted/30">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            {/* Performance Metrics */}
                            <div className="bg-card border border-border p-4 rounded-lg shadow-sm">
                              <h4 className="text-sm font-semibold mb-3 flex items-center text-foreground">
                                <TrendingUp className="h-4 w-4 ml-2 text-blue-500" />
                                مقاييس الأداء
                              </h4>
                              <div className="space-y-2 text-sm">
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">إجمالي المعينة:</span>
                                  <span className="font-medium text-foreground">{user.total_tickets_assigned}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">تم الحل:</span>
                                  <span className="font-medium text-foreground">{user.resolved_tickets_count}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">الحمل الحالي:</span>
                                  <span className="font-medium text-foreground">{user.active_tickets_count}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">متوسط وقت الحل:</span>
                                  <span className="font-medium text-foreground">
                                    {user.avg_resolution_time_hours > 0
                                      ? `${user.avg_resolution_time_hours.toFixed(1)} س`
                                      : '-'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Team Information */}
                            <div className="bg-card border border-border p-4 rounded-lg shadow-sm">
                              <h4 className="text-sm font-semibold mb-3 flex items-center text-foreground">
                                <Users className="h-4 w-4 ml-2 text-green-500" />
                                معلومات الفريق
                              </h4>
                              <div className="space-y-2 text-sm">
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">الفريق:</span>
                                  <span className="font-medium text-foreground">{user.team_name || 'غير متوفر'}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">المدير:</span>
                                  <span className="font-medium text-foreground">{user.manager_name || 'غير متوفر'}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">حالة الفريق:</span>
                                  <Badge variant={user.team_is_active ? "default" : "secondary"} className="text-xs">
                                    {user.team_is_active ? 'نشط' : 'غير نشط'}
                                  </Badge>
                                </div>
                                {user.team_description && (
                                  <div className="pt-2 border-t border-border">
                                    <span className="text-xs text-muted-foreground">{user.team_description}</span>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Account Details */}
                            <div className="bg-card border border-border p-4 rounded-lg shadow-sm">
                              <h4 className="text-sm font-semibold mb-3 flex items-center text-foreground">
                                <Calendar className="h-4 w-4 ml-2 text-purple-500" />
                                تفاصيل الحساب
                              </h4>
                              <div className="space-y-2 text-sm">
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">تاريخ الإنشاء:</span>
                                  <span className="font-medium text-foreground">
                                    {new Date(user.created_at).toLocaleDateString('ar-EG')}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">آخر تحديث:</span>
                                  <span className="font-medium text-foreground">
                                    {new Date(user.updated_at).toLocaleDateString('ar-EG')}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">آخر دخول:</span>
                                  <span className="font-medium text-foreground">
                                    {user.last_login_at
                                      ? formatDistanceToNow(new Date(user.last_login_at), { addSuffix: true })
                                      : 'أبداً'}
                                  </span>
                                </div>
                                <div className="pt-2 border-t border-border">
                                  <span className="text-xs text-muted-foreground">المعرف: ...{user.id.slice(0, 8)}</span>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Notification Preferences Summary */}
                          <div className="mt-4 bg-card border border-border p-4 rounded-lg shadow-sm">
                            <h4 className="text-sm font-semibold mb-3 flex items-center text-foreground">
                              <Bell className="h-4 w-4 ml-2 text-orange-500" />
                              تفضيلات الإشعارات
                            </h4>
                            <div className="flex flex-wrap gap-4 text-sm">
                              <Badge variant={user.notification_preferences.email ? "default" : "secondary"}>
                                البريد: {user.notification_preferences.email ? 'مفعل' : 'معطل'}
                              </Badge>
                              <Badge variant={user.notification_preferences.sms ? "default" : "secondary"}>
                                رسائل: {user.notification_preferences.sms ? 'مفعل' : 'معطل'}
                              </Badge>
                              <Badge variant={user.notification_preferences.push ? "default" : "secondary"}>
                                إشعارات: {user.notification_preferences.push ? 'مفعل' : 'معطل'}
                              </Badge>
                              <Badge variant={user.notification_preferences.in_app ? "default" : "secondary"}>
                                التطبيق: {user.notification_preferences.in_app ? 'مفعل' : 'معطل'}
                              </Badge>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </>
                )
              })}
            </tbody>
          </table>
        </div>

        {filteredUsers.length === 0 && (
          <div className="text-center py-12">
            <p className="text-muted-foreground">لم يتم العثور على مستخدمين مطابقين للبحث.</p>
          </div>
        )}
      </div>
    </div>
  )
}
