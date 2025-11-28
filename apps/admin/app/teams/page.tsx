'use client'

import { useState, useEffect } from 'react'
import { Plus, RefreshCw, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, SearchInput } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useAuth, useToast } from '@/app/providers'
import { useTenantFeatures } from '@/lib/tenant-context'
import { AppShell } from '@/components/layout/app-shell'
import api from '@/lib/api'
import { formatRelativeTime } from '@/lib/utils'

interface Team {
  id: string
  name: string
  description?: string
  is_active: boolean
  created_at: string
  updated_at: string
  settings: {
    distribution_method: 'round_robin' | 'load_balanced' | 'skill_based'
    max_tickets_per_agent: number
    auto_assign: boolean
    working_hours: {
      start: string
      end: string
      timezone: string
    }
  }
  members?: { count: number }[]
  active_tickets?: { count: number }[]
}

interface CreateTeamForm {
  name: string
  description: string
  distribution_method: string
  max_tickets_per_agent: number
  auto_assign: boolean
  working_hours_start: string
  working_hours_end: string
}

export default function TeamsPage() {
  const { user } = useAuth()
  const { canAccess } = useTenantFeatures()
  const { addToast } = useToast()

  const [teams, setTeams] = useState<Team[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedStatus, setSelectedStatus] = useState<string>('')
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(0)
  const [selectedTeams, setSelectedTeams] = useState<Set<string>>(new Set())
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [editingTeam, setEditingTeam] = useState<Team | null>(null)
  
  const [createForm, setCreateForm] = useState<CreateTeamForm>({
    name: '',
    description: '',
    distribution_method: 'round_robin',
    max_tickets_per_agent: 20,
    auto_assign: true,
    working_hours_start: '09:00',
    working_hours_end: '17:00'
  })

  // Check permissions
  const canManageTeams = canAccess('teams', user?.role) && 
    ['system_admin', 'support_manager'].includes(user?.role || '')

  useEffect(() => {
    if (canManageTeams) {
      loadTeams()
    }
  }, [currentPage, searchQuery, selectedStatus, canManageTeams])

  const loadTeams = async () => {
    try {
      setLoading(true)
      const response = await api.teams.list({
        page: currentPage,
        limit: 25,
        search: searchQuery || undefined,
        is_active: selectedStatus ? selectedStatus === 'active' : undefined,
        sortBy: 'created_at',
        sortOrder: 'desc'
      })

      if (response.data) {
        setTeams(response.data)
        setTotalPages(response.meta?.totalPages || 0)
      }
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Failed to load teams',
        description: 'Please try again later'
      })
    } finally {
      setLoading(false)
    }
  }

  const createTeam = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!createForm.name) {
      addToast({
        type: 'error',
        title: 'Validation Error',
        description: 'Team name is required'
      })
      return
    }

    try {
      const teamData = {
        name: createForm.name.trim(),
        description: createForm.description.trim() || undefined,
        settings: {
          distribution_method: createForm.distribution_method,
          max_tickets_per_agent: createForm.max_tickets_per_agent,
          auto_assign: createForm.auto_assign,
          working_hours: {
            start: createForm.working_hours_start,
            end: createForm.working_hours_end,
            timezone: 'UTC'
          }
        }
      }

      const response = await api.teams.create(teamData)
      
      if (response.data) {
        addToast({
          type: 'success',
          title: 'Team created',
          description: `${response.data.name} has been created successfully`
        })
        
        setShowCreateForm(false)
        resetForm()
        loadTeams()
      }
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Failed to create team',
        description: 'Please check the information and try again'
      })
    }
  }

  const updateTeam = async (teamId: string, updates: any) => {
    try {
      const response = await api.teams.update(teamId, updates)
      
      if (response.data) {
        addToast({
          type: 'success',
          title: 'Team updated',
          description: 'Team has been updated successfully'
        })
        
        setEditingTeam(null)
        loadTeams()
      }
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Failed to update team',
        description: 'Please try again'
      })
    }
  }

  const handleBulkAction = async (action: string) => {
    if (selectedTeams.size === 0) {
      addToast({
        type: 'warning',
        title: 'No teams selected',
        description: 'Please select teams to perform bulk actions'
      })
      return
    }

    try {
      const teamIds = Array.from(selectedTeams)
      let updates = {}

      switch (action) {
        case 'activate':
          updates = { is_active: true }
          break
        case 'deactivate':
          updates = { is_active: false }
          break
        default:
          return
      }

      await api.teams.update('bulk', { team_ids: teamIds, updates })
      
      addToast({
        type: 'success',
        title: 'Bulk action completed',
        description: `Updated ${teamIds.length} teams`
      })

      setSelectedTeams(new Set())
      loadTeams()
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Bulk action failed',
        description: 'Please try again'
      })
    }
  }

  const handleTeamSelect = (teamId: string, checked: boolean) => {
    const newSelected = new Set(selectedTeams)
    if (checked) {
      newSelected.add(teamId)
    } else {
      newSelected.delete(teamId)
    }
    setSelectedTeams(newSelected)
  }

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedTeams(new Set(teams.map(t => t.id)))
    } else {
      setSelectedTeams(new Set())
    }
  }

  const resetForm = () => {
    setCreateForm({
      name: '',
      description: '',
      distribution_method: 'round_robin',
      max_tickets_per_agent: 20,
      auto_assign: true,
      working_hours_start: '09:00',
      working_hours_end: '17:00'
    })
  }

  const startEdit = (team: Team) => {
    setEditingTeam(team)
    setCreateForm({
      name: team.name,
      description: team.description || '',
      distribution_method: team.settings.distribution_method,
      max_tickets_per_agent: team.settings.max_tickets_per_agent,
      auto_assign: team.settings.auto_assign,
      working_hours_start: team.settings.working_hours.start,
      working_hours_end: team.settings.working_hours.end
    })
    setShowCreateForm(true)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    
    if (editingTeam) {
      const updates = {
        name: createForm.name.trim(),
        description: createForm.description.trim() || undefined,
        settings: {
          ...editingTeam.settings,
          distribution_method: createForm.distribution_method,
          max_tickets_per_agent: createForm.max_tickets_per_agent,
          auto_assign: createForm.auto_assign,
          working_hours: {
            start: createForm.working_hours_start,
            end: createForm.working_hours_end,
            timezone: 'UTC'
          }
        }
      }
      updateTeam(editingTeam.id, updates)
    } else {
      createTeam(e)
    }
  }

  if (!canManageTeams) {
    return (
      <AppShell
        title="Access Denied"
        description="You don't have permission to access this resource"
        breadcrumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Teams" }
        ]}
        activeHref="/teams"
      >
        <Card>
          <CardContent className="flex items-center justify-center py-16">
            <div className="text-center">
              <h2 className="text-xl font-semibold mb-2">Access Denied</h2>
              <p className="text-muted-foreground">You don't have permission to manage teams.</p>
            </div>
          </CardContent>
        </Card>
      </AppShell>
    )
  }

  return (
    <AppShell
      title="Team Management"
      description="Organize and manage support teams"
      breadcrumbs={[
        { label: "Dashboard", href: "/dashboard" },
        { label: "Teams" }
      ]}
      activeHref="/teams"
      actions={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => loadTeams()}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </Button>
          <Button size="sm" onClick={() => {
            setEditingTeam(null)
            resetForm()
            setShowCreateForm(true)
          }}>
            <Plus className="h-4 w-4" />
            Create Team
          </Button>
        </div>
      }
    >
      <div className="space-y-6">

      {/* Create/Edit Team Form */}
      {showCreateForm && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>{editingTeam ? 'Edit Team' : 'Create New Team'}</CardTitle>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setShowCreateForm(false)
                  setEditingTeam(null)
                  resetForm()
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Input
                  label="Team Name"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  required
                />
                
                <Input
                  label="Description"
                  value={createForm.description}
                  onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                />
                
                <div>
                  <label className="text-sm font-medium">Distribution Method</label>
                  <select
                    value={createForm.distribution_method}
                    onChange={(e) => setCreateForm({ ...createForm, distribution_method: e.target.value })}
                    className="w-full mt-1 px-3 py-2 border border-input rounded-md"
                  >
                    <option value="round_robin">Round Robin</option>
                    <option value="load_balanced">Load Balanced</option>
                    <option value="skill_based">Skill Based</option>
                  </select>
                </div>

                <Input
                  label="Max Tickets per Agent"
                  type="number"
                  min="1"
                  max="100"
                  value={createForm.max_tickets_per_agent}
                  onChange={(e) => setCreateForm({ ...createForm, max_tickets_per_agent: parseInt(e.target.value) })}
                />
                
                <Input
                  label="Working Hours Start"
                  type="time"
                  value={createForm.working_hours_start}
                  onChange={(e) => setCreateForm({ ...createForm, working_hours_start: e.target.value })}
                />
                
                <Input
                  label="Working Hours End"
                  type="time"
                  value={createForm.working_hours_end}
                  onChange={(e) => setCreateForm({ ...createForm, working_hours_end: e.target.value })}
                />
              </div>
              
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="auto_assign"
                  checked={createForm.auto_assign}
                  onChange={(e) => setCreateForm({ ...createForm, auto_assign: e.target.checked })}
                />
                <label htmlFor="auto_assign" className="text-sm">
                  Enable automatic ticket assignment
                </label>
              </div>
              
              <div className="flex justify-end space-x-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowCreateForm(false)
                    setEditingTeam(null)
                    resetForm()
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit">
                  {editingTeam ? 'Update Team' : 'Create Team'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <Card>
        <CardContent className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <SearchInput
              placeholder="Search teams..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-3 py-2 border border-input rounded-md"
            >
              <option value="">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>

            <div /> {/* Empty div for grid alignment */}
          </div>
        </CardContent>
      </Card>

      {/* Bulk Actions */}
      {selectedTeams.size > 0 && (
        <Card className="border-l-4 border-l-blue-500">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">
                {selectedTeams.size} team{selectedTeams.size > 1 ? 's' : ''} selected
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
                  variant="ghost"
                  onClick={() => setSelectedTeams(new Set())}
                >
                  Clear Selection
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Teams List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {loading ? (
          <div className="col-span-full text-center py-8 text-muted-foreground">
            Loading teams...
          </div>
        ) : teams.length === 0 ? (
          <div className="col-span-full text-center py-8 text-muted-foreground">
            No teams found
          </div>
        ) : (
          teams.map((team) => (
            <Card key={team.id} className={`relative ${selectedTeams.has(team.id) ? 'ring-2 ring-primary' : ''}`}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-3">
                    <input
                      type="checkbox"
                      checked={selectedTeams.has(team.id)}
                      onChange={(e) => handleTeamSelect(team.id, e.target.checked)}
                    />
                    <div>
                      <CardTitle className="text-lg">{team.name}</CardTitle>
                      {team.description && (
                        <CardDescription className="mt-1">
                          {team.description}
                        </CardDescription>
                      )}
                    </div>
                  </div>
                  <Badge variant={team.is_active ? 'success' : 'secondary'}>
                    {team.is_active ? 'Active' : 'Inactive'}
                  </Badge>
                </div>
              </CardHeader>
              
              <CardContent>
                <div className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Members:</span>
                    <span>{team.members?.[0]?.count || 0}</span>
                  </div>
                  
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Active Tickets:</span>
                    <span>{team.active_tickets?.[0]?.count || 0}</span>
                  </div>
                  
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Distribution:</span>
                    <Badge variant="outline" size="sm">
                      {team.settings.distribution_method.replace('_', ' ')}
                    </Badge>
                  </div>
                  
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Max Tickets/Agent:</span>
                    <span>{team.settings.max_tickets_per_agent}</span>
                  </div>
                  
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">Working Hours:</span>
                    <span>
                      {team.settings.working_hours.start} - {team.settings.working_hours.end}
                    </span>
                  </div>
                  
                  <div className="pt-3 border-t">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>Created {formatRelativeTime(team.created_at)}</span>
                      <div className="flex items-center space-x-2">
                        {team.settings.auto_assign && (
                          <Badge variant="outline" size="sm">Auto-assign</Badge>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex space-x-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => startEdit(team)}
                      className="flex-1"
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => window.location.href = `/teams/${team.id}`}
                      className="flex-1"
                    >
                      View Details
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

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
      </div>
    </AppShell>
  )
}
