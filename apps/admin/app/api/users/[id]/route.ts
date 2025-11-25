import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { getAuthService } from '@/lib/auth'

// GET /api/users/[id] - Get user by ID
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const userId = params.id

    // Check permissions - users can view themselves, managers/admins can view all
    if (user.id !== userId && !['system_admin', 'support_manager'].includes(user.role)) {
      return NextResponse.json(
        { error: 'Access denied' },
        { status: 403 }
      )
    }

    const { data: targetUser, error } = await supabase
      .from('users')
      .select(`
        id, name, email, role, status, avatar_url, phone, last_login,
        login_attempts, settings, created_at, updated_at,
        team:teams(id, name, description, settings),
        assigned_tickets:tickets!tickets_assignee_id_fkey(
          id, title, status, priority:ticket_priorities(name, level)
        ),
        customer_tickets:tickets!tickets_customer_id_fkey(
          id, title, status, created_at
        )
      `)
      .eq('id', userId)
      .single()

    if (error) {
      if (error.code === 'PGRST116') {
        return NextResponse.json(
          { error: 'User not found' },
          { status: 404 }
        )
      }
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch user' },
        { status: 500 }
      )
    }

    // Remove sensitive data for non-admin users
    if (user.role !== 'system_admin' && user.id !== userId) {
      delete targetUser.settings
      delete targetUser.login_attempts
    }

    return NextResponse.json({ data: targetUser })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// PATCH /api/users/[id] - Update user
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    const { user } = await authService.getSession()
    if (!user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const userId = params.id
    const updates = await request.json()

    // Check permissions
    const isSelfUpdate = user.id === userId
    const isAdmin = user.role === 'system_admin'
    const isManager = user.role === 'support_manager'

    if (!isSelfUpdate && !isAdmin && !isManager) {
      return NextResponse.json(
        { error: 'Access denied' },
        { status: 403 }
      )
    }

    // Get current user data
    const { data: currentUser, error: fetchError } = await supabase
      .from('users')
      .select('id, role, team_id, status')
      .eq('id', userId)
      .single()

    if (fetchError || !currentUser) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    // Validate updates based on permissions
    const allowedUpdates: any = {}

    if (isSelfUpdate) {
      // Users can update their own profile fields
      const selfFields = ['name', 'phone', 'avatar_url', 'settings']
      Object.keys(updates).forEach(key => {
        if (selfFields.includes(key)) {
          allowedUpdates[key] = updates[key]
        }
      })

      // Users can merge settings, not replace them
      if (updates.settings && currentUser.settings) {
        allowedUpdates.settings = {
          ...currentUser.settings,
          ...updates.settings
        }
      }
    }

    if (isManager || isAdmin) {
      // Managers can update team members, admins can update anyone
      const managerFields = ['name', 'role', 'status', 'team_id', 'phone', 'settings']
      
      Object.keys(updates).forEach(key => {
        if (managerFields.includes(key)) {
          // Managers can't promote to admin
          if (key === 'role' && isManager && !isAdmin && updates[key] === 'system_admin') {
            return // Skip this update
          }
          allowedUpdates[key] = updates[key]
        }
      })
    }

    if (Object.keys(allowedUpdates).length === 0) {
      return NextResponse.json(
        { error: 'No valid updates provided' },
        { status: 400 }
      )
    }

    allowedUpdates.updated_at = new Date().toISOString()

    // Update the user
    const { data: updatedUser, error } = await supabase
      .from('users')
      .update(allowedUpdates)
      .eq('id', userId)
      .select(`
        id, name, email, role, status, avatar_url, phone, updated_at,
        team:teams(id, name)
      `)
      .single()

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to update user' },
        { status: 500 }
      )
    }

    // Update auth metadata if needed
    if (allowedUpdates.name) {
      try {
        await supabase.auth.admin.updateUserById(userId, {
          user_metadata: { name: allowedUpdates.name }
        })
      } catch (authError) {
        console.warn('Failed to update auth metadata:', authError)
      }
    }

    return NextResponse.json({ data: updatedUser })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// DELETE /api/users/[id] - Delete user (admin only)
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createSupabaseServerClient()
    const authService = getAuthService()
    
    const { user } = await authService.getSession()
    if (!user || user.role !== 'system_admin') {
      return NextResponse.json(
        { error: 'Admin access required' },
        { status: 403 }
      )
    }

    const userId = params.id

    // Prevent self-deletion
    if (user.id === userId) {
      return NextResponse.json(
        { error: 'Cannot delete your own account' },
        { status: 400 }
      )
    }

    // Check if user exists and get info
    const { data: targetUser, error: checkError } = await supabase
      .from('users')
      .select('id, name, email, role')
      .eq('id', userId)
      .single()

    if (checkError || !targetUser) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }

    // Check for dependencies
    const { data: assignedTickets } = await supabase
      .from('tickets')
      .select('id')
      .eq('assignee_id', userId)
      .in('status', ['open', 'in_progress', 'pending'])

    if (assignedTickets && assignedTickets.length > 0) {
      return NextResponse.json(
        { error: `User has ${assignedTickets.length} active assigned tickets. Please reassign them first.` },
        { status: 400 }
      )
    }

    // Delete from auth system first
    const { error: authError } = await supabase.auth.admin.deleteUser(userId)
    
    if (authError) {
      console.error('Auth deletion error:', authError)
      return NextResponse.json(
        { error: 'Failed to delete authentication user' },
        { status: 500 }
      )
    }

    // Delete user record (CASCADE will handle related data)
    const { error } = await supabase
      .from('users')
      .delete()
      .eq('id', userId)

    if (error) {
      console.error('Database error:', error)
      return NextResponse.json(
        { error: 'Failed to delete user record' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      message: `User ${targetUser.name} (${targetUser.email}) deleted successfully`
    })

  } catch (error) {
    console.error('API Error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
