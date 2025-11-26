'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Input, SearchInput } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge, RoleBadge } from '@/components/ui/badge'
import { LiveUserList, UserOnlineStatus } from '@/components/realtime'
import { InviteUserModal } from '@/components/admin/invite-user-modal'
import { useAuth, useToast } from '@/app/providers'
import { useTenantFeatures } from '@/lib/tenant-context'
import api from '@/lib/api'
import { formatRelativeTime, formatDateTime } from '@/lib/utils'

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
  _count_tickets?: { count: number }
  _count_customer_tickets?: { count: number }
}

interface CreateUserForm {
  name: string
  email: string
  role: string
  team_id: string
  phone: string
  password: string
}

export default function UsersPage() {
  const { user } = useAuth()
  const { canAccess } = useTenantFeatures()
  const { addToast } = useToast()

  const [users, setUsers] = useState<User[]>([])
  const [teams, setTeams] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedRole, setSelectedRole] = useState<string>('')
  const [selectedStatus, setSelectedStatus] = useState<string>('active')
  const [selectedTeam, setSelectedTeam] = useState<string>('')
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(0)
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set())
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

  // Check permissions
  const canManageUsers = canAccess('users', user?.role) && 
    ['system_admin', 'support_manager'].includes(user?.role || '')

  useEffect(() => {
    if (canManageUsers) {
      loadUsers()
      loadTeams()
    }
  }, [currentPage, searchQuery, selectedRole, selectedStatus, selectedTeam, canManageUsers])

  const loadUsers = async () => {
    try {
      setLoading(true)
      const response = await api.users.list({
        page: currentPage,
        limit: 25,
        search: searchQuery || undefined,
        role: selectedRole || undefined,
        status: selectedStatus || undefined,
        team: selectedTeam || undefined,
        sortBy: 'created_at',
        sortOrder: 'desc'
      })

      if (response.data) {
        setUsers(response.data)
        setTotalPages(response.meta?.totalPages || 0)
      }
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Failed to load users',
        description: 'Please try again later'
      })
    } finally {
      setLoading(false)
    }
  }

  const loadTeams = async () => {
    try {
      const response = await api.teams.list({ limit: 100 })
      if (response.data) {
        setTeams(response.data)
      }
    } catch (error) {
      console.error('Failed to load teams:', error)
    }
  }

  const createUser = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!createForm.name || !createForm.email) {
      addToast({
        type: 'error',
        title: 'Validation Error',
        description: 'Name and email are required'
      })
      return
    }

    try {
      const userData: any = {
        name: createForm.name.trim(),
        email: createForm.email.trim().toLowerCase(),
        role: createForm.role,
        phone: createForm.phone.trim() || undefined,
        password: createForm.password || undefined
      }

      if (['support_agent', 'support_manager'].includes(createForm.role) && createForm.team_id) {
        userData.team_id = createForm.team_id
      }

      const response = await api.users.create(userData)
      
      if (response.data) {
        addToast({
          type: 'success',
          title: 'User created',
          description: `${response.data.name} has been added successfully`
        })
        
        setShowCreateForm(false)
        setCreateForm({
          name: '',
          email: '',
          role: 'customer',
          team_id: '',
          phone: '',
          password: ''
        })
        loadUsers()
      }
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Failed to create user',
        description: 'Please check the information and try again'
      })
    }
  }

  const handleBulkAction = async (action: string) => {
    if (selectedUsers.size === 0) {
      addToast({
        type: 'warning',
        title: 'No users selected',
        description: 'Please select users to perform bulk actions'
      })
      return
    }

    try {
      const userIds = Array.from(selectedUsers)
      let updates = {}

      switch (action) {
        case 'activate':
          updates = { status: 'active' }
          break
        case 'deactivate':
          updates = { status: 'inactive' }
          break
        case 'suspend':
          updates = { status: 'suspended' }
          break
        default:
          return
      }

      await api.users.update('bulk', { user_ids: userIds, updates })
      
      addToast({
        type: 'success',
        title: 'Bulk action completed',
        description: `Updated ${userIds.length} users`
      })

      setSelectedUsers(new Set())
      loadUsers()
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Bulk action failed',
        description: 'Please try again'
      })
    }
  }

  const handleUserSelect = (userId: string, checked: boolean) => {
    const newSelected = new Set(selectedUsers)
    if (checked) {
      newSelected.add(userId)
    } else {
      newSelected.delete(userId)
    }
    setSelectedUsers(newSelected)
  }

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedUsers(new Set(users.map(u => u.id)))
    } else {
      setSelectedUsers(new Set())
    }
  }

  if (!canManageUsers) {
    return (
      <div className="container mx-auto py-8">
        <Card>
          <CardContent className="flex items-center justify-center py-16">
            <div className="text-center">
              <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
              <p className="text-muted-foreground">You don't have permission to manage users.</p>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="container mx-auto py-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">User Management</h1>
          <p className="text-muted-foreground">Manage user accounts and permissions</p>
        </div>
        
        <div className="flex items-center space-x-3">
          <Button
            onClick={() => setShowInviteModal(true)}
            variant="outline"
            className="flex items-center space-x-2"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 4.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
            <span>Send Invitation</span>
          </Button>
          
          <Button
            onClick={() => setShowCreateForm(true)}
            className="flex items-center space-x-2"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
            <span>Add User</span>
          </Button>
        </div>
      </div>

      {/* Create User Form */}
      {showCreateForm && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Create New User</CardTitle>
              <Button
                variant="ghost"
                onClick={() => setShowCreateForm(false)}
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={createUser} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Full Name"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  required
                />
                
                <Input
                  label="Email Address"
                  type="email"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  required
                />
                
                <div>
                  <label className="text-sm font-medium">Role</label>
                  <select
                    value={createForm.role}
                    onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
                    className="w-full mt-1 px-3 py-2 border border-input rounded-md"
                    required
                  >
                    <option value="customer">Customer</option>
                    <option value="support_agent">Support Agent</option>
                    <option value="support_manager">Support Manager</option>
                    {user?.role === 'system_admin' && (
                      <option value="system_admin">System Admin</option>
                    )}
                  </select>
                </div>

                {['support_agent', 'support_manager'].includes(createForm.role) && (
                  <div>
                    <label className="text-sm font-medium">Team</label>
                    <select
                      value={createForm.team_id}
                      onChange={(e) => setCreateForm({ ...createForm, team_id: e.target.value })}
                      className="w-full mt-1 px-3 py-2 border border-input rounded-md"
                      required
                    >
                      <option value="">Select Team</option>
                      {teams.map((team) => (
                        <option key={team.id} value={team.id}>
                          {team.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                
                <Input
                  label="Phone Number"
                  type="tel"
                  value={createForm.phone}
                  onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                />
                
                <Input
                  label="Password (optional)"
                  type="password"
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  helperText="Leave empty to send password reset email"
                />
              </div>
              
              <div className="flex justify-end space-x-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCreateForm(false)}
                >
                  Cancel
                </Button>
                <Button type="submit">
                  Create User
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <SearchInput
              placeholder="Search users..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="px-3 py-2 border border-input rounded-md"
            >
              <option value="">All Roles</option>
              <option value="system_admin">System Admin</option>
              <option value="support_manager">Support Manager</option>
              <option value="support_agent">Support Agent</option>
              <option value="customer">Customer</option>
            </select>

            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-3 py-2 border border-input rounded-md"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="suspended">Suspended</option>
            </select>

            <select
              value={selectedTeam}
              onChange={(e) => setSelectedTeam(e.target.value)}
              className="px-3 py-2 border border-input rounded-md"
            >
              <option value="">All Teams</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Bulk Actions */}
      {selectedUsers.size > 0 && (
        <Card className="border-l-4 border-l-blue-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">
                {selectedUsers.size} user{selectedUsers.size > 1 ? 's' : ''} selected
              </span>
              
              <div className="flex items-center space-x-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleBulkAction('activate')}
                >
                  Activate
                </Button>
                
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleBulkAction('deactivate')}
                >
                  Deactivate
                </Button>
                
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleBulkAction('suspend')}
                >
                  Suspend
                </Button>
                
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedUsers(new Set())}
                >
                  Clear Selection
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Users List */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Users</CardTitle>
            <div className="flex items-center space-x-4">
              <label className="flex items-center space-x-2 text-sm">
                <input
                  type="checkbox"
                  checked={selectedUsers.size === users.length && users.length > 0}
                  onChange={(e) => handleSelectAll(e.target.checked)}
                />
                <span>Select All</span>
              </label>
            </div>
          </div>
        </CardHeader>
        
        <CardContent className="p-0">
          <LiveUserList
            initialUsers={users}
            onUserChange={setUsers}
          >
            {(liveUsers, isLoading, error) => (
              <>
                {error && (
                  <div className="p-4 bg-red-50 border-l-4 border-red-500 text-red-700">
                    Real-time updates failed: {error}
                  </div>
                )}
                
                {(loading || isLoading) ? (
                  <div className="p-8 text-center text-muted-foreground">
                    Loading users...
                  </div>
                ) : liveUsers.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground">
                    No users found
                  </div>
                ) : (
                  <div className="divide-y">
                    {liveUsers.map((user) => (
                      <div
                        key={user.id}
                        className={`p-4 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors ${
                          selectedUsers.has(user.id) ? 'bg-blue-50 dark:bg-blue-950' : ''
                        }`}
                      >
                        <div className="flex items-center space-x-4">
                          <input
                            type="checkbox"
                            checked={selectedUsers.has(user.id)}
                            onChange={(e) => handleUserSelect(user.id, e.target.checked)}
                          />
                          
                          <div className="flex items-center space-x-3">
                            {user.avatar_url ? (
                              <img
                                src={user.avatar_url}
                                alt={user.name}
                                className="h-10 w-10 rounded-full"
                              />
                            ) : (
                              <div className="h-10 w-10 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-medium">
                                {user.name.charAt(0).toUpperCase()}
                              </div>
                            )}
                            
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center space-x-2 mb-1">
                                <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                                  {user.name}
                                </h3>
                                <RoleBadge role={user.role as any} />
                                <Badge 
                                  variant={user.status === 'active' ? 'success' : user.status === 'suspended' ? 'destructive' : 'secondary'}
                                  size="sm"
                                >
                                  {user.status}
                                </Badge>
                                <UserOnlineStatus userId={user.id} />
                              </div>
                              
                              <p className="text-sm text-gray-600 dark:text-gray-300 mb-2">
                                {user.email}
                              </p>
                              
                              <div className="flex items-center space-x-4 text-xs text-muted-foreground">
                                {user.team && (
                                  <>
                                    <span>Team: {user.team.name}</span>
                                    <span>•</span>
                                  </>
                                )}
                                <span>
                                  Joined: {formatRelativeTime(user.created_at)}
                                </span>
                                {user.last_login && (
                                  <>
                                    <span>•</span>
                                    <span>
                                      Last login: {formatRelativeTime(user.last_login)}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                          
                          <div className="flex items-center space-x-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => window.location.href = `/users/${user.id}`}
                            >
                              View
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </LiveUserList>
        </CardContent>
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center space-x-2">
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(prev => prev - 1)}
          >
            Previous
          </Button>
          
          <div className="flex items-center space-x-1">
            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
              const pageNum = i + 1
              return (
                <Button
                  key={pageNum}
                  variant={currentPage === pageNum ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setCurrentPage(pageNum)}
                >
                  {pageNum}
                </Button>
              )
            })}
          </div>
          
          <Button
            variant="outline"
            size="sm"
            disabled={currentPage === totalPages}
            onClick={() => setCurrentPage(prev => prev + 1)}
          >
            Next
          </Button>
        </div>
      )}

      {/* Invite User Modal */}
      <InviteUserModal
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        onSuccess={() => {
          setShowInviteModal(false)
          loadUsers() // Refresh users list
        }}
        teams={teams}
      />
    </div>
  )
}
