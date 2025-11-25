'use client'

import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input, PasswordInput } from '@/components/ui/input'
import { Badge, RoleBadge } from '@/components/ui/badge'
import { useAuth, useToast } from '@/app/providers'
import { useTenant, useTenantBranding } from '@/lib/tenant-context'
import { ProtectedRoute } from '@/components/auth/protected-route'

function ProfileContent() {
  const { user, updateUser } = useAuth()
  const { tenant } = useTenant()
  const { primaryColor } = useTenantBranding()
  const { addToast } = useToast()

  const [isEditing, setIsEditing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.settings?.phone || '',
    avatar_url: user?.avatar_url || '',
    theme: user?.settings?.theme || 'system',
    language: user?.settings?.language || 'en',
    notifications: {
      email: user?.settings?.notifications?.email ?? true,
      push: user?.settings?.notifications?.push ?? true,
      sms: user?.settings?.notifications?.sms ?? false,
    }
  })

  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  })

  if (!user) return null

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      await updateUser({
        name: formData.name,
        phone: formData.phone,
        avatar_url: formData.avatar_url,
        settings: {
          ...user.settings,
          theme: formData.theme,
          language: formData.language,
          phone: formData.phone,
          notifications: formData.notifications
        }
      })

      addToast({
        type: 'success',
        title: 'Profile Updated',
        description: 'Your profile has been updated successfully.'
      })
      setIsEditing(false)
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Update Failed',
        description: 'Failed to update profile. Please try again.'
      })
    } finally {
      setLoading(false)
    }
  }

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault()

    if (passwordData.newPassword !== passwordData.confirmPassword) {
      addToast({
        type: 'error',
        title: 'Password Mismatch',
        description: 'New password and confirmation do not match.'
      })
      return
    }

    if (passwordData.newPassword.length < 8) {
      addToast({
        type: 'error',
        title: 'Password Too Short',
        description: 'Password must be at least 8 characters long.'
      })
      return
    }

    setLoading(true)

    try {
      // Here you would call your password change API
      // For now, just show success
      addToast({
        type: 'success',
        title: 'Password Changed',
        description: 'Your password has been changed successfully.'
      })
      
      setPasswordData({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
      })
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Password Change Failed',
        description: 'Failed to change password. Please try again.'
      })
    } finally {
      setLoading(false)
    }
  }

  const getInitials = (name?: string, email?: string) => {
    if (name) {
      return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
    }
    return email?.charAt(0).toUpperCase() || 'U'
  }

  return (
    <div className="container max-w-4xl mx-auto py-8 space-y-8">
      {/* Profile Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Profile Settings</h1>
          <p className="text-muted-foreground">Manage your account settings and preferences</p>
        </div>
        {tenant && (
          <div className="text-right">
            <p className="text-sm text-muted-foreground">Current Tenant</p>
            <p className="font-medium">{tenant.name}</p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Profile Overview */}
        <div className="lg:col-span-1">
          <Card>
            <CardHeader className="text-center">
              <div className="mx-auto mb-4">
                {user.avatar_url ? (
                  <img
                    src={user.avatar_url}
                    alt={user.name || 'User'}
                    className="h-24 w-24 rounded-full object-cover mx-auto"
                  />
                ) : (
                  <div 
                    className="h-24 w-24 rounded-full flex items-center justify-center text-white font-bold text-2xl mx-auto"
                    style={{ backgroundColor: primaryColor }}
                  >
                    {getInitials(user.name, user.email)}
                  </div>
                )}
              </div>
              <CardTitle>{user.name || 'User'}</CardTitle>
              <CardDescription>{user.email}</CardDescription>
              <div className="mt-3">
                <RoleBadge role={user.role as any} />
              </div>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Status:</span>
                  <Badge variant="success">Active</Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Last Login:</span>
                  <span>{user.last_login ? new Date(user.last_login).toLocaleDateString() : 'Never'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Member Since:</span>
                  <span>Jan 2024</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Profile Forms */}
        <div className="lg:col-span-2 space-y-6">
          {/* Personal Information */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Personal Information</CardTitle>
                  <CardDescription>Update your personal details</CardDescription>
                </div>
                <Button
                  variant={isEditing ? "outline" : "default"}
                  onClick={() => setIsEditing(!isEditing)}
                >
                  {isEditing ? 'Cancel' : 'Edit'}
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleProfileUpdate} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Input
                    label="Full Name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    disabled={!isEditing}
                  />
                  <Input
                    label="Email Address"
                    type="email"
                    value={formData.email}
                    disabled={true} // Email typically can't be changed
                    helperText="Contact admin to change email"
                  />
                  <Input
                    label="Phone Number"
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    disabled={!isEditing}
                  />
                  <Input
                    label="Avatar URL"
                    type="url"
                    value={formData.avatar_url}
                    onChange={(e) => setFormData({ ...formData, avatar_url: e.target.value })}
                    disabled={!isEditing}
                    helperText="Link to your profile image"
                  />
                </div>

                {isEditing && (
                  <div className="flex justify-end space-x-2">
                    <Button type="button" variant="outline" onClick={() => setIsEditing(false)}>
                      Cancel
                    </Button>
                    <Button type="submit" loading={loading}>
                      Save Changes
                    </Button>
                  </div>
                )}
              </form>
            </CardContent>
          </Card>

          {/* Preferences */}
          <Card>
            <CardHeader>
              <CardTitle>Preferences</CardTitle>
              <CardDescription>Customize your experience</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleProfileUpdate} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium">Theme</label>
                    <select
                      className="w-full mt-1 px-3 py-2 border border-input rounded-md"
                      value={formData.theme}
                      onChange={(e) => setFormData({ ...formData, theme: e.target.value })}
                      disabled={!isEditing}
                    >
                      <option value="system">System</option>
                      <option value="light">Light</option>
                      <option value="dark">Dark</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">Language</label>
                    <select
                      className="w-full mt-1 px-3 py-2 border border-input rounded-md"
                      value={formData.language}
                      onChange={(e) => setFormData({ ...formData, language: e.target.value })}
                      disabled={!isEditing}
                    >
                      <option value="en">English</option>
                      <option value="ar">العربية</option>
                      <option value="es">Español</option>
                      <option value="fr">Français</option>
                    </select>
                  </div>
                </div>

                {/* Notification Preferences */}
                <div>
                  <label className="text-sm font-medium mb-3 block">Notification Preferences</label>
                  <div className="space-y-2">
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id="email-notifications"
                        checked={formData.notifications.email}
                        onChange={(e) => setFormData({
                          ...formData,
                          notifications: { ...formData.notifications, email: e.target.checked }
                        })}
                        disabled={!isEditing}
                        className="rounded border-input"
                      />
                      <label htmlFor="email-notifications" className="text-sm">Email notifications</label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id="push-notifications"
                        checked={formData.notifications.push}
                        onChange={(e) => setFormData({
                          ...formData,
                          notifications: { ...formData.notifications, push: e.target.checked }
                        })}
                        disabled={!isEditing}
                        className="rounded border-input"
                      />
                      <label htmlFor="push-notifications" className="text-sm">Push notifications</label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        id="sms-notifications"
                        checked={formData.notifications.sms}
                        onChange={(e) => setFormData({
                          ...formData,
                          notifications: { ...formData.notifications, sms: e.target.checked }
                        })}
                        disabled={!isEditing}
                        className="rounded border-input"
                      />
                      <label htmlFor="sms-notifications" className="text-sm">SMS notifications</label>
                    </div>
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Security */}
          <Card>
            <CardHeader>
              <CardTitle>Security</CardTitle>
              <CardDescription>Change your password and security settings</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePasswordChange} className="space-y-4">
                <PasswordInput
                  label="Current Password"
                  value={passwordData.currentPassword}
                  onChange={(e) => setPasswordData({ ...passwordData, currentPassword: e.target.value })}
                  required
                />
                <PasswordInput
                  label="New Password"
                  value={passwordData.newPassword}
                  onChange={(e) => setPasswordData({ ...passwordData, newPassword: e.target.value })}
                  required
                  helperText="Must be at least 8 characters long"
                />
                <PasswordInput
                  label="Confirm New Password"
                  value={passwordData.confirmPassword}
                  onChange={(e) => setPasswordData({ ...passwordData, confirmPassword: e.target.value })}
                  required
                />
                <Button type="submit" loading={loading}>
                  Change Password
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

export default function ProfilePage() {
  return (
    <ProtectedRoute>
      <ProfileContent />
    </ProtectedRoute>
  )
}
