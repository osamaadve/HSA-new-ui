/**
 * Customer Profile API
 * 
 * GET: Returns the current customer's profile including district info
 * PATCH: Updates the customer's profile (name, phone, district_id)
 */

import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseRouteHandlerClient } from '@/lib/supabase'
import { logAuditEvent, AuditAction } from '@/lib/audit/audit-logger'

export async function GET(_request: NextRequest) {
    try {
        const supabase = createSupabaseRouteHandlerClient()

        // Get current user
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        // Get user's tenant
        const { data: tenantUser, error: tenantError } = await supabase
            .rpc('get_user_tenant', { p_user_id: user.id })

        if (tenantError || !tenantUser) {
            return NextResponse.json(
                { error: 'Tenant not found' },
                { status: 404 }
            )
        }

        // Get full user profile with district info
        const { data: profile, error: profileError } = await supabase
            .rpc('get_tenant_user', {
                p_tenant_id: tenantUser.tenant_id,
                p_user_id: user.id
            })

        if (profileError) {
            console.error('Error fetching profile:', profileError)
            return NextResponse.json(
                { error: 'Failed to fetch profile' },
                { status: 500 }
            )
        }

        return NextResponse.json({
            success: true,
            data: {
                id: profile?.id || user.id,
                name: profile?.full_name || profile?.name || '',
                email: profile?.email || user.email,
                phone: profile?.phone || '',
                avatar_url: profile?.avatar_url || user.user_metadata?.avatar_url,
                district_id: profile?.district_id || null,
                district_name: profile?.district?.name_ar || profile?.district_name || null,
                district: profile?.district || null,
                role: profile?.role || 'customer',
                created_at: profile?.created_at
            }
        })

    } catch (error) {
        console.error('Customer profile GET error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}

export async function PATCH(request: NextRequest) {
    try {
        const supabase = createSupabaseRouteHandlerClient()

        // Get current user
        const { data: { user }, error: authError } = await supabase.auth.getUser()
        if (authError || !user) {
            return NextResponse.json(
                { error: 'Unauthorized' },
                { status: 401 }
            )
        }

        // Get user's tenant
        const { data: tenantUser, error: tenantError } = await supabase
            .rpc('get_user_tenant', { p_user_id: user.id })

        if (tenantError || !tenantUser) {
            return NextResponse.json(
                { error: 'Tenant not found' },
                { status: 404 }
            )
        }

        const body = await request.json()

        // Build update object with allowed fields
        const updates: Record<string, string | null> = {}

        if (body.name !== undefined) {
            updates.name = body.name
        }
        if (body.phone !== undefined) {
            updates.phone = body.phone
        }
        if (body.district_id !== undefined) {
            updates.district_id = body.district_id
        }

        if (Object.keys(updates).length === 0) {
            return NextResponse.json(
                { error: 'No valid fields to update' },
                { status: 400 }
            )
        }

        // Update user profile
        const { data: result, error: updateError } = await supabase
            .rpc('update_tenant_user', {
                p_tenant_id: tenantUser.tenant_id,
                p_user_id: user.id,
                p_updater_id: user.id,
                p_updates: updates
            })

        if (updateError) {
            console.error('Error updating profile:', updateError)
            return NextResponse.json(
                { error: 'Failed to update profile' },
                { status: 500 }
            )
        }

        void logAuditEvent({
            supabase,
            tenantId: tenantUser.tenant_id,
            userId: user.id,
            action: AuditAction.CUSTOMER_PROFILE_UPDATE,
            tableName: 'users',
            recordId: user.id,
            changes: { role: 'customer', status: 'success', updated_fields: Object.keys(updates) },
            request,
        })

        return NextResponse.json({
            success: true,
            data: result
        })

    } catch (error) {
        console.error('Customer profile PATCH error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
