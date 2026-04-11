import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase'
import { withAgentContext } from '@/lib/api/with-schema-context'

// =====================================================
// Get Ticket Escalation Status API
// =====================================================
// GET /api/agent/tickets/[id]/escalation-status
// Returns escalation count, limits, and cooldown status
// =====================================================

export const GET = withAgentContext(async (
    request: NextRequest,
    context
) => {
    try {
        // Extract ticket ID from URL
        const url = new URL(request.url)
        const pathParts = url.pathname.split('/')
        // URL is /api/agent/tickets/[id]/escalation-status
        const ticketId = pathParts[pathParts.length - 2]

        if (!context.tenantId || !ticketId) {
            return NextResponse.json(
                { error: 'Tenant context and ticket ID required' },
                { status: 400 }
            )
        }

        const supabase = await createSupabaseServerClient()

        // Step 1: Get ticket escalation data
        const { data: ticketData, error: ticketError } = await supabase.rpc(
            'get_ticket_escalation_status',
            {
                tenant_id_param: context.tenantId,
                ticket_id_param: ticketId
            }
        )

        if (ticketError) {
            console.error('Error fetching ticket escalation status:', ticketError)
            return NextResponse.json(
                { error: 'Failed to fetch escalation status', details: ticketError.message },
                { status: 500 }
            )
        }

        if (!ticketData?.success) {
            return NextResponse.json(
                { error: ticketData?.error || 'Ticket not found' },
                { status: 404 }
            )
        }

        // Step 2: Get global escalation settings
        const { data: settingsData, error: settingsError } = await supabase.rpc(
            'admin_get_tenant_escalation_settings',
            {
                tenant_id_param: context.tenantId
            }
        )

        if (settingsError) {
            console.error('Error fetching global settings:', settingsError)
            // Don't fail - use defaults
        }

        // Step 3: Get ticket's team ID for team-specific settings
        const { data: ticketTeamData } = await supabase.rpc(
            'get_ticket_team_id',
            {
                tenant_id_param: context.tenantId,
                ticket_id_param: ticketId
            }
        )

        // Step 4: Get team-specific escalation settings if team ID available
        let teamSettings: Record<string, unknown> | null = null
        if (ticketTeamData?.success && ticketTeamData?.team_id) {
            const { data: teamSettingsData } = await supabase.rpc(
                'get_team_escalation_settings',
                {
                    tenant_id_param: context.tenantId,
                    p_team_id: ticketTeamData.team_id
                }
            )
            teamSettings = teamSettingsData?.settings
        }

        // Use team limits first, fallback to global
        const teamMaxEscalations = teamSettings?.max_escalations_per_ticket as number | undefined
        const globalMaxEscalations = settingsData?.settings?.max_escalations_per_ticket || 3
        const maxEscalations = teamMaxEscalations ?? globalMaxEscalations

        const currentCount = ticketData?.escalation_count || 0
        const remaining = Math.max(0, maxEscalations - currentCount)

        // Step 5: Get escalation history for cooldown calculation
        const { data: historyData, error: historyError } = await supabase.rpc(
            'get_ticket_escalation_history',
            {
                tenant_id_param: context.tenantId,
                p_ticket_id: ticketId
            }
        )

        if (historyError) {
            console.error('Error fetching escalation history:', historyError)
            // Don't fail the request, just set cooldown to null
        }

        // Calculate cooldown remaining
        // FIXED: Use team minutes first, fallback to global hours converted to minutes
        const lastEscalation = historyData?.history?.[0]?.created_at || ticketData?.last_escalation_at
        const teamCooldownMinutes = teamSettings?.escalation_cooldown_minutes as number | undefined
        const globalCooldownHours = settingsData?.settings?.escalation_cooldown_hours || 1
        const cooldownMinutes = teamCooldownMinutes ?? (globalCooldownHours * 60)

        let cooldownRemaining = null
        let cooldownEnd = null

        if (lastEscalation) {
            const lastEscalationTime = new Date(lastEscalation)
            // FIXED: Use minutes (multiply by 60*1000) not hours (60*60*1000)
            cooldownEnd = new Date(lastEscalationTime.getTime() + cooldownMinutes * 60 * 1000)
            const now = new Date()

            if (cooldownEnd > now) {
                // Return remaining time in minutes
                cooldownRemaining = Math.ceil((cooldownEnd.getTime() - now.getTime()) / (60 * 1000))
            }
        }

        // Determine if escalation is currently allowed
        const canEscalate = remaining > 0 && cooldownRemaining === null

        console.log('📊 Escalation status:', {
            ticketId,
            currentCount,
            maxEscalations,
            remaining,
            cooldownMinutes,
            cooldownRemaining,
            canEscalate
        })

        return NextResponse.json({
            success: true,
            escalation_count: currentCount,
            max_escalations: maxEscalations,
            remaining_escalations: remaining,
            can_escalate: canEscalate,
            cooldown_remaining_minutes: cooldownRemaining,
            cooldown_end_at: cooldownEnd?.toISOString() || null,
            last_escalation_at: lastEscalation || null,
            escalation_enabled: settingsData?.settings?.escalation_enabled ?? true,
            cooldown_minutes: cooldownMinutes // Expose for UI display
        })

    } catch (error) {
        console.error('Get escalation status API error:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
})
