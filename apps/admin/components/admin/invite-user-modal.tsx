'use client'

import React, { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useToast } from '@/app/providers'
import { useTenant } from '@/lib/tenant-context'

interface InviteUserModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
  teams?: Array<{ id: string; name: string }>
}

interface InviteFormData {
  email: string
  name: string
  role: string
  team_id: string
  message: string
}

export function InviteUserModal({ isOpen, onClose, onSuccess, teams = [] }: InviteUserModalProps) {
  const [formData, setFormData] = useState<InviteFormData>({
    email: '',
    name: '',
    role: 'customer',
    team_id: '',
    message: ''
  })
  const [loading, setLoading] = useState(false)
  const [step, setStep] = useState<'form' | 'success'>('form')
  const [invitationDetails, setInvitationDetails] = useState<{ invitation_code?: string; expires_at?: string; invitation_link?: string } | null>(null)

  const { tenant } = useTenant()
  const { showToast } = useToast()

  const roleOptions = [
    { value: 'customer', label: 'Customer', description: 'Basic user access' },
    { value: 'support_agent', label: 'Support Agent', description: 'Handle tickets and customer support' },
    { value: 'support_manager', label: 'Support Manager', description: 'Manage team and advanced features' },
    { value: 'system_admin', label: 'System Admin', description: 'Full system access' }
  ]

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.email || !formData.name || !formData.role) {
      showToast('يرجى ملء جميع الحقول المطلوبة', 'error')
      return
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(formData.email)) {
      showToast('يرجى إدخال بريد إلكتروني صالح', 'error')
      return
    }

    // Agent must have a team
    if (formData.role === 'support_agent' && !formData.team_id) {
      showToast('يجب تعيين الوكيل إلى فريق', 'error')
      return
    }

    setLoading(true)

    try {
      const response = await fetch('/api/invitations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      })

      const result = await response.json()

      if (response.ok && result.success) {
        setInvitationDetails(result.invitation)
        setStep('success')

        showToast(`Invitation has been sent to ${formData.email}`, 'success')

        onSuccess()
      } else {
        showToast(result.error || 'Failed to send invitation', 'error')
      }
    } catch (error) {
      showToast('An unexpected error occurred. Please try again.', 'error')
    } finally {
      setLoading(false)
    }
  }

  const handleClose = () => {
    setFormData({
      email: '',
      name: '',
      role: 'customer',
      team_id: '',
      message: ''
    })
    setStep('form')
    setInvitationDetails(null)
    onClose()
  }

  const copyInvitationLink = () => {
    if (invitationDetails?.invitation_link) {
      navigator.clipboard.writeText(invitationDetails.invitation_link)
      showToast('Invitation link copied to clipboard', 'success')
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex min-h-screen items-end justify-center px-4 pt-4 pb-20 text-center sm:block sm:p-0">
        <div className="fixed inset-0 bg-muted-foreground/40 bg-opacity-75 transition-opacity" onClick={handleClose} />

        <span className="hidden sm:inline-block sm:h-screen sm:align-middle">&#8203;</span>

        <div className="relative inline-block transform overflow-hidden rounded-lg bg-card text-card-foreground text-start align-bottom shadow-elevated transition-all sm:my-8 sm:w-full sm:max-w-lg sm:align-middle ">
          {step === 'form' ? (
            <Card className="border-0 shadow-none">
              <CardHeader>
                <CardTitle className="flex items-center justify-between">
                  Invite New User
                  <button
                    onClick={handleClose}
                    className="text-muted-foreground hover:text-muted-foreground dark:text-muted-foreground dark:hover:text-muted-foreground/70"
                  >
                    <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </CardTitle>
                <CardDescription>
                  Send an invitation to join {tenant?.name || 'your organization'}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit} className="space-y-6">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Input
                      label="Full Name*"
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="Enter full name"
                      required
                    />

                    <Input
                      label="Email Address*"
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      placeholder="Enter email address"
                      required
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-sm font-medium text-foreground dark:text-muted-foreground/70 mb-1">
                        Role*
                      </label>
                      <Select
                        value={formData.role}
                        onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                        required
                      >
                        {roleOptions.map((role) => (
                          <option key={role.value} value={role.value}>
                            {role.label}
                          </option>
                        ))}
                      </Select>
                      {formData.role && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {roleOptions.find(r => r.value === formData.role)?.description}
                        </p>
                      )}
                    </div>

                    {teams.length > 0 && (
                      <div>
                        <label className="block text-sm font-medium text-foreground dark:text-muted-foreground/70 mb-1">
                          الفريق {formData.role === 'support_agent' ? '*' : '(اختياري)'}
                        </label>
                        <Select
                          value={formData.team_id}
                          onChange={(e) => setFormData({ ...formData, team_id: e.target.value })}
                          required={formData.role === 'support_agent'}
                        >
                          <option value="">بدون فريق</option>
                          {teams.map((team) => (
                            <option key={team.id} value={team.id}>
                              {team.name}
                            </option>
                          ))}
                        </Select>
                        {formData.role === 'support_agent' && (
                          <p className="mt-1 text-xs text-warning">
                            يجب تعيين الوكيل إلى فريق
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-foreground dark:text-muted-foreground/70 mb-1">
                      Personal Message (Optional)
                    </label>
                    <textarea
                      className="w-full px-3 py-2 border border-border rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary dark:bg-foreground/70 dark:border-muted-foreground/60 dark:text-primary-foreground"
                      rows={3}
                      value={formData.message}
                      onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                      placeholder="Add a personal message to the invitation email..."
                    />
                  </div>

                  <div className="flex justify-end space-x-3">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleClose}
                      disabled={loading}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      loading={loading}
                      className="bg-primary text-primary-foreground"
                    >
                      Send Invitation
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-0 shadow-none">
              <CardContent className="pt-6">
                <div className="text-center">
                  <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-success/10 mb-4">
                    <svg className="h-6 w-6 text-success" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>

                  <h3 className="text-lg font-medium text-foreground dark:text-primary-foreground mb-2">
                    Invitation Sent Successfully!
                  </h3>

                  <p className="text-sm text-muted-foreground dark:text-muted-foreground mb-6">
                    An invitation email has been sent to <span className="font-medium">{formData.email}</span>
                  </p>

                  {invitationDetails && (
                    <div className="space-y-4">
                      <div className="bg-background dark:bg-foreground/70 rounded-lg p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium text-foreground dark:text-muted-foreground/70">
                            Invitation Details
                          </span>
                          <Badge variant="secondary">
                            {roleOptions.find(r => r.value === formData.role)?.label}
                          </Badge>
                        </div>

                        <div className="text-start space-y-2 text-sm text-muted-foreground dark:text-muted-foreground">
                          <div>
                            <strong>Code:</strong> {invitationDetails.invitation_code}
                          </div>
                          <div>
                            <strong>Expires:</strong> {new Date(invitationDetails.expires_at || '').toLocaleDateString()}
                          </div>
                          {invitationDetails.invitation_link && (
                            <div>
                              <strong>Direct Link:</strong>
                              <div className="flex items-center mt-1 space-x-2">
                                <input
                                  type="text"
                                  value={invitationDetails.invitation_link}
                                  readOnly
                                  className="flex-1 px-2 py-1 text-xs border rounded bg-card text-card-foreground "
                                />
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={copyInvitationLink}
                                  className="text-xs px-2 py-1"
                                >
                                  Copy
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="bg-primary/10 dark:bg-primary/30 border border-primary/30 dark:border-primary rounded-lg p-3">
                        <div className="flex">
                          <div className="flex-shrink-0">
                            <svg className="h-5 w-5 text-primary" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                            </svg>
                          </div>
                          <div className="ms-3">
                            <p className="text-sm text-primary dark:text-primary">
                              The invited user will receive an email with instructions to create their account.
                              The invitation will expire in 7 days.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-center space-x-3 mt-6">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setStep('form')}
                    >
                      Send Another
                    </Button>
                    <Button
                      type="button"
                      onClick={handleClose}
                      className="bg-primary text-primary-foreground"
                    >
                      Done
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
