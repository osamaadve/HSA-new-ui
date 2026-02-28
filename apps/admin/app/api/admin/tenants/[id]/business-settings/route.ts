import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseAdminClient } from '@/lib/supabase'
import { withSystemAdminContext, getRouteId } from '@/lib/api/with-schema-context'
import { withPermissionCheck } from '@/lib/auth/api-permission-guard'
import { z } from 'zod'

// Enhanced working hours interface
interface WorkingDayConfig {
    enabled: boolean
    start: string
    end: string
}

interface WorkingHours {
    sunday: WorkingDayConfig
    monday: WorkingDayConfig
    tuesday: WorkingDayConfig
    wednesday: WorkingDayConfig
    thursday: WorkingDayConfig
    friday: WorkingDayConfig
    saturday: WorkingDayConfig
}

// Default enhanced working hours (Arabic work week: Sun-Thu)
const DEFAULT_WORKING_HOURS: WorkingHours = {
    sunday: { enabled: true, start: '08:00', end: '15:00' },
    monday: { enabled: true, start: '08:00', end: '17:00' },
    tuesday: { enabled: true, start: '08:00', end: '17:00' },
    wednesday: { enabled: true, start: '08:00', end: '17:00' },
    thursday: { enabled: true, start: '08:00', end: '17:00' },
    friday: { enabled: false, start: '08:00', end: '17:00' },
    saturday: { enabled: false, start: '08:00', end: '17:00' },
}

// Schema for working hours per day
const workingDaySchema = z.object({
    enabled: z.boolean(),
    start: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Format must be HH:MM'),
    end: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Format must be HH:MM'),
})

// Schema for updating business settings (NO escalation fields - those are in escalation-settings)
// Prioritizes enhanced format but accepts legacy for backward compatibility
const businessSettingsSchema = z.object({
    // Enhanced working hours configuration (PREFERRED)
    working_hours: z.record(workingDaySchema).optional(),
    // Timezone
    timezone: z.string().optional(),
    // Enhanced holidays (PREFERRED)
    holidays: z.array(z.object({
        date: z.string(),
        name: z.string()
    })).optional(),
    // Legacy fields (for backward compatibility)
    working_days: z.array(z.number().min(0).max(6)).optional(),
    working_hours_start: z.string().regex(/^\d{2}:\d{2}$/, 'Format must be HH:MM').optional(),
    working_hours_end: z.string().regex(/^\d{2}:\d{2}$/, 'Format must be HH:MM').optional(),
    holiday_dates: z.array(z.string()).optional(),
})

/**
 * Helper: Convert legacy format to enhanced format
 */
function convertLegacyToEnhanced(data: Record<string, unknown>): Record<string, unknown> {
    const result = { ...data }
    
    // Convert legacy working_days to enhanced working_hours if needed
    if (!result.working_hours && result.working_days) {
        const legacyDays = (result.working_days as number[]) || [0, 1, 2, 3, 4]
        const legacyStart = (result.working_hours_start as string) || '08:00'
        const legacyEnd = (result.working_hours_end as string) || '17:00'
        
        result.working_hours = {
            sunday: { enabled: legacyDays.includes(0), start: legacyStart, end: legacyEnd },
            monday: { enabled: legacyDays.includes(1), start: legacyStart, end: legacyEnd },
            tuesday: { enabled: legacyDays.includes(2), start: legacyStart, end: legacyEnd },
            wednesday: { enabled: legacyDays.includes(3), start: legacyStart, end: legacyEnd },
            thursday: { enabled: legacyDays.includes(4), start: legacyStart, end: legacyEnd },
            friday: { enabled: legacyDays.includes(5), start: legacyStart, end: legacyEnd },
            saturday: { enabled: legacyDays.includes(6), start: legacyStart, end: legacyEnd },
        }
    }
    
    // Convert legacy holiday_dates to enhanced holidays if needed
    if (!result.holidays && result.holiday_dates && Array.isArray(result.holiday_dates)) {
        result.holidays = result.holiday_dates.map((date: string) => ({
            date,
            name: 'Holiday'
        }))
    }
    
    // Ensure working_hours has default if still missing
    if (!result.working_hours) {
        result.working_hours = DEFAULT_WORKING_HOURS
    }
    
    // Ensure holidays is an array
    if (!result.holidays) {
        result.holidays = []
    }
    
    return result
}

/**
 * GET /api/admin/tenants/[id]/business-settings
 * Get business settings for a tenant (returns enhanced format)
 * Requires: tenant_settings.business_settings permission
 */
export const GET = withPermissionCheck(
  'tenant_settings.business_settings',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const supabase = createSupabaseAdminClient()

        const { data, error } = await supabase.rpc('admin_get_tenant_business_settings', {
            p_tenant_id: tenantId
        })

        if (error) {
            console.error('Error fetching business settings:', error)
            // Return enhanced defaults if function doesn't exist
            if (error.code === '42883') {
                return NextResponse.json({
                    working_hours: DEFAULT_WORKING_HOURS,
                    holidays: [],
                    timezone: 'Asia/Riyadh'
                })
            }
            return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 })
        }

        if (!data?.success) {
            return NextResponse.json({ error: data?.error || 'Failed to fetch settings' }, { status: 404 })
        }

        // Convert to enhanced format before returning
        const enhancedData = convertLegacyToEnhanced(data.data || {})
        
        return NextResponse.json({
            ...enhancedData,
            timezone: enhancedData.timezone || 'Asia/Riyadh'
        })

    } catch (error) {
        console.error('API Error:', error)
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}),
{ logAccess: true }
)

/**
 * PUT /api/admin/tenants/[id]/business-settings
 * Update business settings (accepts both formats, stores enhanced)
 * Requires: tenant_settings.business_settings permission
 */
export const PUT = withPermissionCheck(
  'tenant_settings.business_settings',
  withSystemAdminContext(async (request: NextRequest, context, routeParams) => {
    try {
        const tenantId = getRouteId(routeParams)
        const body = await request.json()
        const validated = businessSettingsSchema.parse(body)

        const supabase = createSupabaseAdminClient()

        // Prepare settings - prioritize enhanced fields
        const settingsToSave: Record<string, unknown> = {}
        
        if (validated.timezone) {
            settingsToSave.timezone = validated.timezone
        }
        
        // Use enhanced working_hours if provided, otherwise keep what's sent
        if (validated.working_hours) {
            settingsToSave.working_hours = validated.working_hours
        } else if (validated.working_days) {
            // Convert legacy to enhanced before saving
            const legacyStart = validated.working_hours_start || '08:00'
            const legacyEnd = validated.working_hours_end || '17:00'
            settingsToSave.working_hours = {
                sunday: { enabled: validated.working_days.includes(0), start: legacyStart, end: legacyEnd },
                monday: { enabled: validated.working_days.includes(1), start: legacyStart, end: legacyEnd },
                tuesday: { enabled: validated.working_days.includes(2), start: legacyStart, end: legacyEnd },
                wednesday: { enabled: validated.working_days.includes(3), start: legacyStart, end: legacyEnd },
                thursday: { enabled: validated.working_days.includes(4), start: legacyStart, end: legacyEnd },
                friday: { enabled: validated.working_days.includes(5), start: legacyStart, end: legacyEnd },
                saturday: { enabled: validated.working_days.includes(6), start: legacyStart, end: legacyEnd },
            }
        }
        
        // Use enhanced holidays if provided
        if (validated.holidays) {
            settingsToSave.holidays = validated.holidays
        } else if (validated.holiday_dates) {
            // Convert legacy holiday_dates to enhanced
            settingsToSave.holidays = validated.holiday_dates.map(date => ({
                date,
                name: 'Holiday'
            }))
        }

        const { data, error } = await supabase.rpc('admin_update_tenant_business_settings', {
            p_tenant_id: tenantId,
            p_settings: settingsToSave
        })

        if (error) {
            console.error('Error updating business settings:', error)
            return NextResponse.json({ error: 'Failed to update settings' }, { status: 500 })
        }

        if (!data?.success) {
            return NextResponse.json({ error: data?.error || 'Failed to update settings' }, { status: 400 })
        }

        // Return enhanced format
        const enhancedResponse = convertLegacyToEnhanced(data.data || {})
        return NextResponse.json({ success: true, data: enhancedResponse })

    } catch (error) {
        console.error('API Error:', error)
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Validation failed', details: error.errors }, { status: 400 })
        }
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
    }
}),
{ logAccess: true }
)
