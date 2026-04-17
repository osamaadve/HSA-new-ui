'use client'

/**
 * Users Page
 *
 * PERFORMANCE: AppShell is now provided by the layout,
 * so this page only renders its content.
 */

import { useState, useEffect, useMemo } from 'react'
import { Plus, RefreshCw, Mail, X, UserCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, SearchInput } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge, RoleBadge } from '@/components/ui/badge'
import { UserOnlineStatus } from '@/components/realtime'
import { InviteUserModal } from '@/components/admin/invite-user-modal'
import { useAuth, useToast } from '@/app/providers'
import { useTenantFeatures } from '@/lib/tenant-context'
import api from '@/lib/api'
import { formatRelativeTime } from '@/lib/utils'
import { DataTable, type TableColumn } from '@/components/ui/table'

interface User {
  id: string
  name: string
  email: string
  role: 'system_admin' | 'support_manager' | 'support_agent' | 'customer'
  status: 'active' | 'inactive' | 'suspended'
  avatar_url?: string
  phone?: string
  last_login?: string
  login_attempts?: number
  created_at: string
  updated_at: string
  team?: {
    id: string
    name: string
  }
}

interface CreateUserForm {
  name: string
  email: string
  role: string
  team_id: string
  phone: string
  password: string
}

type UserTableRow = User & Record<string, unknown>

const USER_COLUMNS: TableColumn<UserTableRow>[] = [
  {
    key: 'name',
    label: 'المستخدم',
    sortable: true,
    minWidth: 200,
    maxWidth: 340,
    render: (_, row) => (
      <div className="flex items-center gap-3">
        {row.avatar_url ? (
          <img
            src={row.avatar_url as string}
            alt={row.name as string}
            className="h-9 w-9 rounded-full object-cover flex-shrink-0"
          />
        ) : (
          <div className="h-9 w-9 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-medium text-sm flex-shrink-0">
            {(row.name as string).charAt(0).toUpperCase()}
          </div>
        )}
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground truncate">{row.name as string}</p>
          <p className="text-xs text-muted-foreground truncate">{row.email as string}</p>
        </div>
      </div>
    ),
  },
  {
    key: 'role',
    label: 'الدور',
    sortable: true,
    minWidth: 120,
    maxWidth: 200,
    render: (value, row) => (
      <div className="flex items-center gap-2">
        <RoleBadge role={value as User['role']} />
        <UserOnlineStatus userId={row.id as string} />
      </div>
    ),
  },
  {
    key: 'status',
    label: 'الحالة',
    sortable: true,
    minWidth: 90,
    maxWidth: 140,
    render: (value) => (
      <Badge
        variant={
          value === 'active' ? 'success' :
          value === 'suspended' ? 'destructive' :
          'secondary'
        }
        size="sm"
      >
        {value === 'active' ? 'نشط' : value === 'suspended' ? 'معلق' : 'غير نشط'}
      </Badge>
    ),
  },
  {
    key: 'team',
    label: 'الفريق',
    minWidth: 120,
    maxWidth: 220,
    render: (value) => {
      const team = value as User['team'] | undefined
      return team ? (
        <span className="text-sm text-foreground">{team.name}</span>
      ) : (
        <span className="text-xs text-muted-foreground">—</span>
      )
    },
  },
  {
    key: 'created_at',
    label: 'تاريخ الانضمام',
    sortable: true,
    minWidth: 130,
    maxWidth: 200,
    render: (value) => (
      <span className="text-sm text-muted-foreground">
        {formatRelativeTime(value as string)}
      </span>
    ),
  },
  {
    key: 'last_login',
    label: 'آخر دخول',
    minWidth: 130,
    maxWidth: 200,
    render: (value) =>
      value ? (
        <span className="text-sm text-muted-foreground">
          {formatRelativeTime(value as string)}
        </span>
      ) : (
        <span className="text-xs text-muted-foreground">—</span>
      ),
  },
  {
    key: 'actions',
    label: '',
    resizable: false,
    width: '80',
    minWidth: 72,
    maxWidth: 96,
    render: (_, row) => (
      <Button
        size="sm"
        variant="ghost"
        onClick={(e) => {
          e.stopPropagation()
          window.location.href = `/users/${row.id as string}`
        }}
      >
        عرض
      </Button>
    ),
  },
]

export default function UsersPage() {
  const { user } = useAuth()
  const { canAccess } = useTenantFeatures()
  const { showToast } = useToast()

  const [users, setUsers] = useState<User[]>([])
  const [teams, setTeams] = useState<Array<{ id: string; name: string }>>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedRole, setSelectedRole] = useState<string>('')
  const [selectedStatus, setSelectedStatus] = useState<string>('active')
  const [selectedTeam, setSelectedTeam] = useState<string>('')
  const [currentPage, setCurrentPage] = useState(1)
  const [totalItems, setTotalItems] = useState(0)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [sortColumn, setSortColumn] = useState<string | null>('created_at')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [showInviteModal, setShowInviteModal] = useState(false)

  const [createForm, setCreateForm] = useState<CreateUserForm>({
    name: '',
    email: '',
    role: 'customer',
    team_id: '',
    phone: '',
    password: ''
  })

  const PAGE_SIZE = 25

  const canManageUsers = canAccess('users', user?.role) &&
    ['system_admin', 'support_manager'].includes(user?.role || '')

  useEffect(() => {
    if (canManageUsers) {
      loadUsers()
      loadTeams()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, searchQuery, selectedRole, selectedStatus, selectedTeam, sortColumn, sortDirection, canManageUsers])

  const loadUsers = async () => {
    try {
      setLoading(true)
      const response = await api.users.list({
        page: currentPage,
        limit: PAGE_SIZE,
        search: searchQuery || undefined,
        role: selectedRole || undefined,
        status: selectedStatus || undefined,
        team: selectedTeam || undefined,
        sortBy: sortColumn || 'created_at',
        sortOrder: sortDirection,
      })

      if (response.data) {
        setUsers(response.data as User[])
        setTotalItems(response.meta?.total || 0)
      }
    } catch {
      showToast('Failed to load users. Please try again later', 'error')
    } finally {
      setLoading(false)
    }
  }

  const loadTeams = async () => {
    try {
      const response = await api.teams.list({ limit: 100 })
      if (response.data) {
        setTeams((response.data || []) as Array<{ id: string; name: string }>)
      }
    } catch (error) {
      console.error('Failed to load teams:', error)
    }
  }

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!createForm.name || !createForm.email) {
      showToast('Name and email are required', 'error')
      return
    }

    try {
      const userData: Record<string, unknown> = {
        name: createForm.name.trim(),
        email: createForm.email.trim().toLowerCase(),
        role: createForm.role,
        phone: createForm.phone.trim() || undefined,
        password: createForm.password || undefined
      }

      if (['support_agent', 'support_manager'].includes(createForm.role) && createForm.team_id) {
        userData.team_id = createForm.team_id
      }

      const response = await api.users.create(userData as unknown as Parameters<typeof api.users.create>[0])

      if (response.data) {
        showToast(`User ${(response.data as unknown as Record<string, string>)?.name || 'New user'} has been added successfully`, 'success')
        setShowCreateForm(false)
        setCreateForm({ name: '', email: '', role: 'customer', team_id: '', phone: '', password: '' })
        loadUsers()
      }
    } catch {
      showToast('Failed to create user. Please check the information and try again', 'error')
    }
  }

  const handleBulkAction = async (action: string) => {
    if (selectedIds.length === 0) {
      showToast('No users selected. Please select users to perform bulk actions', 'info')
      return
    }

    try {
      let updates = {}
      switch (action) {
        case 'activate': updates = { status: 'active' }; break
        case 'deactivate': updates = { status: 'inactive' }; break
        case 'suspend': updates = { status: 'suspended' }; break
        default: return
      }

      await api.users.update('bulk', { user_ids: selectedIds, updates } as Record<string, unknown>)
      showToast(`Bulk action completed. Updated ${selectedIds.length} users`, 'success')
      setSelectedIds([])
      loadUsers()
    } catch {
      showToast('Bulk action failed. Please try again', 'error')
    }
  }

  const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection(d => d === 'asc' ? 'desc' : 'asc')
    } else {
      setSortColumn(column)
      setSortDirection('asc')
    }
    setCurrentPage(1)
  }

  const tableData: UserTableRow[] = useMemo(
    () => users as UserTableRow[],
    [users]
  )

  if (!canManageUsers) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-16">
          <div className="text-center">
            <h2 className="text-xl font-semibold mb-2">رفض الوصول</h2>
            <p className="text-muted-foreground">ليس لديك صلاحية إدارة المستخدمين.</p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Action buttons */}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" size="sm" onClick={() => loadUsers()}>
          <RefreshCw className="h-4 w-4" />
          تحديث
        </Button>
        <Button variant="outline" size="sm" onClick={() => setShowInviteModal(true)}>
          <Mail className="h-4 w-4" />
          إرسال دعوة
        </Button>
        <Button size="sm" onClick={() => setShowCreateForm(true)}>
          <Plus className="h-4 w-4" />
          إضافة مستخدم
        </Button>
      </div>

      {/* Create User Form */}
      {showCreateForm && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>إنشاء مستخدم جديد</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setShowCreateForm(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={createUser} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="الاسم الكامل"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  required
                />
                <Input
                  label="البريد الإلكتروني"
                  type="email"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  required
                />
                <div>
                  <label className="text-sm font-medium">الدور</label>
                  <select
                    value={createForm.role}
                    onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
                    className="w-full mt-1 px-3 py-2 border border-input rounded-md"
                    required
                  >
                    <option value="customer">عميل</option>
                    <option value="support_agent">وكيل دعم</option>
                    <option value="support_manager">مدير دعم</option>
                    {user?.role === 'system_admin' && (
                      <option value="system_admin">مسؤول النظام</option>
                    )}
                  </select>
                </div>
                {['support_agent', 'support_manager'].includes(createForm.role) && (
                  <div>
                    <label className="text-sm font-medium">الفريق</label>
                    <select
                      value={createForm.team_id}
                      onChange={(e) => setCreateForm({ ...createForm, team_id: e.target.value })}
                      className="w-full mt-1 px-3 py-2 border border-input rounded-md"
                      required
                    >
                      <option value="">اختر الفريق</option>
                      {teams.map((team) => (
                        <option key={team.id} value={team.id}>{team.name}</option>
                      ))}
                    </select>
                  </div>
                )}
                <Input
                  label="رقم الهاتف"
                  type="tel"
                  value={createForm.phone}
                  onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                />
                <Input
                  label="كلمة المرور (اختياري)"
                  type="password"
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  helperText="اتركه فارغاً لإرسال بريد إعادة تعيين كلمة المرور"
                />
              </div>
              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline" onClick={() => setShowCreateForm(false)}>
                  إلغاء
                </Button>
                <Button type="submit">إنشاء مستخدم</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <SearchInput
              placeholder="البحث في المستخدمين..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1) }}
            />
            <select
              value={selectedRole}
              onChange={(e) => { setSelectedRole(e.target.value); setCurrentPage(1) }}
              className="px-3 py-2 border border-input rounded-md text-sm"
            >
              <option value="">جميع الأدوار</option>
              <option value="system_admin">مسؤول النظام</option>
              <option value="support_manager">مدير دعم</option>
              <option value="support_agent">وكيل دعم</option>
              <option value="customer">عميل</option>
            </select>
            <select
              value={selectedStatus}
              onChange={(e) => { setSelectedStatus(e.target.value); setCurrentPage(1) }}
              className="px-3 py-2 border border-input rounded-md text-sm"
            >
              <option value="">جميع الحالات</option>
              <option value="active">نشط</option>
              <option value="inactive">غير نشط</option>
              <option value="suspended">معلق</option>
            </select>
            <select
              value={selectedTeam}
              onChange={(e) => { setSelectedTeam(e.target.value); setCurrentPage(1) }}
              className="px-3 py-2 border border-input rounded-md text-sm"
            >
              <option value="">جميع الفرق</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>{team.name}</option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Bulk Actions */}
      {selectedIds.length > 0 && (
        <Card className="border-s-4 border-s-primary">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">{selectedIds.length} مستخدم محدد</span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => handleBulkAction('activate')}>تفعيل</Button>
                <Button size="sm" variant="outline" onClick={() => handleBulkAction('deactivate')}>إلغاء التفعيل</Button>
                <Button size="sm" variant="outline" onClick={() => handleBulkAction('suspend')}>تعليق</Button>
                <Button size="sm" variant="ghost" onClick={() => setSelectedIds([])}>مسح التحديد</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Users Table */}
      <DataTable<UserTableRow>
        columns={USER_COLUMNS}
        data={tableData}
        loading={loading}
        resizable
        resizeStorageKey="admin-users-col-widths"
        onRowClick={(row) => { window.location.href = `/users/${row.id as string}` }}
        sorting={{
          column: sortColumn,
          direction: sortDirection,
          onSort: handleSort,
        }}
        selection={{
          selectedIds,
          onSelect: setSelectedIds,
          getRowId: (row) => row.id as string,
        }}
        pagination={{
          page: currentPage,
          limit: PAGE_SIZE,
          total: totalItems,
          onPageChange: setCurrentPage,
        }}
        emptyState={
          <div className="flex flex-col items-center gap-2 py-6">
            <UserCircle className="h-10 w-10 opacity-20" />
            <p className="text-sm">لا يوجد مستخدمون مطابقون للفلاتر المحددة</p>
          </div>
        }
        caption="قائمة المستخدمين"
      />

      <InviteUserModal
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        onSuccess={() => { setShowInviteModal(false); loadUsers() }}
        teams={teams}
      />
    </div>
  )
}
